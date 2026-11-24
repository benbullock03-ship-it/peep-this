//! Claude Code hook and statusline payloads, reduced to what the widget keeps.

use serde_json::Value;

use super::skill;
use crate::approve;
use crate::away::Note;
use crate::mood;
use crate::state::{Event, ShellEvent, ShellExit};
use crate::tickets;

const TEXT_MAX_CHARS: usize = 200;

/// Everything kept from a payload; the rest is dropped at parse time.
#[derive(Debug, Clone, PartialEq)]
pub struct Routed {
    pub label: String,
    pub session_id: String,
    pub cwd: Option<String>,
    pub event: Option<Event>,
    /// (5h %, 7d %) and their reset times in epoch ms.
    pub rate_limits: Option<((f64, f64), (Option<u64>, Option<u64>))>,
}

/// One hook payload: the routed event, the digest note and, for `PermissionRequest`, the request to hold.
#[derive(Debug, Clone, PartialEq)]
pub struct Parsed {
    pub routed: Routed,
    pub note: Option<Note>,
    pub hold: Option<approve::Request>,
}

fn ids(v: &Value) -> Result<(String, Option<String>), &'static str> {
    let session_id = str_at(v, "/session_id")
        .filter(|s| !s.trim().is_empty())
        .ok_or("missing session_id")?;
    let cwd = str_at(v, "/cwd").or_else(|| str_at(v, "/workspace/current_dir"));
    Ok((session_id, cwd))
}

pub fn parse_hook(name: &str, v: &Value) -> Result<Parsed, &'static str> {
    let (session_id, cwd) = ids(v)?;
    let event = hook_event(name, v, cwd.as_deref()).map(|e| {
        let e = scope_to_agent(e, v);
        let e = match skill::peep_call(name, v) {
            Some((skill, args)) => {
                Event::Skill { ticket: tickets::link(&args, cwd.as_deref()), steps: skill::steps(&skill), skill, event: Box::new(e) }
            }
            None => e,
        };
        let e = match test_run(name, v, cwd.as_deref()) {
            Some(passed) => Event::TestRun { passed, event: Box::new(e) },
            None => e,
        };
        let e = match failed_tool(name, v) {
            Some(tool) => Event::ToolFailed { tool, event: Box::new(e) },
            None => e,
        };
        let e = match edited_path(name, v) {
            Some(path) => Event::Edited { path, event: Box::new(e) },
            None => e,
        };
        match shell_update(name, v) {
            Some(update) => Event::Shell { update, event: Box::new(e) },
            None => e,
        }
    });
    let note = activity_note(name, v, cwd.as_deref());
    let hold = (name == "PermissionRequest").then(|| approve::Request {
        session_id: session_id.clone(),
        // `/cwd` alone, without the `workspace` fallback.
        cwd: str_at(v, "/cwd").unwrap_or_default(),
        tool: str_at(v, "/tool_name").unwrap_or_default(),
        input: v.get("tool_input").cloned().unwrap_or(Value::Null),
        agent_id: agent_id(v),
    });
    let routed = Routed { label: format!("hook {name}"), session_id, cwd, event, rate_limits: None };
    Ok(Parsed { routed, note, hold })
}

pub fn parse_statusline(v: &Value) -> Result<Routed, &'static str> {
    let (session_id, cwd) = ids(v)?;
    let model = str_at(v, "/model/display_name");
    let context_pct = num_at(v, "/context_window/remaining_percentage")
        .map(|r| (100.0 - r).clamp(0.0, 100.0))
        .or_else(|| num_at(v, "/context_window/used_percentage"));
    let rate_limits = num_at(v, "/rate_limits/five_hour/used_percentage")
        .zip(num_at(v, "/rate_limits/seven_day/used_percentage"))
        .map(|pcts| {
            let reset = |p: &str| v.pointer(p).and_then(crate::limit::reset_ms);
            (pcts, (reset("/rate_limits/five_hour/resets_at"), reset("/rate_limits/seven_day/resets_at")))
        });
    Ok(Routed {
        label: "statusline".into(),
        event: Some(Event::Statusline {
            model,
            context_pct,
            tokens: v.pointer("/context_window/total_input_tokens").and_then(Value::as_u64),
            cache_ttl_ms: str_at(v, "/prompt_cache/ttl").and_then(|t| crate::tip::ttl_ms(&t)),
        }),
        rate_limits,
        session_id,
        cwd,
    })
}

