//! Integration install and uninstall (spec §7): hook entries and the statusline wrapper in `~/.claude/settings.json`,
//! plus the `peep` plugin through Claude Code's own `claude plugin` commands (AV-62).

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

use serde_json::{Map, Value};

use crate::ingest::hooks;
use crate::ingest::server::{self, Endpoint};
use crate::statusline_original;
use crate::store::{Integration, Store};

pub const WRAPPER_EXE: &str = "peepthis-statusline.exe";
const WRAPPER_MARK: &str = "peepthis-statusline";
const BACKUP_INFIX: &str = ".peepthis-backup-";
const TMP_SUFFIX: &str = ".peepthis-tmp";
const BOM: &[u8] = b"\xEF\xBB\xBF";
const MARKETPLACE: &str = "peep-this";
const PLUGIN_ID: &str = "peep@peep-this";

#[derive(Debug, Clone)]
pub struct Paths {
    pub settings: PathBuf,
    pub data_dir: PathBuf,
    /// The freshly built or bundled wrapper, next to the main exe.
    pub wrapper_src: PathBuf,
    /// The `peep` plugin, which is also its own marketplace.
    pub plugin_dir: PathBuf,
}

impl Paths {
    pub fn for_this_machine() -> Paths {
        let exe_dir = std::env::current_exe().ok().and_then(|exe| exe.parent().map(Path::to_path_buf)).unwrap_or_default();
        // Dev uses the repo copy so skill edits apply live; release uses the bundled resource (tauri.conf.json), which sits next to the exe on Windows.
        let plugin_dir = if cfg!(debug_assertions) {
            Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap_or(Path::new(".")).join("plugin")
        } else {
            exe_dir.join("plugin")
        };
        Paths {
            settings: claude_settings_path(),
            data_dir: server::default_dir(),
            wrapper_src: exe_dir.join(WRAPPER_EXE),
            plugin_dir,
        }
    }

    /// Only ever this exact folder: `claude plugin marketplace remove` leaves it behind (AV-55).
    fn plugin_cache(&self) -> Option<PathBuf> {
        self.settings.parent().map(|d| d.join("plugins").join("cache").join(MARKETPLACE))
    }

    /// Copied here so dev rebuilds never lock it and the path survives the app moving.
    pub fn wrapper_dest(&self) -> PathBuf {
        self.data_dir.join("bin").join(WRAPPER_EXE)
    }
}

