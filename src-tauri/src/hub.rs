//! The hub view's data (AV-162): the hub session's running agents, owed items and Hawk's summary, read from files. No network.

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use serde::Serialize;
use serde_json::Value;

use crate::store::Store;

const POLL: Duration = Duration::from_secs(2);
const STALE_DAYS_DEFAULT: u64 = 14;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Agent {
    pub repo: String,
    pub ticket: String,
    /// `working`, `done`, `red` or `needs you`.
    pub state: String,
    pub last_commit: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Owed {
    pub id: String,
    pub title: String,
    pub repo: String,
    pub age: u64,
    pub anchor: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Hawk {
    /// New Highs waiting for a tick, or the last run did not finish ok.
    pub lit: bool,
    pub highs: u64,
    pub failed: bool,
    /// `finished_at` as Hawk wrote it (UTC ISO).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_run: Option<String>,
    pub pushes_today: u64,
    pub page: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Hub {
    /// The live session the hub config sits under; its row carries the chicks.
    pub session: String,
    pub agents: Vec<Agent>,
    pub owed: Vec<Owed>,
    pub stale_days: u64,
    /// The hub config's `.peep/` folder, for opening the ticket hub page beside it.
    pub page: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hawk: Option<Hawk>,
}

fn json(path: &Path) -> Option<Value> {
    serde_json::from_str(std::fs::read_to_string(path).ok()?.trim_start_matches('\u{feff}')).ok()
}

fn text(v: &Value, key: &str) -> String {
    v.get(key).and_then(Value::as_str).unwrap_or_default().to_string()
}

/// `.peep/hub.json` in `cwd` or the nearest ancestor holding one.
pub fn find_config(cwd: &Path) -> Option<PathBuf> {
    cwd.ancestors().map(|d| d.join(".peep").join("hub.json")).find(|p| p.is_file())
}

/// `.peep/hub-run.json` under `home`; a missing or malformed file is no agents.
pub fn read_agents(home: &Path) -> Vec<Agent> {
    let Some(run) = json(&home.join(".peep").join("hub-run.json")) else { return Vec::new() };
    run.get("agents")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter(|a| a.get("repo").is_some_and(Value::is_string) && a.get("ticket").is_some_and(Value::is_string))
        .map(|a| Agent { repo: text(a, "repo"), ticket: text(a, "ticket"), state: text(a, "state"), last_commit: text(a, "lastCommit") })
        .collect()
}

/// `owed.json` beside the ticket hub page, oldest first.
pub fn read_owed(file: &Path) -> Vec<Owed> {
    let Some(Value::Array(items)) = json(file) else { return Vec::new() };
    let mut owed: Vec<Owed> = items
        .iter()
        .filter(|o| o.get("id").is_some_and(Value::is_string))
        .map(|o| Owed {
            id: text(o, "id"),
            title: text(o, "title"),
            repo: text(o, "repo"),
            age: o.get("age").and_then(Value::as_u64).unwrap_or(0),
            anchor: text(o, "anchor"),
        })
        .collect();
    owed.sort_by(|a, b| b.age.cmp(&a.age));
    owed
}

/// Hawk's `site/summary.json`; a missing or unreadable file reads as a failed run.
pub fn read_hawk(dir: &Path) -> Hawk {
    let page = dir.join("site").join("index.html").to_string_lossy().into_owned();
    let Some(s) = json(&dir.join("site").join("summary.json")) else {
        return Hawk { lit: true, highs: 0, failed: true, last_run: None, pushes_today: 0, page };
    };
    let run = s.get("run").filter(|r| r.is_object());
    let failed = run.map(|r| text(r, "status")) != Some("ok".into());
    let highs = s.get("waiting_for_tick").and_then(Value::as_u64).unwrap_or(0);
    Hawk {
        lit: failed || highs > 0,
        highs,
        failed,
        last_run: run.map(|r| text(r, "finished_at")).filter(|t| !t.is_empty()),
        pushes_today: s.get("refreshed").and_then(Value::as_u64).unwrap_or(0),
        page,
    }
}

/// The hub for the first live session (id, cwd) that sits under a hub config; `None` without one.
pub fn read(sessions: &[(String, String)]) -> Option<Hub> {
    let (session, file) = sessions.iter().filter(|(_, c)| !c.is_empty()).find_map(|(id, c)| Some((id.clone(), find_config(Path::new(c))?)))?;
    let base = file.parent()?;
    let cfg = json(&file)?;
    let at = |key: &str, default: &str| {
        let p = Path::new(cfg.get(key).and_then(Value::as_str).unwrap_or(default));
        if p.is_absolute() { p.to_path_buf() } else { base.join(p) }
    };
    let out = at("out", "Tickets.html");
    let page = out.parent().unwrap_or(base).to_path_buf();
    Some(Hub {
        session,
        agents: read_agents(&at("home", ".")),
        owed: read_owed(&page.join("owed.json")),
        stale_days: cfg.get("staleDays").and_then(Value::as_u64).unwrap_or(STALE_DAYS_DEFAULT),
        page: out.to_string_lossy().into_owned(),
        hawk: cfg.get("hawk").and_then(Value::as_str).map(|h| read_hawk(Path::new(h))),
    })
}

/// `file:///` URL of a page the hub config names, with an anchor only when it is plain (`t-S-12`).
fn page_url(path: &str, anchor: Option<&str>) -> Option<String> {
    let url = format!("file:///{}", path.replace('\\', "/").trim_start_matches('/'));
    match anchor.filter(|a| !a.is_empty()) {
        Some(a) if a.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') => Some(format!("{url}#{a}")),
        Some(_) => None,
        None => Some(url),
    }
}

/// Opens the ticket hub page (`what` "tickets", with an anchor) or Hawk's page ("hawk") from the hub config; nothing else.
#[tauri::command]
pub fn open_hub(store: tauri::State<'_, Arc<Store>>, what: String, anchor: Option<String>) -> Result<(), String> {
    let hub = store.snapshot().hub.ok_or("no hub config")?;
    let path = match what.as_str() {
        "tickets" => hub.page,
        "hawk" => hub.hawk.ok_or("no Hawk path in the hub config")?.page,
        _ => return Err("unknown page".into()),
    };
    crate::tray::open_url(&page_url(&path, anchor.as_deref()).ok_or("bad anchor")?);
    Ok(())
}

pub fn spawn(store: Arc<Store>) {
    let spawned = std::thread::Builder::new().name("hub".into()).spawn(move || loop {
        store.set_hub(read(&store.live_cwds()));
        std::thread::sleep(POLL);
    });
    if let Err(e) = spawned {
        eprintln!("peepthis: hub thread failed: {e}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dir(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("peepthis-hub-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    fn write(path: PathBuf, text: &str) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, text).unwrap();
    }

    fn fixture(name: &str) -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/hub").join(name)
    }

    #[test]
    fn agents_from_the_run_file_skip_malformed_entries() {
        let home = dir("agents");
        assert!(read_agents(&home).is_empty(), "missing file");
        write(home.join(".peep/hub-run.json"), "{ not json");
        assert!(read_agents(&home).is_empty(), "malformed file");
        write(home.join(".peep/hub-run.json"), "{\"agents\": []}");
        assert!(read_agents(&home).is_empty(), "empty list");
        write(home.join(".peep/hub-run.json"), &std::fs::read_to_string(fixture("hub-run.json")).unwrap());
        let a = read_agents(&home);
        assert_eq!(a.len(), 3, "the entry without a ticket is skipped");
        assert_eq!(a[1], Agent { repo: "Hawk".into(), ticket: "HK-18".into(), state: "red".into(), last_commit: "abc1234".into() });
        assert_eq!(a[0].last_commit, "", "a working agent has no commit yet");
    }

    #[test]
    fn owed_reads_oldest_first_and_tolerates_bad_files() {
        let d = dir("owed");
        assert!(read_owed(&d.join("owed.json")).is_empty(), "missing");
        write(d.join("owed.json"), "");
        assert!(read_owed(&d.join("owed.json")).is_empty(), "empty");
        write(d.join("owed.json"), "{\"a\": 1}");
        assert!(read_owed(&d.join("owed.json")).is_empty(), "not a list");
        let o = read_owed(&fixture("owed.json"));
        assert_eq!(o.iter().map(|o| (o.id.as_str(), o.age)).collect::<Vec<_>>(), vec![("S-298", 17), ("TIM-31", 9), ("SB-10", 1)]);
        assert_eq!(o[0].repo, "datamapuk");
    }

    #[test]
    fn page_urls_take_only_plain_anchors() {
        assert_eq!(page_url("C:\\v\\.peep\\Tickets.html", Some("t-S-12")).as_deref(), Some("file:///C:/v/.peep/Tickets.html#t-S-12"));
        assert_eq!(page_url("C:/v/Tickets.html", None).as_deref(), Some("file:///C:/v/Tickets.html"));
        assert_eq!(page_url("C:/v/Tickets.html", Some("x\" & calc")), None);
    }

    #[test]
    fn hawk_lights_on_highs_or_a_failed_run() {
        let d = dir("hawk");
        let h = read_hawk(&d);
        assert!(h.lit && h.failed && h.last_run.is_none(), "no summary reads as a failed run");
        write(d.join("site/summary.json"), "[[");
        assert!(read_hawk(&d).failed, "malformed");
        write(d.join("site/summary.json"), "{\"run\": {\"status\": \"ok\", \"finished_at\": \"2026-12-13T07:31:00Z\"}, \"waiting_for_tick\": 0, \"refreshed\": 1}");
        let h = read_hawk(&d);
        assert_eq!((h.lit, h.failed, h.highs, h.pushes_today), (false, false, 0, 1));
        assert_eq!(h.last_run.as_deref(), Some("2026-12-13T07:31:00Z"));
        write(d.join("site/summary.json"), "{\"run\": {\"status\": \"ok\"}, \"waiting_for_tick\": 2}");
        let h = read_hawk(&d);
        assert_eq!((h.lit, h.highs), (true, 2));
        write(d.join("site/summary.json"), "{\"run\": {\"status\": \"failed\"}, \"waiting_for_tick\": 0}");
        assert!(read_hawk(&d).lit);
    }

    #[test]
    fn nothing_without_a_hub_config_and_paths_follow_it_with_one() {
        let vault = dir("vault");
        let sessions = [("s1".to_string(), vault.to_string_lossy().into_owned())];
        assert_eq!(read(&sessions), None, "no config, no hub");
        assert_eq!(read(&[("s2".into(), String::new())]), None);
        write(vault.join(".peep/hub.json"), "{ \"home\": \"..\", \"hawk\": \"nowhere\" }");
        write(vault.join(".peep/hub-run.json"), "{\"agents\": [{\"repo\": \"R\", \"ticket\": \"R-1\", \"state\": \"working\"}]}");
        write(vault.join(".peep/owed.json"), "[{\"id\": \"R-2\", \"title\": \"t\", \"repo\": \"R\", \"age\": 3, \"anchor\": \"Tickets.html#t-R-2\"}]");
        let sub = vault.join("deep");
        std::fs::create_dir_all(&sub).unwrap();
        let hub = read(&[("s3".into(), sub.to_string_lossy().into_owned())]).expect("config found from a subfolder");
        assert_eq!((hub.session.as_str(), hub.agents.len(), hub.owed.len(), hub.stale_days), ("s3", 1, 1, 14));
        assert!(hub.hawk.is_some_and(|h| h.failed), "a named but absent Hawk path reads as failed");
        write(vault.join(".peep/hub.json"), "{ not json");
        assert_eq!(read(&sessions), None, "a malformed config shows nothing");
    }
}