/// What the away digest keeps from a hook (spec §11.9): file paths, command counts, turn edges and the last assistant line.
fn activity_note(name: &str, v: &Value, cwd: Option<&str>) -> Option<Note> {
    let tool = || str_at(v, "/tool_name").unwrap_or_default();
    match name {
        "UserPromptSubmit" => Some(Note::Prompt),
        "PostToolUse" | "PostToolUseFailure" => match tool().as_str() {
            "Bash" | "PowerShell" => Some(Note::Command),
            "Edit" | "Write" | "MultiEdit" | "NotebookEdit" if name == "PostToolUse" => {
                v.get("tool_input").and_then(|i| tool_target(i, cwd)).map(Note::File)
            }
            _ => None,
        },
        "Stop" => Some(Note::Stop { line: str_at(v, "/last_assistant_message").and_then(|m| first_line(&m)) }),
        "StopFailure" => Some(Note::Stop { line: None }),
        _ => None,
    }
}

fn hook_event(name: &str, v: &Value, cwd: Option<&str>) -> Option<Event> {
    Some(match name {
        "SessionStart" => Event::SessionStart,
        "UserPromptSubmit" => Event::UserPromptSubmit,
        "PreToolUse" => {
            let tool = str_at(v, "/tool_name")?;
            // The hand-back report is the subagent's result line (spec §11.6).
            let target = if tool == "SubagentHandback" {
                str_at(v, "/tool_input/message").and_then(|m| first_line(&m))
            } else {
                v.get("tool_input").and_then(|i| tool_target(i, cwd))
            };
            let description = match tool.as_str() {
                "Bash" | "PowerShell" => str_at(v, "/tool_input/description").and_then(|d| first_line(&d)),
                _ => None,
            };
            Event::PreToolUse { tool, target, description }
        }
        "PostToolUse" | "PostToolUseFailure" => Event::PostToolUse,
        // Fires after PreToolUse while the prompt is on screen; approval is followed by PostToolUse.
        "PermissionRequest" => {
            let tool = str_at(v, "/tool_name").unwrap_or_default();
            if let Some(q) = str_at(v, "/tool_input/questions/0/question").filter(|_| tool == "AskUserQuestion") {
                return Some(Event::Notification { message: clip(&q), idle: false });
            }
            let target = v.get("tool_input").and_then(|i| tool_target(i, cwd));
            let what = match target {
                Some(t) => format!("{tool} {t}"),
                None => tool,
            };
            Event::Notification { message: clip(&format!("Needs permission: {what}")), idle: false }
        }
        "Notification" => {
            let message = str_at(v, "/message").unwrap_or_default();
            let idle = match str_at(v, "/notification_type") {
                Some(t) => t == "idle_prompt",
                None => message.contains("waiting for your input"),
            };
            Event::Notification { message: clip(&message), idle }
        }
        "Stop" => Event::Stop,
        "StopFailure" => Event::StopFailure { summary: failure_summary(v) },
        "SubagentStart" => Event::SubagentStart {
            agent_id: agent_id(v)?,
            agent_type: str_at(v, "/agent_type").unwrap_or_default(),
        },
        "SubagentStop" => Event::SubagentStop {
            agent_id: agent_id(v),
            result: str_at(v, "/last_assistant_message").and_then(|m| first_line(&m)),
        },
        "SessionEnd" => Event::Ended,
        _ => return None,
    })
}

