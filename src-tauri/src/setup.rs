//! AV-130: the Make it yours page's preference keys in `<repo>/.peep/setup.md` (formats.md §1).

use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde::Serialize;
use serde_json::Value;

use crate::store::Store;
use crate::tickets::frontmatter;

const ROUND_DEFAULT: u8 = 4;
const WIDTHS_DEFAULT: [u32; 2] = [375, 1280];
const WIDTH_RANGE: std::ops::RangeInclusive<u32> = 320..=3840;
const WIDTHS_MAX: usize = 5;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Prefs {
    pub root: String,
    pub setup: bool,
    pub skills_off: Vec<String>,
    pub qt_round: u8,
    pub shoot_widths: Vec<u32>,
}

fn setup_path(root: &Path) -> PathBuf {
    root.join(".peep").join("setup.md")
}

fn list(v: &str) -> Vec<&str> {
    v.trim_matches(['[', ']']).split(',').map(str::trim).filter(|s| !s.is_empty()).collect()
}

fn widths(v: Option<&str>) -> Option<Vec<u32>> {
    let w: Vec<u32> = list(v?).iter().filter_map(|s| s.parse().ok()).collect();
    (!w.is_empty()).then_some(w)
}

/// What Shoot covers when `shoot.widths` is absent: the `widths` key, else the default.
fn default_widths(keys: &std::collections::HashMap<&str, &str>) -> Vec<u32> {
    widths(keys.get("widths").copied()).unwrap_or(WIDTHS_DEFAULT.to_vec())
}

pub fn read(root: &Path) -> Prefs {
    let text = std::fs::read_to_string(setup_path(root)).ok();
    let keys = text.as_deref().and_then(frontmatter).unwrap_or_default();
    Prefs {
        root: root.to_string_lossy().into_owned(),
        setup: text.is_some(),
        skills_off: keys.get("skills.off").map(|v| list(v).into_iter().map(String::from).collect()).unwrap_or_default(),
        qt_round: keys.get("qt.round").and_then(|v| v.parse().ok()).filter(|r| (2..=4).contains(r)).unwrap_or(ROUND_DEFAULT),
        shoot_widths: widths(keys.get("shoot.widths").copied()).unwrap_or_else(|| default_widths(&keys)),
    }
}

/// Sets `key` in the frontmatter, or removes it with None; every other line keeps its bytes. None without frontmatter.
pub fn set_key(text: &str, key: &str, value: Option<&str>) -> Option<String> {
    let eol = if text.contains("\r\n") { "\r\n" } else { "\n" };
    let lines: Vec<&str> = text.split_inclusive('\n').collect();
    if lines.first()?.trim_start_matches('\u{feff}').trim() != "---" {
        return None;
    }
    let close = lines.iter().skip(1).position(|l| l.trim() == "---")? + 1;
    let is_key = |l: &str| l.split_once(':').is_some_and(|(k, _)| k.trim() == key);
    let mut out = String::with_capacity(text.len() + key.len() + 16);
    let mut written = false;
    for (i, l) in lines.iter().enumerate() {
        let in_front = i > 0 && i < close;
        if in_front && is_key(l) {
            if let (Some(v), false) = (value, written) {
                let end = &l[l.trim_end_matches(['\r', '\n']).len()..];
                out.push_str(&format!("{key}: {v}{}", if end.is_empty() { eol } else { end }));
                written = true;
            }
            continue;
        }
        if i == close && !written {
            if let Some(v) = value {
                out.push_str(&format!("{key}: {v}{eol}"));
            }
        }
        out.push_str(l);
    }
    Some(out)
}

/// The line to write for one page key, or None when the value is that key's default.
fn line_value(key: &str, value: &Value, defaults: &[u32]) -> Result<Option<String>, String> {
    match key {
        "skills.off" => {
            let names: Vec<&str> = value.as_array().ok_or("skills.off takes a list")?.iter().filter_map(Value::as_str).collect();
            if names.iter().any(|n| n.is_empty() || !n.bytes().all(|b| b.is_ascii_lowercase())) {
                return Err("not a skill name".into());
            }
            Ok((!names.is_empty()).then(|| names.join(", ")))
        }
        "qt.round" => {
            let r = value.as_u64().filter(|r| (2..=4).contains(r)).ok_or("qt.round is 2 to 4")?;
            Ok((r != ROUND_DEFAULT as u64).then(|| r.to_string()))
        }
        "shoot.widths" => {
            let mut w: Vec<u32> = value
                .as_array()
                .ok_or("shoot.widths takes a list")?
                .iter()
                .map(|v| v.as_u64().and_then(|n| u32::try_from(n).ok()).filter(|n| WIDTH_RANGE.contains(n)))
                .collect::<Option<_>>()
                .ok_or("widths are 320 to 3840")?;
            w.sort_unstable();
            w.dedup();
            if w.is_empty() || w.len() > WIDTHS_MAX {
                return Err("1 to 5 widths".into());
            }
            Ok((w != defaults).then(|| w.iter().map(u32::to_string).collect::<Vec<_>>().join(", ")))
        }
        _ => Err(format!("not a page key: {key}")),
    }
}

/// Writes one page key; a repo without a setup file is left alone.
pub fn set(root: &Path, key: &str, value: &Value) -> Result<Prefs, String> {
    let path = setup_path(root);
    let text = std::fs::read_to_string(&path).map_err(|_| "no setup in this repo".to_string())?;
    let keys = frontmatter(&text).ok_or("the setup has no frontmatter")?;
    let line = line_value(key, value, &default_widths(&keys))?;
    let next = set_key(&text, key, line.as_deref()).ok_or("the setup has no frontmatter")?;
    if next != text {
        let tmp = path.with_extension("md.tmp");
        std::fs::write(&tmp, &next).and_then(|_| std::fs::rename(&tmp, &path)).map_err(|e| e.to_string())?;
    }
    Ok(read(root))
}