/// Claude Code honours `CLAUDE_CONFIG_DIR` in place of `~/.claude`.
fn claude_settings_path() -> PathBuf {
    let dir = match std::env::var_os("CLAUDE_CONFIG_DIR").filter(|d| !d.is_empty()) {
        Some(d) => PathBuf::from(d),
        None => PathBuf::from(std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME")).unwrap_or_default())
            .join(".claude"),
    };
    dir.join("settings.json")
}

/// Forward slashes because Claude Code runs the statusline through Git Bash.
pub fn status_line_command(exe: &Path) -> String {
    let s = exe.to_string_lossy().replace('\\', "/");
    if s.contains(' ') { format!("\"{s}\"") } else { s }
}

/// Ours: a relay command hook, or a loopback http entry from installs before AV-73.
fn is_our_hook(h: &Value) -> bool {
    let field = |k| h.get(k).and_then(Value::as_str);
    match field("type") {
        Some("http") => field("url").is_some_and(|u| u.starts_with("http://127.0.0.1:") && u.contains("/hook/")),
        Some("command") => field("command").is_some_and(|c| c.contains(WRAPPER_MARK) && c.contains(" hook ")),
        _ => false,
    }
}

fn is_our_status_line(v: &Value) -> bool {
    v.get("command").and_then(Value::as_str).is_some_and(|c| c.contains(WRAPPER_MARK))
}

/// Removes our hook entries, then any group, event array or `hooks` object our removal left empty.
fn strip_hooks(root: &mut Map<String, Value>, prune_root: bool) -> bool {
    let Some(Value::Object(events)) = root.get_mut("hooks") else { return false };
    let mut any = false;
    events.retain(|_, groups| {
        let Value::Array(list) = groups else { return true };
        let mut touched = false;
        list.retain_mut(|group| {
            let Some(Value::Array(hs)) = group.get_mut("hooks") else { return true };
            let before = hs.len();
            hs.retain(|h| !is_our_hook(h));
            if hs.len() == before {
                return true;
            }
            touched = true;
            !hs.is_empty()
        });
        any |= touched;
        !(touched && list.is_empty())
    });
    if prune_root && any && events.is_empty() {
        root.shift_remove("hooks");
    }
    any
}

/// Applies an install to `root`; returns the `statusLine` value to record as the original, or `None` to keep the record.
/// `command` is the quoted relay, used bare for the statusLine and with `hook <Event>` for each hook.
fn apply_install(root: &mut Map<String, Value>, command: &str) -> Result<Option<Value>, String> {
    strip_hooks(root, false);
    let events = root.entry("hooks").or_insert_with(|| Value::Object(Map::new()));
    let Value::Object(events) = events else { return Err("settings.json: `hooks` is not an object".into()) };
    let ours = hooks::settings_hooks(command);
    for (event, groups) in ours.as_object().into_iter().flatten() {
        let slot = events.entry(event.clone()).or_insert_with(|| Value::Array(Vec::new()));
        let Value::Array(list) = slot else { return Err(format!("settings.json: `hooks.{event}` is not an array")) };
        list.extend(groups.as_array().into_iter().flatten().cloned());
    }

    let current = root.get("statusLine").cloned();
    // Re-recording a statusLine that is already ours would make the wrapper its own original.
    let record = match &current {
        Some(v) if is_our_status_line(v) => None,
        Some(v) => Some(v.clone()),
        None => Some(Value::Null),
    };
    let mut sl = match current {
        Some(Value::Object(m)) => m,
        _ => Map::new(),
    };
    sl.insert("type".into(), "command".into());
    sl.insert("command".into(), command.into());
    root.insert("statusLine".into(), Value::Object(sl));
    Ok(record)
}

/// `record` is the parsed `statusline-original.json` (`None` when there is none). Returns whether `root` changed.
fn apply_uninstall(root: &mut Map<String, Value>, record: Option<&Value>) -> bool {
    let mut changed = strip_hooks(root, true);
    match root.get("statusLine") {
        Some(sl) if is_our_status_line(sl) => {
            match record.and_then(|r| r.get("statusLine")).filter(|v| !v.is_null()) {
                Some(original) => {
                    root.insert("statusLine".into(), original.clone());
                }
                None => {
                    root.shift_remove("statusLine");
                }
            }
            changed = true;
        }
        Some(_) => println!("peepthis: statusLine was changed since install; leaving it"),
        None => {}
    }
    changed
}

/// `Ok(None)` when the file does not exist. Refuses anything that is not a JSON object.
fn read_settings(path: &Path) -> Result<Option<(Vec<u8>, Map<String, Value>)>, String> {
    let raw = match fs::read(path) {
        Ok(r) => r,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(format!("could not read {}: {e}", path.display())),
    };
    let text = raw.strip_prefix(BOM).unwrap_or(&raw);
    match serde_json::from_slice::<Value>(text) {
        Ok(Value::Object(m)) => Ok(Some((raw, m))),
        Ok(_) => Err(format!("{} is not a JSON object; left unchanged", path.display())),
        Err(e) => Err(format!("{} is not valid JSON ({e}); left unchanged", path.display())),
    }
}

fn to_pretty(root: Map<String, Value>) -> Result<String, String> {
    let mut text = serde_json::to_string_pretty(&Value::Object(root)).map_err(|e| e.to_string())?;
    text.push('\n');
    serde_json::from_str::<Value>(&text).map_err(|e| format!("refusing to write settings: output does not parse ({e})"))?;
    Ok(text)
}

fn with_suffix(path: &Path, suffix: &str) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(suffix);
    path.with_file_name(name)
}

fn write_atomic(path: &Path, bytes: &[u8]) -> io::Result<()> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    let tmp = with_suffix(path, TMP_SUFFIX);
    fs::write(&tmp, bytes)?;
    fs::rename(&tmp, path).inspect_err(|_| {
        let _ = fs::remove_file(&tmp);
    })
}

/// `YYYYMMDD-HHMMSS`, UTC.
fn utc_stamp(t: SystemTime) -> String {
    let secs = t.duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let (days, rem) = ((secs / 86_400) as i64, secs % 86_400);
    // Howard Hinnant's civil_from_days.
    let z = days + 719_468;
    let (era, doe) = (z.div_euclid(146_097), z.rem_euclid(146_097));
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    format!("{y:04}{m:02}{d:02}-{:02}{:02}{:02}", rem / 3600, rem % 3600 / 60, rem % 60)
}

/// Never overwrites an earlier backup, which may be the only copy of the pre-install file.
fn backup(settings: &Path, raw: &[u8], now: SystemTime) -> io::Result<PathBuf> {
    let base = with_suffix(settings, &format!("{BACKUP_INFIX}{}", utc_stamp(now)));
    let mut path = base.clone();
    let mut n = 2;
    while path.exists() {
        path = with_suffix(&base, &format!("-{n}"));
        n += 1;
    }
    fs::write(&path, raw)?;
    Ok(path)
}