/// Whether a finished Bash/PowerShell call that ran the repo setup's test command passed. A failure fires `PostToolUseFailure` (AV-54); an interrupt is neither.
fn test_run(name: &str, v: &Value, cwd: Option<&str>) -> Option<bool> {
    let passed = match name {
        "PostToolUse" => true,
        "PostToolUseFailure" if v.get("is_interrupt").and_then(Value::as_bool) != Some(true) => false,
        _ => return None,
    };
    if !matches!(str_at(v, "/tool_name")?.as_str(), "Bash" | "PowerShell") {
        return None;
    }
    let command = str_at(v, "/tool_input/command")?;
    let setup = tickets::setup_test(cwd.filter(|c| !c.is_empty())?)?;
    mood::is_test_run(&command, &setup).then_some(passed)
}

/// The tool of a main-session failure, for the misses tip; subagent failures and interrupts don't count.
fn failed_tool(name: &str, v: &Value) -> Option<String> {
    if name != "PostToolUseFailure" || agent_id(v).is_some() || v.get("is_interrupt").and_then(Value::as_bool) == Some(true) {
        return None;
    }
    str_at(v, "/tool_name")
}

/// Absolute path of a file a finished edit changed (AV-54); a `PostToolUseFailure` changed nothing.
fn edited_path(name: &str, v: &Value) -> Option<String> {
    if name != "PostToolUse" {
        return None;
    }
    let key = match str_at(v, "/tool_name")?.as_str() {
        "Edit" | "Write" | "MultiEdit" => "/tool_input/file_path",
        "NotebookEdit" => "/tool_input/notebook_path",
        _ => return None,
    };
    str_at(v, key).filter(|p| !p.trim().is_empty())
}

fn agent_id(v: &Value) -> Option<String> {
    str_at(v, "/agent_id").filter(|s| !s.trim().is_empty())
}

/// Tool and notification events from inside a subagent carry its `agent_id` under the parent's `session_id`.
fn scope_to_agent(event: Event, v: &Value) -> Event {
    let Some(agent_id) = agent_id(v) else { return event };
    match event {
        Event::PreToolUse { .. } | Event::PostToolUse | Event::Notification { .. } => Event::Subagent {
            agent_id,
            agent_type: str_at(v, "/agent_type").unwrap_or_default(),
            event: Box::new(event),
        },
        other => other,
    }
}

/// Background shell lifecycle carried by a hook payload (spec §11.7).
fn shell_update(name: &str, v: &Value) -> Option<ShellEvent> {
    match name {
        "PostToolUse" => match str_at(v, "/tool_name")?.as_str() {
            "Bash" | "PowerShell" => Some(ShellEvent::Started {
                id: str_at(v, "/tool_response/backgroundTaskId").filter(|s| !s.trim().is_empty())?,
                command: clip(&str_at(v, "/tool_input/command").unwrap_or_default()),
                description: clip(&str_at(v, "/tool_input/description").unwrap_or_default()),
            }),
            "TaskStop" | "KillShell" => Some(ShellEvent::Ended {
                id: str_at(v, "/tool_input/task_id").or_else(|| str_at(v, "/tool_input/shell_id"))?,
                exit: ShellExit::Killed,
            }),
            _ => None,
        },
        "UserPromptSubmit" => task_notification(&str_at(v, "/prompt")?),
        "Stop" => {
            let shells: Vec<_> = v
                .get("background_tasks")?
                .as_array()?
                .iter()
                .filter(|t| t.get("type").and_then(Value::as_str) == Some("shell"))
                .filter_map(|t| {
                    let id = str_at(t, "/id").filter(|s| !s.trim().is_empty())?;
                    let command = str_at(t, "/command").map(|c| clip(&c)).unwrap_or_default();
                    let description = str_at(t, "/description").map(|d| clip(&d)).unwrap_or_default();
                    Some((id, command, description))
                })
                .collect();
            (!shells.is_empty()).then_some(ShellEvent::Listed { shells })
        }
        _ => None,
    }
}