/// Only a live repo's root, so the page cannot write anywhere else.
fn live_root(store: &Store, root: &str) -> Result<PathBuf, String> {
    store.snapshot().repos.iter().find(|r| r.root == root).map(|r| PathBuf::from(&r.root)).ok_or_else(|| format!("not a live repo: {root}"))
}

#[tauri::command]
pub fn repo_prefs(root: String, store: tauri::State<'_, Arc<Store>>) -> Result<Prefs, String> {
    Ok(read(&live_root(&store, &root)?))
}

#[tauri::command]
pub fn set_repo_pref(root: String, key: String, value: Value, store: tauri::State<'_, Arc<Store>>) -> Result<Prefs, String> {
    set(&live_root(&store, &root)?, &key, &value)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn repo(name: &str, setup: Option<&[u8]>) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("peepthis-setup-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join(".peep")).unwrap();
        if let Some(s) = setup {
            std::fs::write(setup_path(&dir), s).unwrap();
        }
        dir
    }

    fn fixture() -> Vec<u8> {
        std::fs::read(Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/setup/setup.md")).unwrap()
    }

    #[test]
    fn setup_round_trip_keeps_unknown_keys_and_body_and_default_removes_the_key() {
        let original = fixture();
        let dir = repo("trip", Some(&original));
        let before = read(&dir);
        assert_eq!((before.qt_round, before.skills_off.clone(), before.shoot_widths.clone()), (3, vec![], vec![375, 768, 1280]));

        let p = set(&dir, "skills.off", &json!(["coderot"])).unwrap();
        assert_eq!(p.skills_off, vec!["coderot"]);
        let text = std::fs::read_to_string(setup_path(&dir)).unwrap();
        let orig = String::from_utf8(original.clone()).unwrap();
        // git may check the fixture out with CRLF; the writer follows whichever it finds.
        let eol = if orig.contains("\r\n") { "\r\n" } else { "\n" };
        assert_eq!(text.replace(&format!("skills.off: coderot{eol}"), ""), orig, "only the new line differs");

        set(&dir, "skills.off", &json!(["coderot", "sneak"])).unwrap();
        assert_eq!(set(&dir, "shoot.widths", &json!([1280, 375])).unwrap().shoot_widths, vec![375, 1280]);
        assert!(std::fs::read_to_string(setup_path(&dir)).unwrap().contains(&format!("shoot.widths: 375, 1280{eol}")));
        set(&dir, "qt.round", &json!(4)).unwrap();
        set(&dir, "shoot.widths", &json!([1280, 768, 375])).unwrap();
        let p = read(&dir);
        assert_eq!((p.qt_round, p.shoot_widths.clone()), (4, vec![375, 768, 1280]), "defaults read back");
        let text = std::fs::read_to_string(setup_path(&dir)).unwrap();
        assert!(!text.contains("qt.round") && !text.contains("shoot.widths"), "a key at its default is removed");
        assert!(text.contains(&format!("skills.off: coderot, sneak{eol}")));

        set(&dir, "skills.off", &json!([])).unwrap();
        set(&dir, "qt.round", &json!(3)).unwrap();
        set(&dir, "shoot.widths", &json!([375, 768, 1280])).unwrap();
        let back = std::fs::read_to_string(setup_path(&dir)).unwrap();
        assert!(back.contains(&format!("owner: ben{eol}")) && back.ends_with(&format!("Hand notes stay.{eol}")), "unknown keys and body kept");
        assert_eq!(read(&dir), before);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn setup_missing_file_writes_nothing() {
        let dir = repo("none", None);
        assert!(!read(&dir).setup);
        assert!(set(&dir, "skills.off", &json!(["coderot"])).is_err());
        assert!(!setup_path(&dir).exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn setup_set_key_keeps_crlf_and_replaces_in_place() {
        let text = "---\r\nprefix: AV\r\nqt.round: 2\r\nx: y\r\n---\r\nbody\r\n";
        assert_eq!(set_key(text, "qt.round", Some("3")).unwrap(), "---\r\nprefix: AV\r\nqt.round: 3\r\nx: y\r\n---\r\nbody\r\n");
        assert_eq!(set_key(text, "qt.round", None).unwrap(), "---\r\nprefix: AV\r\nx: y\r\n---\r\nbody\r\n");
        assert_eq!(set_key(text, "skills.off", Some("goose")).unwrap(), "---\r\nprefix: AV\r\nqt.round: 2\r\nx: y\r\nskills.off: goose\r\n---\r\nbody\r\n");
        assert_eq!(set_key("no frontmatter\n", "qt.round", Some("3")), None);
    }

    #[test]
    fn setup_rejects_values_outside_the_page_rules() {
        let d = &WIDTHS_DEFAULT;
        assert!(line_value("qt.round", &json!(5), d).is_err());
        assert!(line_value("shoot.widths", &json!([100]), d).is_err());
        assert!(line_value("shoot.widths", &json!([]), d).is_err());
        assert!(line_value("shoot.widths", &json!([320, 400, 500, 600, 700, 800]), d).is_err());
        assert!(line_value("skills.off", &json!(["../x"]), d).is_err());
        assert!(line_value("prefix", &json!("X"), d).is_err());
        assert_eq!(line_value("shoot.widths", &json!([1280, 375, 375]), d).unwrap(), None);
    }
}