fn install_wrapper(src: &Path, dest: &Path) -> io::Result<()> {
    let bytes = fs::read(src)?;
    if fs::read(dest).is_ok_and(|d| d == bytes) {
        return Ok(());
    }
    if let Some(dir) = dest.parent() {
        fs::create_dir_all(dir)?;
    }
    let tmp = with_suffix(dest, ".new");
    fs::write(&tmp, &bytes)?;
    if fs::rename(&tmp, dest).is_err() {
        // A running exe cannot be overwritten, but it can be renamed out of the way.
        let old = with_suffix(dest, ".old");
        let _ = fs::remove_file(&old);
        fs::rename(dest, &old)?;
        fs::rename(&tmp, dest)?;
        let _ = fs::remove_file(&old);
    }
    Ok(())
}

/// Runs `claude <args>`; `ErrorKind::NotFound` means Claude Code is not on PATH. The seam the tests fake.
pub type ClaudeCli<'a> = dyn Fn(&[&str]) -> io::Result<()> + 'a;

pub fn run_claude(args: &[&str]) -> io::Result<()> {
    let command = |program: &str| {
        let mut c = Command::new(program);
        c.args(args).stdin(Stdio::null());
        #[cfg(windows)]
        std::os::windows::process::CommandExt::creation_flags(&mut c, 0x0800_0000); // CREATE_NO_WINDOW
        c
    };
    // `Command` only resolves `.exe`; an npm install puts `claude.cmd` on PATH instead.
    let out = command("claude").output().or_else(|e| match e.kind() {
        io::ErrorKind::NotFound if cfg!(windows) => command("claude.cmd").output(),
        _ => Err(e),
    })?;
    if out.status.success() {
        return Ok(());
    }
    let msg = [&out.stderr, &out.stdout].iter().map(|b| String::from_utf8_lossy(b).trim().to_string()).find(|s| !s.is_empty());
    Err(io::Error::other(format!("`claude {}` failed: {}", args.join(" "), msg.unwrap_or_else(|| out.status.to_string()))))
}

#[derive(Debug, PartialEq)]
pub enum PluginStep {
    Done,
    Skipped(String),
}

fn skipped(e: io::Error) -> PluginStep {
    match e.kind() {
        io::ErrorKind::NotFound => PluginStep::Skipped("Claude Code (`claude`) is not on PATH".into()),
        _ => PluginStep::Skipped(e.to_string()),
    }
}

fn install_plugin(paths: &Paths, cli: &ClaudeCli) -> PluginStep {
    if !paths.plugin_dir.join(".claude-plugin").join("marketplace.json").is_file() {
        return PluginStep::Skipped(format!("plugin not found at {}", paths.plugin_dir.display()));
    }
    // A failed add is fine when the marketplace is already there; the install decides.
    if let Err(e) = cli(&["plugin", "marketplace", "add", &paths.plugin_dir.to_string_lossy()]) {
        if e.kind() == io::ErrorKind::NotFound {
            return skipped(e);
        }
    }
    cli(&["plugin", "install", PLUGIN_ID]).map_or_else(skipped, |()| PluginStep::Done)
}

fn uninstall_plugin(paths: &Paths, cli: &ClaudeCli) -> PluginStep {
    // Fails when the plugin is already gone; removing the marketplace still has to run.
    if let Err(e) = cli(&["plugin", "uninstall", PLUGIN_ID]) {
        if e.kind() == io::ErrorKind::NotFound {
            return skipped(e);
        }
    }
    if let Err(e) = cli(&["plugin", "marketplace", "remove", MARKETPLACE]) {
        return skipped(e);
    }
    if let Some(cache) = paths.plugin_cache() {
        let _ = fs::remove_dir_all(cache);
    }
    PluginStep::Done
}

fn report(step: &PluginStep) {
    match step {
        PluginStep::Done => println!("peepthis: peep plugin step done"),
        PluginStep::Skipped(why) => println!("peepthis: peep plugin step skipped: {why}"),
    }
}