/// A finished background task arrives as a `<task-notification>` prompt with its id, status and an exit-code summary.
fn task_notification(prompt: &str) -> Option<ShellEvent> {
    let body = prompt.trim_start().strip_prefix("<task-notification>")?;
    let tag = |t: &str| {
        let start = body.find(&format!("<{t}>"))? + t.len() + 2;
        let end = body[start..].find(&format!("</{t}>"))? + start;
        Some(body[start..end].trim().to_string())
    };
    let id = tag("task-id").filter(|s| !s.is_empty())?;
    let code = tag("summary").and_then(|s| exit_code_in(&s));
    let exit = match (tag("status").as_deref(), code) {
        (_, Some(c)) => ShellExit::Code(c),
        (Some("failed"), None) => ShellExit::Failed,
        (Some("killed" | "stopped"), None) => ShellExit::Killed,
        _ => ShellExit::Unknown,
    };
    Some(ShellEvent::Ended { id, exit })
}

/// `... failed with exit code 3` / `... completed (exit code 0)`.
fn exit_code_in(summary: &str) -> Option<i32> {
    let rest = &summary[summary.rfind("exit code")? + "exit code".len()..];
    let rest = rest.trim_start();
    let end = rest
        .char_indices()
        .find(|&(i, c)| !(c.is_ascii_digit() || (i == 0 && c == '-')))
        .map_or(rest.len(), |(i, _)| i);
    rest[..end].parse().ok()
}

/// First non-blank line, at most `TEXT_MAX_CHARS`.
fn first_line(s: &str) -> Option<String> {
    s.lines().map(str::trim).find(|l| !l.is_empty()).map(clip)
}

/// First useful string of the tool input; paths under `cwd` are made relative.
fn tool_target(input: &Value, cwd: Option<&str>) -> Option<String> {
    const KEYS: [&str; 9] = [
        "file_path",
        "notebook_path",
        "command",
        "pattern",
        "path",
        "url",
        "query",
        "description",
        "subagent_type",
    ];
    let (key, val) = KEYS.iter().find_map(|k| {
        input.get(*k).and_then(Value::as_str).filter(|s| !s.trim().is_empty()).map(|s| (*k, s))
    })?;
    let val = match (key, cwd) {
        ("file_path" | "notebook_path" | "path", Some(cwd)) if !cwd.is_empty() => val
            .strip_prefix(cwd.trim_end_matches(['/', '\\']))
            .and_then(|rest| rest.strip_prefix(['/', '\\']))
            .filter(|rest| !rest.is_empty())
            .unwrap_or(val),
        _ => val,
    };
    Some(clip(val))
}

/// `error` is a type code (`rate_limit`, `model_not_found`); `error_details` is optional prose like "429 Too Many Requests".
fn failure_summary(v: &Value) -> String {
    str_at(v, "/error_details")
        .filter(|s| !s.trim().is_empty())
        .or_else(|| str_at(v, "/error").map(|e| e.replace('_', " ")))
        .map(|d| clip(&format!("API error: {d}")))
        .unwrap_or_default()
}

/// First line, at most `TEXT_MAX_CHARS`; the state engine truncates further for display.
fn clip(s: &str) -> String {
    s.lines().next().unwrap_or("").trim().chars().take(TEXT_MAX_CHARS).collect()
}

fn str_at(v: &Value, ptr: &str) -> Option<String> {
    v.pointer(ptr).and_then(Value::as_str).map(str::to_owned)
}

