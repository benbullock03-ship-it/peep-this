//! Peep skill calls in hook payloads (AV-54): a verbatim `/peep:<skill> [args]` prompt, or the `Skill` tool.

use serde_json::Value;

/// `(skill, args)` without the `peep:` namespace; other plugins' skills give `None`.
pub fn peep_call(hook: &str, v: &Value) -> Option<(String, String)> {
    let (skill, args) = match hook {
        "UserPromptSubmit" => {
            let rest = v.get("prompt")?.as_str()?.trim_start().strip_prefix("/peep:")?;
            rest.split_once(char::is_whitespace).unwrap_or((rest, ""))
        }
        "PreToolUse" if v.get("tool_name")?.as_str()? == "Skill" => {
            let input = v.get("tool_input")?;
            let skill = input.get("skill")?.as_str()?.strip_prefix("peep:")?;
            (skill, input.get("args").and_then(Value::as_str).unwrap_or(""))
        }
        _ => return None,
    };
    (!skill.is_empty()).then(|| (skill.to_string(), args.trim().to_string()))
}

/// Most steps the drive face has pips for (skill-pack-3 SPEC §04).
const STEPS_MAX: usize = 6;

/// The `steps: [a, b]` list of a SKILL.md frontmatter (AV-124); empty when absent, malformed or longer than the face holds.
pub fn steps_in(md: &str) -> Vec<String> {
    let mut lines = md.lines();
    if lines.next().map(str::trim) != Some("---") {
        return Vec::new();
    }
    let Some(list) = lines
        .take_while(|l| l.trim() != "---")
        .find_map(|l| l.strip_prefix("steps:"))
        .and_then(|v| v.trim().strip_prefix('[')?.strip_suffix(']'))
    else {
        return Vec::new();
    };
    let steps: Vec<String> =
        list.split(',').map(|s| s.trim().trim_matches(['"', '\'']).to_string()).filter(|s| !s.is_empty()).collect();
    if steps.len() > STEPS_MAX { Vec::new() } else { steps }
}

/// Steps of a Peep skill from the plugin the widget installs (install.rs `Paths::plugin_dir`); empty when unreadable.
pub fn steps(skill: &str) -> Vec<String> {
    if !skill.chars().all(|c| c.is_ascii_lowercase() || c == '-') {
        return Vec::new();
    }
    let md = crate::install::Paths::for_this_machine().plugin_dir.join("skills").join(skill).join("SKILL.md");
    std::fs::read_to_string(md).map(|t| steps_in(&t)).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn fixture(name: &str) -> Value {
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/legacy/hooks").join(name);
        serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap()
    }

    #[test]
    fn peep_slash_prompt_and_skill_tool_parse() {
        let mut v = fixture("user_prompt_submit_slash_command.json");
        assert_eq!(peep_call("UserPromptSubmit", &v), None, "caveman: is not peep:");
        v["prompt"] = json!("/peep:ticket close AV-12\nmore");
        assert_eq!(peep_call("UserPromptSubmit", &v), Some(("ticket".into(), "close AV-12\nmore".into())));
        v["prompt"] = json!("/peep:packup");
        assert_eq!(peep_call("UserPromptSubmit", &v), Some(("packup".into(), "".into())));
        v["prompt"] = json!("please run /peep:ticket AV-1");
        assert_eq!(peep_call("UserPromptSubmit", &v), None);

        let mut v = fixture("pre_tool_use_skill.json");
        assert_eq!(peep_call("PreToolUse", &v), None);
        v["tool_input"]["skill"] = json!("peep:shoot");
        assert_eq!(peep_call("PreToolUse", &v), Some(("shoot".into(), "probe".into())));
        assert_eq!(peep_call("PostToolUse", &fixture("post_tool_use_skill.json")), None);
    }

    #[test]
    fn steps_come_from_frontmatter_and_bad_lists_give_none() {
        let md = "---\nname: shoot\nsteps: [setup, questions, \"shots\"]\n---\n\nsteps: [not, this]\n";
        assert_eq!(steps_in(md), ["setup", "questions", "shots"]);
        assert!(steps_in("---\nname: x\n---\nsteps: [a, b]\n").is_empty(), "outside the frontmatter");
        assert!(steps_in("steps: [a, b]\n").is_empty(), "no frontmatter");
        assert!(steps_in("---\nsteps: a, b\n---\n").is_empty(), "not a list");
        assert!(steps_in("---\nsteps: [a, b, c, d, e, f, g]\n---\n").is_empty(), "more than the face holds");
        assert_eq!(steps("ducks"), ["setup", "note", "gather", "ask", "read-back", "act"]);
        assert!(steps("no-such-skill").is_empty());
        assert!(steps("../ducks").is_empty());
    }
}