/// Hooks first; the plugin step never fails the install, it reports `Skipped`.
pub fn install(paths: &Paths, cli: &ClaudeCli) -> Result<PluginStep, String> {
    let existing = read_settings(&paths.settings)?;
    if !paths.wrapper_src.is_file() {
        return Err(format!(
            "statusline wrapper not found at {} (dev: run `cargo build --bin peepthis-statusline` in src-tauri)",
            paths.wrapper_src.display()
        ));
    }
    let (raw, mut root) = match existing {
        Some((raw, root)) => (Some(raw), root),
        None => (None, Map::new()),
    };
    let record = apply_install(&mut root, &status_line_command(&paths.wrapper_dest()))?;
    let text = to_pretty(root)?;

    if let Some(raw) = &raw {
        let b = backup(&paths.settings, raw, SystemTime::now()).map_err(|e| format!("backup failed, nothing changed: {e}"))?;
        println!("peepthis: backed up settings to {}", b.display());
    }
    install_wrapper(&paths.wrapper_src, &paths.wrapper_dest())
        .map_err(|e| format!("could not copy the statusline wrapper: {e}"))?;
    if let Some(record) = record {
        write_atomic(&statusline_original::path(&paths.data_dir), statusline_original::to_json(&record).as_bytes())
            .map_err(|e| format!("could not record the original statusLine: {e}"))?;
    }
    write_atomic(&paths.settings, text.as_bytes()).map_err(|e| format!("could not write settings: {e}"))?;
    println!("peepthis: integration installed");
    let step = install_plugin(paths, cli);
    report(&step);
    Ok(step)
}

pub fn uninstall(paths: &Paths, cli: &ClaudeCli) -> Result<PluginStep, String> {
    let record_path = statusline_original::path(&paths.data_dir);
    if let Some((raw, mut root)) = read_settings(&paths.settings)? {
        let record = fs::read(&record_path).ok().and_then(|r| {
            serde_json::from_slice::<Value>(r.strip_prefix(BOM).unwrap_or(&r)).ok()
        });
        if apply_uninstall(&mut root, record.as_ref()) {
            let text = to_pretty(root)?;
            let b = backup(&paths.settings, &raw, SystemTime::now()).map_err(|e| format!("backup failed, nothing changed: {e}"))?;
            println!("peepthis: backed up settings to {}", b.display());
            write_atomic(&paths.settings, text.as_bytes()).map_err(|e| format!("could not write settings: {e}"))?;
        }
        let _ = fs::remove_file(&record_path);
        println!("peepthis: integration uninstalled");
    }
    let step = uninstall_plugin(paths, cli);
    report(&step);
    Ok(step)
}

/// Run by the NSIS uninstaller: unhooks Claude Code, then drops the wrapper copy nothing points at any more.
pub fn remove_for_app_uninstall(paths: &Paths) -> Result<(), String> {
    remove_all(paths, &run_claude)
}

fn remove_all(paths: &Paths, cli: &ClaudeCli) -> Result<(), String> {
    uninstall(paths, cli)?;
    let dest = paths.wrapper_dest();
    for p in [with_suffix(&dest, ".old"), with_suffix(&dest, ".new"), dest.clone()] {
        let _ = fs::remove_file(p);
    }
    if let Some(dir) = dest.parent() {
        let _ = fs::remove_dir(dir); // only if empty
    }
    Ok(())
}

pub fn integration_status(paths: &Paths) -> Integration {
    let Ok(Some((_, root))) = read_settings(&paths.settings) else { return Integration::Missing };
    let ours: Vec<(&str, &Value)> = root
        .get("hooks")
        .and_then(Value::as_object)
        .into_iter()
        .flatten()
        .flat_map(|(event, groups)| {
            groups
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|g| g.get("hooks").and_then(Value::as_array))
                .flatten()
                .filter(|h| is_our_hook(h))
                .map(move |h| (event.as_str(), h))
        })
        .collect();
    let status_line = root.get("statusLine").filter(|v| is_our_status_line(v));
    if ours.is_empty() && status_line.is_none() {
        return Integration::Missing;
    }
    let dest = paths.wrapper_dest();
    let relay = status_line_command(&dest);
    let hooks_current = ours.len() == hooks::EVENTS.len()
        && hooks::EVENTS.iter().all(|event| {
            ours.iter().any(|(e, h)| {
                e == event
                    && h.get("type").and_then(Value::as_str) == Some("command")
                    && h.get("command").and_then(Value::as_str) == Some(hooks::hook_command(&relay, event).as_str())
                    && h.get("timeout").and_then(Value::as_u64) == Some(hooks::timeout_secs(event))
            })
        });
    let command_current =
        status_line.and_then(|sl| sl.get("command")).and_then(Value::as_str).is_some_and(|c| c == relay);
    let exe_current = matches!((fs::read(&paths.wrapper_src), fs::read(&dest)), (Ok(a), Ok(b)) if a == b);
    if hooks_current && command_current && exe_current { Integration::Installed } else { Integration::Outdated }
}

/// Managed Tauri state for the install commands.
pub struct Integrator {
    paths: Paths,
    endpoint: Option<Endpoint>,
    busy: Mutex<()>,
}

impl Integrator {
    pub fn new(paths: Paths, endpoint: Option<Endpoint>) -> Integrator {
        Integrator { paths, endpoint, busy: Mutex::new(()) }
    }