fn num_at(v: &Value, ptr: &str) -> Option<f64> {
    v.pointer(ptr).and_then(Value::as_f64)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    const SID: &str = "aaaaaaaa-1111-4222-8333-444444444444";

    fn fixture(name: &str) -> String {
        let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/legacy/hooks").join(name);
        std::fs::read_to_string(path).unwrap()
    }

    fn parse(name: &str, body: &str) -> Result<Routed, &'static str> {
        let v: Value = serde_json::from_str(body).map_err(|_| "malformed JSON")?;
        parse_hook(name, &v).map(|p| p.routed)
    }

    fn hook(name: &str, file: &str) -> Routed {
        parse(name, &fixture(file)).unwrap()
    }

    #[test]
    fn maps_every_hook_fixture_to_its_event() {
        let cases = [
            ("SessionStart", "session_start.json", Event::SessionStart),
            ("UserPromptSubmit", "user_prompt_submit.json", Event::UserPromptSubmit),
            (
                "PreToolUse",
                "pre_tool_use_edit.json",
                Event::PreToolUse { tool: "Edit".into(), target: Some("src\\main.ts".into()), description: None },
            ),
            (
                "PreToolUse",
                "pre_tool_use_bash.json",
                Event::PreToolUse {
                    tool: "Bash".into(),
                    target: Some("npm test".into()),
                    description: Some("Run the test suite".into()),
                },
            ),
            (
                "PreToolUse",
                "pre_tool_use_agent.json",
                Event::PreToolUse {
                    tool: "Agent".into(),
                    target: Some("Read note.txt and report contents".into()),
                    description: None,
                },
            ),
            ("PostToolUse", "post_tool_use.json", Event::PostToolUse),
            (
                "PostToolUseFailure",
                "post_tool_use_failure.json",
                Event::ToolFailed { tool: "Bash".into(), event: Box::new(Event::PostToolUse) },
            ),
            (
                "PermissionRequest",
                "permission_request.json",
                Event::Notification { message: "Needs permission: Write perm.txt".into(), idle: false },
            ),
            (
                "Notification",
                "notification_permission.json",
                Event::Notification { message: "Claude needs your permission".into(), idle: false },
            ),
            (
                "Notification",
                "notification_idle.json",
                Event::Notification { message: "Claude is waiting for your input".into(), idle: true },
            ),
            ("Stop", "stop.json", Event::Stop),
            (
                "StopFailure",
                "stop_failure.json",
                Event::StopFailure { summary: "API error: model not found".into() },
            ),
            (
                "SubagentStop",
                "subagent_stop.json",
                Event::SubagentStop {
                    agent_id: Some("a0123456789abcdef".into()),
                    result: Some("note.txt says hello".into()),
                },
            ),
            (
                "SubagentStart",
                "subagent_start.json",
                Event::SubagentStart { agent_id: "a0123456789abcdef".into(), agent_type: "general-purpose".into() },
            ),
            (
                "PreToolUse",
                "subagent_pre_tool_use_read.json",
                Event::Subagent {
                    agent_id: "a665acd7e219f0015".into(),
                    agent_type: "general-purpose".into(),
                    event: Box::new(Event::PreToolUse { tool: "Read".into(), target: Some("b.txt".into()), description: None }),
                },
            ),
            (
                "PostToolUse",
                "subagent_post_tool_use_read.json",
                Event::Subagent {
                    agent_id: "a665acd7e219f0015".into(),
                    agent_type: "general-purpose".into(),
                    event: Box::new(Event::PostToolUse),
                },
            ),
            (
                "PermissionRequest",
                "permission_request_subagent.json",
                Event::Subagent {
                    agent_id: "a0123456789abcdef".into(),
                    agent_type: "general-purpose".into(),
                    event: Box::new(Event::Notification { message: "Needs permission: Write f.txt".into(), idle: false }),
                },
            ),
            ("PostToolUse", "post_tool_use_agent_async.json", Event::PostToolUse),
            ("SessionEnd", "session_end.json", Event::Ended),
            (
                "PostToolUse",
                "post_tool_use_bash_background.json",
                Event::Shell {
                    update: ShellEvent::Started {
                        id: "bx33ejiyl".into(),
                        command: "sleep 2; echo build broke >&2; exit 3".into(),
                        description: "Run failing command in background".into(),
                    },
                    event: Box::new(Event::PostToolUse),
                },
            ),
            (
                "UserPromptSubmit",
                "user_prompt_submit_task_notification.json",
                Event::Shell {
                    update: ShellEvent::Ended { id: "bx33ejiyl".into(), exit: ShellExit::Code(3) },
                    event: Box::new(Event::UserPromptSubmit),
                },
            ),
            (
                "PostToolUse",
                "post_tool_use_task_stop.json",
                Event::Shell {
                    update: ShellEvent::Ended { id: "bydeacx8e".into(), exit: ShellExit::Killed },
                    event: Box::new(Event::PostToolUse),
                },
            ),
            (
                "Stop",
                "stop_background_shell.json",
                Event::Shell {
                    update: ShellEvent::Listed {
                        shells: vec![(
                            "bv4qmnt44".into(),
                            r#"node -e "require(\"http\").createServer((q,r)=>r.end(\"hi\")).listen(47932,()=>console.log(\"listening 47932\"));setTimeout(()=>process.exit(0),45000)""#.into(),
                            "Start background HTTP server on port 47932".into(),
                        )],
                    },
                    event: Box::new(Event::Stop),
                },
            ),
        ];
        for (name, file, want) in cases {
            let r = hook(name, file);
            assert_eq!(r.session_id, SID);
            assert_eq!(r.cwd.as_deref(), Some("C:\\work\\demo"));
            assert_eq!(r.event, Some(want), "{file}");
            assert!(!format!("{r:?}").contains("SECRET"), "{file} leaked payload content");
        }
    }

    #[test]
    fn only_permission_requests_carry_a_request_to_hold() {
        let v: Value = serde_json::from_str(&fixture("permission_request_subagent.json")).unwrap();
        let held = parse_hook("PermissionRequest", &v).unwrap().hold.unwrap();
        assert_eq!((held.session_id.as_str(), held.cwd.as_str(), held.tool.as_str()), (SID, "C:\\work\\demo", "Write"));
        assert_eq!(held.agent_id.as_deref(), Some("a0123456789abcdef"));
        assert_eq!(held.input, v["tool_input"]);
        assert_eq!(parse_hook("PreToolUse", &v).unwrap().hold, None);
    }

    #[test]
    fn peep_skill_calls_wrap_their_hook_event_and_other_plugins_do_not() {
        assert_eq!(hook("UserPromptSubmit", "user_prompt_submit_slash_command.json").event, Some(Event::UserPromptSubmit));
        let caveman = hook("PreToolUse", "pre_tool_use_skill.json").event.unwrap();
        assert!(matches!(caveman, Event::PreToolUse { ref tool, .. } if tool == "Skill"));
        assert_eq!(hook("PostToolUse", "post_tool_use_skill.json").event, Some(Event::PostToolUse));

        let mut v: Value = serde_json::from_str(&fixture("user_prompt_submit_slash_command.json")).unwrap();
        v["prompt"] = "/peep:ticket AV-64".into();
        let r = parse("UserPromptSubmit", &v.to_string()).unwrap();
        let want = Event::Skill {
            skill: "ticket".into(),
            ticket: Some(crate::state::TicketLink { id: "AV-64".into(), title: None }),
            steps: skill::steps("ticket"),
            event: Box::new(Event::UserPromptSubmit),
        };
        assert_eq!(r.event, Some(want));
    }

    #[test]
    fn question_fixtures_map_to_the_question_text_and_a_plain_post_tool_use() {
        let asked = hook("PermissionRequest", "permission_request_question.json");
        assert_eq!(asked.event, Some(Event::Notification { message: "Which colour?".into(), idle: false }));
        assert_eq!(hook("PostToolUse", "post_tool_use_question.json").event, Some(Event::PostToolUse));
    }

    #[test]
    fn unknown_hook_names_parse_to_no_event() {
        assert_eq!(hook("PreCompact", "stop.json").event, None);
    }

    #[test]
    fn subagent_handback_message_is_the_target_and_events_without_agent_id_stay_unscoped() {
        let body = format!(
            r#"{{"session_id":"{SID}","agent_id":"a1","agent_type":"Explore","tool_name":"SubagentHandback","tool_input":{{"message":"\n Found 3 issues\nSECRET"}}}}"#
        );
        let r = parse("PreToolUse", &body).unwrap();
        let Some(Event::Subagent { event, .. }) = r.event else { panic!("{r:?}") };
        assert_eq!(*event, Event::PreToolUse { tool: "SubagentHandback".into(), target: Some("Found 3 issues".into()), description: None });

        let internal = format!(r#"{{"session_id":"{SID}","agent_type":"","last_assistant_message":""}}"#);
        let r = parse("SubagentStop", &internal).unwrap();
        assert_eq!(r.event, Some(Event::SubagentStop { agent_id: None, result: None }));
        let r = parse("SubagentStart", &internal).unwrap();
        assert_eq!(r.event, None, "SubagentStart without agent_id is dropped");
        let r = parse("Stop", &fixture("subagent_stop.json").replace("SubagentStop", "Stop")).unwrap();
        assert_eq!(r.event, Some(Event::Stop), "only tool and notification events are scoped");
    }

    #[test]
    fn task_notifications_map_status_and_exit_code() {
        let note = |status: &str, summary: &str| {
            let prompt = format!("<task-notification>\n<task-id>b1</task-id>\n<status>{status}</status>\n<summary>{summary}</summary>\n</task-notification>");
            let body = serde_json::json!({ "session_id": SID, "prompt": prompt }).to_string();
            match parse("UserPromptSubmit", &body).unwrap().event {
                Some(Event::Shell { update: ShellEvent::Ended { id, exit }, event }) if *event == Event::UserPromptSubmit => {
                    assert_eq!(id, "b1");
                    Some(exit)
                }
                Some(Event::UserPromptSubmit) => None,
                other => panic!("{other:?}"),
            }
        };
        assert_eq!(note("completed", "Background command \"x\" completed (exit code 0)"), Some(ShellExit::Code(0)));
        assert_eq!(note("failed", "Background command \"x\" failed with exit code 127"), Some(ShellExit::Code(127)));
        assert_eq!(note("failed", "Background command \"x\" failed"), Some(ShellExit::Failed));
        assert_eq!(note("killed", "Background command \"x\" was stopped"), Some(ShellExit::Killed));
        assert_eq!(note("completed", "Agent \"x\" completed"), Some(ShellExit::Unknown));
        assert_eq!(exit_code_in("failed with exit code -1"), Some(-1));

        let plain = format!(r#"{{"session_id":"{SID}","prompt":"run <task-notification> please"}}"#);
        assert_eq!(parse("UserPromptSubmit", &plain).unwrap().event, Some(Event::UserPromptSubmit));
    }

    #[test]
    fn foreground_bash_and_shell_less_stop_carry_no_shell_update() {
        assert_eq!(hook("PostToolUse", "post_tool_use.json").event, Some(Event::PostToolUse));
        assert_eq!(hook("Stop", "stop.json").event, Some(Event::Stop));
        let fg = format!(r#"{{"session_id":"{SID}","tool_name":"Bash","tool_input":{{"command":"ls"}},"tool_response":{{"stdout":"x"}}}}"#);
        assert_eq!(parse("PostToolUse", &fg).unwrap().event, Some(Event::PostToolUse));
        let sub = format!(
            r#"{{"session_id":"{SID}","agent_id":"a1","agent_type":"Explore","tool_name":"PowerShell","tool_input":{{"command":"npm run dev"}},"tool_response":{{"backgroundTaskId":"b9"}}}}"#
        );
        let Some(Event::Shell { update, event }) = parse("PostToolUse", &sub).unwrap().event else { panic!() };
        assert_eq!(update, ShellEvent::Started { id: "b9".into(), command: "npm run dev".into(), description: String::new() });
        assert!(matches!(*event, Event::Subagent { .. }), "a subagent's shell still belongs to the session");
    }

    #[test]
    fn stop_failure_prefers_error_details() {
        let body = format!(r#"{{"session_id":"{SID}","error":"rate_limit","error_details":"429 Too Many Requests"}}"#);
        let r = parse("StopFailure", &body).unwrap();
        assert_eq!(r.event, Some(Event::StopFailure { summary: "API error: 429 Too Many Requests".into() }));
    }

    #[test]
    fn notification_without_type_falls_back_to_message() {
        let body = format!(r#"{{"session_id":"{SID}","message":"Claude is waiting for your input"}}"#);
        let r = parse("Notification", &body).unwrap();
        assert!(matches!(r.event, Some(Event::Notification { idle: true, .. })));
    }

    #[test]
    fn tool_targets() {
        let t = |input: Value, cwd: Option<&str>| tool_target(&input, cwd);
        assert_eq!(
            t(serde_json::json!({"pattern": "TODO", "path": "src"}), None).as_deref(),
            Some("TODO")
        );
        assert_eq!(t(serde_json::json!({"url": "https://x.dev", "prompt": "p"}), None).as_deref(), Some("https://x.dev"));
        assert_eq!(
            t(serde_json::json!({"description": "explore", "prompt": "secret"}), None).as_deref(),
            Some("explore")
        );
        assert_eq!(t(serde_json::json!({"file_path": "D:/other/a.rs"}), Some("C:/work")).as_deref(), Some("D:/other/a.rs"));
        assert_eq!(t(serde_json::json!({"file_path": "C:/work/a.rs"}), Some("C:/work/")).as_deref(), Some("a.rs"));
        assert_eq!(t(serde_json::json!({"todos": []}), None), None);
        assert_eq!(t(serde_json::json!({"command": "x".repeat(500)}), None).unwrap().chars().count(), TEXT_MAX_CHARS);
    }

    #[test]
    fn statusline_reduces_to_model_context_and_rate_limits() {
        let v: Value = serde_json::from_str(&fixture("statusline.json")).unwrap();
        let r = parse_statusline(&v).unwrap();
        assert_eq!(r.session_id, SID);
        assert_eq!(
            r.event,
            Some(Event::Statusline {
                model: Some("Opus".into()),
                context_pct: Some(37.5),
                tokens: Some(75_000),
                cache_ttl_ms: Some(3_600_000)
            })
        );
        assert_eq!(r.rate_limits, Some(((42.0, 18.0), (Some(1_794_592_800_000), Some(1_794_960_000_000)))));

        let r = parse_statusline(&serde_json::json!({ "session_id": SID })).unwrap();
        assert_eq!(r.event, Some(Event::Statusline { model: None, context_pct: None, tokens: None, cache_ttl_ms: None }));
        assert_eq!(r.rate_limits, None);
    }

    #[test]
    fn rejects_malformed_or_anonymous_payloads() {
        assert!(parse("Stop", "{nope").is_err());
        assert!(parse("Stop", "[]").is_err());
        assert!(parse("Stop", r#"{"session_id":""}"#).is_err());
        assert!(parse_statusline(&serde_json::json!([])).is_err());
    }

    fn note_of(name: &str, file: &str) -> Option<Note> {
        let v: Value = serde_json::from_str(&fixture(file)).unwrap();
        activity_note(name, &v, str_at(&v, "/cwd").as_deref())
    }

    #[test]
    fn activity_notes_keep_paths_counts_and_the_first_reply_line_only() {
        let edit = fixture("pre_tool_use_edit.json").replace("PreToolUse", "PostToolUse");
        let v: Value = serde_json::from_str(&edit).unwrap();
        let note = activity_note("PostToolUse", &v, Some("C:\\work\\demo"));
        assert_eq!(note, Some(Note::File("src\\main.ts".into())));
        assert!(!format!("{note:?}").contains("SECRET"));
        assert_eq!(activity_note("PostToolUseFailure", &v, Some("C:\\work\\demo")), None, "a failed edit changed nothing");
        assert_eq!(note_of("PostToolUse", "post_tool_use_bash_background.json"), Some(Note::Command));
        assert_eq!(note_of("PostToolUse", "post_tool_use.json"), None, "reads are not changes");
        assert_eq!(note_of("UserPromptSubmit", "user_prompt_submit.json"), Some(Note::Prompt));
        assert_eq!(note_of("Stop", "stop.json"), Some(Note::Stop { line: Some("SECRET-ASSISTANT-TEXT".into()) }));
        assert_eq!(note_of("StopFailure", "stop_failure.json"), Some(Note::Stop { line: None }));
        assert_eq!(note_of("PreToolUse", "pre_tool_use_bash.json"), None);
    }
}