    pub fn refresh(&self, store: &Store) {
        if self.endpoint.is_some() {
            store.set_integration(integration_status(&self.paths));
        }
    }

    pub fn install(&self, store: &Store) -> Result<(), String> {
        let _guard = self.busy.lock().unwrap_or_else(|e| e.into_inner());
        // The relay reads the live port and token from endpoint.json, so a fallback port is fine.
        self.endpoint.as_ref().ok_or("the event server is not running")?;
        let result = install(&self.paths, &run_claude);
        self.refresh(store);
        result.map(drop).inspect_err(|e| eprintln!("peepthis: install failed: {e}"))
    }

    pub fn uninstall(&self, store: &Store) -> Result<(), String> {
        let _guard = self.busy.lock().unwrap_or_else(|e| e.into_inner());
        let result = uninstall(&self.paths, &run_claude);
        self.refresh(store);
        result.map(drop).inspect_err(|e| eprintln!("peepthis: uninstall failed: {e}"))
    }
}

// async: a plain command runs on the main thread and freezes the window for the whole install.
#[tauri::command(async)]
pub fn install_integration(it: tauri::State<'_, Integrator>, store: tauri::State<'_, Arc<Store>>) -> Result<(), String> {
    it.install(&store)
}

#[tauri::command(async)]
pub fn uninstall_integration(it: tauri::State<'_, Integrator>, store: tauri::State<'_, Arc<Store>>) -> Result<(), String> {
    it.uninstall(&store)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};
    use std::time::Duration;

    const ROUND_TRIP: [&str; 4] = ["empty.json", "statusline_only.json", "user_hooks.json", "hooks_and_padded_statusline.json"];

    fn no_claude(_: &[&str]) -> io::Result<()> {
        Err(io::ErrorKind::NotFound.into())
    }

    /// `\r` stripped: autocrlf checkouts would otherwise break the byte-exact round trips.
    fn fixture(name: &str) -> Vec<u8> {
        let raw = fs::read(Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/settings").join(name)).unwrap();
        raw.into_iter().filter(|&b| b != b'\r').collect()
    }

    struct Env {
        root: PathBuf,
        paths: Paths,
    }

    impl Drop for Env {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.root);
        }
    }

    impl Env {
        fn new(settings: Option<&str>) -> Env {
            static N: AtomicU32 = AtomicU32::new(0);
            let root = std::env::temp_dir()
                .join(format!("peepthis-install-{}-{}", std::process::id(), N.fetch_add(1, Ordering::Relaxed)));
            let _ = fs::remove_dir_all(&root);
            let paths = Paths {
                settings: root.join("claude").join("settings.json"),
                data_dir: root.join("appdata"),
                wrapper_src: root.join("build").join(WRAPPER_EXE),
                plugin_dir: root.join("build").join("plugin"),
            };
            fs::create_dir_all(paths.plugin_dir.join(".claude-plugin")).unwrap();
            fs::write(paths.plugin_dir.join(".claude-plugin").join("marketplace.json"), b"{}").unwrap();
            fs::create_dir_all(root.join("claude")).unwrap();
            fs::create_dir_all(root.join("build")).unwrap();
            fs::write(&paths.wrapper_src, b"wrapper v1").unwrap();
            if let Some(name) = settings {
                fs::write(&paths.settings, fixture(name)).unwrap();
            }
            Env { root, paths }
        }

        fn settings(&self) -> Vec<u8> {
            fs::read(&self.paths.settings).unwrap()
        }

        fn json(&self) -> Value {
            serde_json::from_slice(&self.settings()).unwrap()
        }

        fn record(&self) -> Option<Value> {
            fs::read(statusline_original::path(&self.paths.data_dir)).ok().map(|r| serde_json::from_slice(&r).unwrap())
        }

        fn backups(&self) -> Vec<PathBuf> {
            let mut v: Vec<PathBuf> = fs::read_dir(self.root.join("claude"))
                .unwrap()
                .map(|e| e.unwrap().path())
                .filter(|p| p.to_string_lossy().contains(BACKUP_INFIX))
                .collect();
            v.sort();
            v
        }

        fn status(&self) -> Integration {
            integration_status(&self.paths)
        }
    }

    #[test]
    fn fixtures_are_in_written_format() {
        for name in ROUND_TRIP.iter().chain(&["stale_install.json"]) {
            let raw = fixture(name);
            let Value::Object(m) = serde_json::from_slice(&raw).unwrap() else { panic!() };
            assert_eq!(to_pretty(m).unwrap().as_bytes(), raw.as_slice(), "{name}");
        }
    }

    #[test]
    fn install_then_uninstall_restores_each_fixture() {
        for name in ROUND_TRIP {
            let env = Env::new(Some(name));
            let original = env.settings();
            assert_eq!(env.status(), Integration::Missing, "{name}");
            install(&env.paths,&no_claude).unwrap();
            assert_eq!(env.status(), Integration::Installed, "{name}");
            let backups = env.backups();
            assert_eq!(backups.len(), 1, "{name}");
            assert_eq!(fs::read(&backups[0]).unwrap(), original, "{name}");

            uninstall(&env.paths, &no_claude).unwrap();
            assert_eq!(env.json(), serde_json::from_slice::<Value>(&original).unwrap(), "{name}");
            assert_eq!(env.settings(), original, "{name}: key order and format survive");
            assert_eq!(env.status(), Integration::Missing, "{name}");
            assert!(env.record().is_none(), "{name}");
            assert_eq!(env.backups().len(), 2, "{name}: uninstall backs up too");
            assert!(!with_suffix(&env.paths.settings, TMP_SUFFIX).exists());
        }
    }

    #[test]
    fn app_uninstall_restores_settings_and_removes_the_wrapper_copy() {
        let env = Env::new(Some(ROUND_TRIP[0]));
        let original = env.settings();
        install(&env.paths,&no_claude).unwrap();
        assert!(env.paths.wrapper_dest().exists());

        remove_all(&env.paths, &no_claude).unwrap();
        assert_eq!(env.settings(), original);
        assert!(!env.paths.wrapper_dest().exists());
        assert!(!env.paths.wrapper_dest().parent().unwrap().exists());
        assert!(env.paths.data_dir.exists(), "app settings outside bin/ stay");
    }

    #[test]
    fn reinstall_is_idempotent_and_keeps_the_real_original() {
        for name in ROUND_TRIP {
            let env = Env::new(Some(name));
            install(&env.paths,&no_claude).unwrap();
            let (once, record) = (env.settings(), env.record());
            install(&env.paths,&no_claude).unwrap();
            assert_eq!(env.settings(), once, "{name}");
            assert_eq!(env.record(), record, "{name}");
            assert!(!is_our_status_line(&record.unwrap()["statusLine"]), "{name}");
        }
    }

    #[test]
    fn install_keeps_user_hooks_and_statusline_extras() {
        let env = Env::new(Some("hooks_and_padded_statusline.json"));
        let before = env.json();
        install(&env.paths,&no_claude).unwrap();
        let after = env.json();
        let pre = after["hooks"]["PreToolUse"].as_array().unwrap();
        let orig_pre = before["hooks"]["PreToolUse"].as_array().unwrap();
        assert_eq!(&pre[..orig_pre.len()], orig_pre.as_slice());
        assert_eq!(pre.len(), orig_pre.len() + 1);
        assert_eq!(after["hooks"]["SessionStart"], before["hooks"]["SessionStart"]);
        assert_eq!(after["statusLine"]["padding"], 2);
        assert_eq!(after["statusLine"]["command"], status_line_command(&env.paths.wrapper_dest()));
        assert_eq!(env.record().unwrap()["statusLine"], before["statusLine"]);
        assert_eq!(fs::read(env.paths.wrapper_dest()).unwrap(), b"wrapper v1");
        let relay = status_line_command(&env.paths.wrapper_dest());
        for event in hooks::EVENTS {
            let last = after["hooks"][event].as_array().unwrap().last().unwrap();
            assert_eq!(last["hooks"][0]["command"], hooks::hook_command(&relay, event));
        }
    }

    #[test]
    fn missing_settings_file_is_created_and_uninstalls_to_empty() {
        let env = Env::new(None);
        install(&env.paths,&no_claude).unwrap();
        assert!(env.backups().is_empty());
        assert_eq!(env.record(), Some(serde_json::json!({ "statusLine": null })));
        assert_eq!(env.status(), Integration::Installed);
        uninstall(&env.paths, &no_claude).unwrap();
        assert_eq!(env.json(), serde_json::json!({}));
    }

    #[test]
    fn install_over_stale_entries_replaces_them() {
        let env = Env::new(Some("stale_install.json"));
        let original = statusline_original::to_json(&serde_json::json!({ "type": "command", "command": "sh ~/.claude/old.sh" }));
        fs::create_dir_all(&env.paths.data_dir).unwrap();
        fs::write(statusline_original::path(&env.paths.data_dir), &original).unwrap();
        assert_eq!(env.status(), Integration::Outdated);

        install(&env.paths,&no_claude).unwrap();
        assert_eq!(env.status(), Integration::Installed);
        let text = String::from_utf8(env.settings()).unwrap();
        assert!(!text.contains(":47000/") && !text.contains("stale-token"), "{text}");
        assert!(!text.contains("SessionStart/"), "entries for events no longer installed are dropped");
        assert_eq!(fs::read(statusline_original::path(&env.paths.data_dir)).unwrap(), original.as_bytes());

        uninstall(&env.paths, &no_claude).unwrap();
        let after = env.json();
        assert_eq!(after["statusLine"]["command"], "sh ~/.claude/old.sh");
        assert_eq!(after["hooks"]["Stop"][0]["hooks"][0]["command"], "echo done");
        assert!(after["hooks"].get("PreToolUse").is_none());
    }

    #[test]
    fn uninstall_keeps_a_statusline_the_user_changed_since() {
        let env = Env::new(Some("statusline_only.json"));
        install(&env.paths,&no_claude).unwrap();
        let Value::Object(mut root) = env.json() else { panic!() };
        root.insert("statusLine".into(), serde_json::json!({ "type": "command", "command": "mine.sh" }));
        fs::write(&env.paths.settings, to_pretty(root).unwrap()).unwrap();

        uninstall(&env.paths, &no_claude).unwrap();
        let after = env.json();
        assert_eq!(after["statusLine"]["command"], "mine.sh");
        assert!(after.get("hooks").is_none());
        assert!(env.record().is_none());
    }

    #[test]
    fn invalid_settings_are_refused_untouched() {
        let env = Env::new(Some("invalid.json"));
        let before = env.settings();
        let err = install(&env.paths,&no_claude).unwrap_err();
        assert!(err.contains("not valid JSON"), "{err}");
        assert!(uninstall(&env.paths, &no_claude).is_err());
        assert_eq!(env.settings(), before);
        assert!(env.backups().is_empty());
        assert!(!env.paths.data_dir.exists());
    }

    #[test]
    fn missing_wrapper_aborts_before_any_write() {
        let env = Env::new(Some("statusline_only.json"));
        let before = env.settings();
        fs::remove_file(&env.paths.wrapper_src).unwrap();
        assert!(install(&env.paths,&no_claude).unwrap_err().contains("wrapper not found"));
        assert_eq!(env.settings(), before);
        assert!(env.backups().is_empty());
        assert!(!env.paths.data_dir.exists());
    }

    #[test]
    fn status_outdated_cases() {
        let env = Env::new(Some("user_hooks.json"));
        install(&env.paths,&no_claude).unwrap();
        assert_eq!(env.status(), Integration::Installed);

        fs::write(&env.paths.wrapper_src, b"wrapper v2").unwrap();
        assert_eq!(env.status(), Integration::Outdated, "a rebuilt wrapper needs copying again");
        install(&env.paths,&no_claude).unwrap();
        assert_eq!(env.status(), Integration::Installed);

        let moved = Paths { data_dir: env.root.join("elsewhere"), ..env.paths.clone() };
        assert_eq!(integration_status(&moved), Integration::Outdated);
    }

    #[test]
    fn upgrade_over_http_hooks_leaves_only_command_hooks_and_uninstall_restores() {
        let env = Env::new(Some("user_hooks.json"));
        let original = env.settings();
        let Value::Object(mut root) = env.json() else { panic!() };
        let events = root.entry("hooks").or_insert_with(|| Value::Object(Map::new())).as_object_mut().unwrap();
        for event in hooks::EVENTS {
            let old = serde_json::json!({ "hooks": [{
                "type": "http",
                "url": format!("http://127.0.0.1:47821/hook/{event}"),
                "timeout": hooks::timeout_secs(event),
                "headers": { "X-PeepThis-Token": "old-token" },
            }]});
            events.entry(event).or_insert_with(|| Value::Array(Vec::new())).as_array_mut().unwrap().push(old);
        }
        fs::write(&env.paths.settings, to_pretty(root).unwrap()).unwrap();
        assert_eq!(env.status(), Integration::Outdated);

        install(&env.paths, &no_claude).unwrap();
        assert_eq!(env.status(), Integration::Installed);
        let text = String::from_utf8(env.settings()).unwrap();
        assert!(!text.contains("\"http\"") && !text.contains("old-token") && !text.contains("X-PeepThis-Token"), "{text}");
        let ours = hooks::EVENTS.iter().filter(|e| text.contains(&format!(" hook {e}\""))).count();
        assert_eq!(ours, hooks::EVENTS.len());

        uninstall(&env.paths, &no_claude).unwrap();
        assert_eq!(env.settings(), original);
    }

    #[test]
    fn status_missing_without_settings_or_with_only_user_entries() {
        assert_eq!(Env::new(None).status(), Integration::Missing);
        assert_eq!(Env::new(Some("invalid.json")).status(), Integration::Missing);
        assert_eq!(Env::new(Some("hooks_and_padded_statusline.json")).status(), Integration::Missing);
    }

    #[test]
    fn backups_never_overwrite_each_other() {
        let env = Env::new(Some("empty.json"));
        let t = UNIX_EPOCH + Duration::from_secs(1_700_000_000);
        let a = backup(&env.paths.settings, b"first", t).unwrap();
        let b = backup(&env.paths.settings, b"second", t).unwrap();
        assert!(a.to_string_lossy().ends_with("settings.json.peepthis-backup-20231114-221320"));
        assert_ne!(a, b);
        assert_eq!(fs::read(a).unwrap(), b"first");
        assert_eq!(fs::read(b).unwrap(), b"second");
    }

    #[test]
    fn utc_stamps() {
        assert_eq!(utc_stamp(UNIX_EPOCH), "19700101-000000");
        assert_eq!(utc_stamp(UNIX_EPOCH + Duration::from_secs(951_782_400)), "20000229-000000");
        assert_eq!(utc_stamp(UNIX_EPOCH + Duration::from_secs(1_735_689_599)), "20241231-235959");
    }

    #[test]
    fn statusline_command_uses_forward_slashes_and_quotes_spaces() {
        assert_eq!(status_line_command(Path::new(r"C:\Users\a\AppData\Roaming\PeepThis\bin\x.exe")), "C:/Users/a/AppData/Roaming/PeepThis/bin/x.exe");
        assert_eq!(status_line_command(Path::new(r"C:\Users\a b\x.exe")), "\"C:/Users/a b/x.exe\"");
    }

    #[test]
    fn plugin_round_trip_uses_the_claude_cli_and_restores_settings() {
        let env = Env::new(Some("user_hooks.json"));
        let original = env.settings();
        let calls = std::cell::RefCell::new(Vec::new());
        let fake = |args: &[&str]| {
            calls.borrow_mut().push(args.join(" "));
            Ok(())
        };
        let cache = env.root.join("claude/plugins/cache");
        fs::create_dir_all(cache.join("peep-this/peep")).unwrap();
        fs::create_dir_all(cache.join("owners-own/tool")).unwrap();

        assert_eq!(install(&env.paths,&fake).unwrap(), PluginStep::Done);
        let add = format!("plugin marketplace add {}", env.paths.plugin_dir.display());
        assert_eq!(*calls.borrow(), [add.as_str(), "plugin install peep@peep-this"]);
        assert_eq!(env.status(), Integration::Installed);

        calls.borrow_mut().clear();
        assert_eq!(uninstall(&env.paths, &fake).unwrap(), PluginStep::Done);
        assert_eq!(*calls.borrow(), ["plugin uninstall peep@peep-this", "plugin marketplace remove peep-this"]);
        assert_eq!(env.settings(), original);
        assert!(!cache.join("peep-this").exists(), "orphaned cache removed");
        assert!(cache.join("owners-own/tool").exists(), "other marketplaces' caches untouched");
    }

    #[test]
    fn plugin_step_is_skipped_without_claude_or_plugin_dir() {
        let env = Env::new(Some("empty.json"));
        let cache = env.root.join("claude/plugins/cache/peep-this");
        fs::create_dir_all(&cache).unwrap();
        let PluginStep::Skipped(why) = install(&env.paths,&no_claude).unwrap() else { panic!() };
        assert!(why.contains("not on PATH"), "{why}");
        assert_eq!(env.status(), Integration::Installed, "hooks still install");
        assert!(matches!(uninstall(&env.paths, &no_claude).unwrap(), PluginStep::Skipped(_)));
        assert!(cache.exists(), "cache kept when the CLI did not remove the marketplace");

        fs::remove_dir_all(&env.paths.plugin_dir).unwrap();
        let fail = |_: &[&str]| -> io::Result<()> { panic!("claude must not be called") };
        let PluginStep::Skipped(why) = install(&env.paths,&fail).unwrap() else { panic!() };
        assert!(why.contains("plugin not found"), "{why}");
    }

    #[test]
    fn only_relay_commands_and_loopback_hook_urls_count_as_ours() {
        assert!(is_our_hook(&serde_json::json!({ "type": "http", "url": "http://127.0.0.1:47821/hook/Stop" })));
        assert!(is_our_hook(&serde_json::json!({ "type": "command", "command": "\"C:/a b/peepthis-statusline.exe\" hook Stop" })));
        assert!(!is_our_hook(&serde_json::json!({ "type": "http", "url": "https://example.com/hook/Stop" })));
        assert!(!is_our_hook(&serde_json::json!({ "type": "command", "command": "curl http://127.0.0.1:1/hook/Stop" })));
        assert!(!is_our_hook(&serde_json::json!({ "type": "command", "command": "C:/x/peepthis-statusline.exe" })));
    }
}
