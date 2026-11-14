//! AV-34 spike: transparent window, live magnet drag, click-through and anchored stepped resize.
//! Throwaway; launched only with PEEP_SPIKE=1. All rects are physical pixels.

use std::sync::atomic::{AtomicBool, AtomicU8, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

const LABEL: &str = "spike";
/// Transparent margin around the card, logical px. The shadow lives inside it.
pub const PAD: f64 = 24.0;
const SHADOW: f64 = 6.0;
const MARGIN: f64 = 12.0;
const MAGNET: f64 = 16.0;
const CARD_W: f64 = 300.0;
const CARD_H: f64 = 200.0;

static APP: OnceLock<AppHandle> = OnceLock::new();
/// 0 none, 1 window region, 2 hit-test polling.
static CLICK_MODE: AtomicU8 = AtomicU8::new(0);
static POLLING: AtomicBool = AtomicBool::new(false);
static MAGNET_ON: AtomicBool = AtomicBool::new(true);
static LAST_SNAP: Mutex<String> = Mutex::new(String::new());
static MANUAL: Mutex<Option<(i32, i32, R)>> = Mutex::new(None);

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct R {
    pub l: i32,
    pub t: i32,
    pub r: i32,
    pub b: i32,
}

/// Moves window rect `win` so the card inside it (inset by `pad`) sits `margin` from any work-area
/// edge it is within `magnet` of. Returns the moved rect and which edges caught.
pub fn snap(win: R, work: R, pad: i32, margin: i32, magnet: i32) -> (R, Vec<&'static str>) {
    let card = R { l: win.l + pad, t: win.t + pad, r: win.r - pad, b: win.b - pad };
    let mut edges = Vec::new();
    let pick = |lo_d: i32, hi_d: i32, lo: &'static str, hi: &'static str| -> (i32, Option<&'static str>) {
        match (lo_d.abs() <= magnet, hi_d.abs() <= magnet) {
            (true, true) if lo_d.abs() <= hi_d.abs() => (lo_d, Some(lo)),
            (true, true) | (false, true) => (hi_d, Some(hi)),
            (true, false) => (lo_d, Some(lo)),
            (false, false) => (0, None),
        }
    };
    let (dx, ex) = pick(work.l + margin - card.l, work.r - margin - card.r, "left", "right");
    let (dy, ey) = pick(work.t + margin - card.t, work.b - margin - card.b, "top", "bottom");
    edges.extend(ex);
    edges.extend(ey);
    (R { l: win.l + dx, t: win.t + dy, r: win.r + dx, b: win.b + dy }, edges)
}

#[cfg(windows)]
mod sys {
    use super::*;
    use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
    use windows_sys::Win32::Graphics::Gdi::{
        CombineRgn, CreateRectRgn, GetMonitorInfoW, MonitorFromRect, SetWindowRgn, MONITORINFO,
        MONITOR_DEFAULTTONEAREST, RGN_OR,
    };
    use windows_sys::Win32::UI::HiDpi::GetDpiForWindow;
    use windows_sys::Win32::UI::Shell::{DefSubclassProc, SetWindowSubclass};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetCursorPos, GetWindowRect, SetWindowPos, SWP_NOACTIVATE, SWP_NOZORDER, WM_ENTERSIZEMOVE,
        WM_EXITSIZEMOVE, WM_MOVING,
    };

    pub fn scale(h: isize) -> f64 {
        unsafe { GetDpiForWindow(h as HWND) as f64 / 96.0 }
    }

    pub fn phys(h: isize, logical: f64) -> i32 {
        (logical * scale(h)).round() as i32
    }

    pub fn window_rect(h: isize) -> R {
        let mut rc = RECT { left: 0, top: 0, right: 0, bottom: 0 };
        unsafe { GetWindowRect(h as HWND, &mut rc) };
        R { l: rc.left, t: rc.top, r: rc.right, b: rc.bottom }
    }

    pub fn cursor() -> (i32, i32) {
        let mut p = POINT { x: 0, y: 0 };
        unsafe { GetCursorPos(&mut p) };
        (p.x, p.y)
    }

    pub fn work_for(card: R) -> R {
        let rc = RECT { left: card.l, top: card.t, right: card.r, bottom: card.b };
        unsafe {
            let mon = MonitorFromRect(&rc, MONITOR_DEFAULTTONEAREST);
            let mut mi: MONITORINFO = std::mem::zeroed();
            mi.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
            GetMonitorInfoW(mon, &mut mi);
            R { l: mi.rcWork.left, t: mi.rcWork.top, r: mi.rcWork.right, b: mi.rcWork.bottom }
        }
    }

    pub fn snapped(h: isize, win: R) -> (R, Vec<&'static str>) {
        let pad = phys(h, PAD);
        let card = R { l: win.l + pad, t: win.t + pad, r: win.r - pad, b: win.b - pad };
        snap(win, work_for(card), pad, phys(h, MARGIN), phys(h, MAGNET))
    }

    pub fn set_rect(h: isize, r: R) {
        unsafe { SetWindowPos(h as HWND, std::ptr::null_mut(), r.l, r.t, r.r - r.l, r.b - r.t, SWP_NOZORDER | SWP_NOACTIVATE) };
    }

    /// Clips hit testing (and drawing) to card plus shadow.
    pub fn set_region(h: isize, on: bool) {
        unsafe {
            if !on {
                SetWindowRgn(h as HWND, std::ptr::null_mut(), 1);
                return;
            }
            let w = window_rect(h);
            let (pad, s) = (phys(h, PAD), phys(h, SHADOW));
            let (cw, ch) = (w.r - w.l - pad, w.b - w.t - pad);
            let card = CreateRectRgn(pad, pad, cw, ch);
            let shadow = CreateRectRgn(pad + s, pad + s, cw + s, ch + s);
            CombineRgn(card, card, shadow, RGN_OR);
            // The system owns `card` from here; `shadow` leaks a GDI handle per call, fine for a spike.
            SetWindowRgn(h as HWND, card, 1);
        }
    }

    unsafe extern "system" fn proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM, _id: usize, _data: usize) -> LRESULT {
        match msg {
            WM_ENTERSIZEMOVE => report("native drag start"),
            WM_EXITSIZEMOVE => report("native drag end"),
            WM_MOVING if MAGNET_ON.load(Ordering::SeqCst) => {
                let rc = unsafe { &mut *(lp as *mut RECT) };
                let (r, edges) = snapped(hwnd as isize, R { l: rc.left, t: rc.top, r: rc.right, b: rc.bottom });
                (rc.left, rc.top, rc.right, rc.bottom) = (r.l, r.t, r.r, r.b);
                note_snap(&edges, "native");
                return 1;
            }
            _ => {}
        }
        unsafe { DefSubclassProc(hwnd, msg, wp, lp) }
    }

    pub fn subclass(h: isize) {
        unsafe { SetWindowSubclass(h as HWND, Some(proc), 0xA34, 0) };
    }
}

fn report(msg: &str) {
    println!("peepthis spike: {msg}");
    if let Some(app) = APP.get() {
        let _ = app.emit("spike-log", msg);
    }
}

fn note_snap(edges: &[&str], how: &str) {
    let now = edges.join("+");
    let mut last = LAST_SNAP.lock().unwrap();
    if *last != now {
        report(&format!("{how}: {}", if now.is_empty() { "free".into() } else { format!("caught {now}") }));
        *last = now;
    }
}

fn hwnd(app: &AppHandle) -> Option<isize> {
    app.get_webview_window(LABEL)?.hwnd().ok().map(|h| h.0 as isize)
}

pub fn setup(app: &tauri::App) -> tauri::Result<()> {
    if std::env::var_os("PEEP_SPIKE").is_none() {
        return Ok(());
    }
    let _ = APP.set(app.handle().clone());
    let w = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("spike.html".into()))
        .title("AV-34 spike")
        .inner_size(CARD_W + 2.0 * PAD, CARD_H + 2.0 * PAD)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .build()?;
    #[cfg(windows)]
    if let Ok(h) = w.hwnd() {
        sys::subclass(h.0 as isize);
    }
    let _ = w;
    Ok(())
}

#[tauri::command]
pub fn spike_set(app: AppHandle, magnet: bool, click: u8) {
    MAGNET_ON.store(magnet, Ordering::SeqCst);
    CLICK_MODE.store(click, Ordering::SeqCst);
    let Some(h) = hwnd(&app) else { return };
    #[cfg(windows)]
    sys::set_region(h, click == 1);
    if let Some(w) = app.get_webview_window(LABEL) {
        let _ = w.set_ignore_cursor_events(false);
    }
    if click == 2 && !POLLING.swap(true, Ordering::SeqCst) {
        std::thread::spawn(move || poll_hit(app, h));
    }
}

/// Lets clicks through the transparent margin by toggling WS_EX_TRANSPARENT from the cursor position.
fn poll_hit(app: AppHandle, h: isize) {
    let mut ignoring = false;
    while CLICK_MODE.load(Ordering::SeqCst) == 2 {
        #[cfg(windows)]
        {
            let (x, y) = sys::cursor();
            let w = sys::window_rect(h);
            let (pad, s) = (sys::phys(h, PAD), sys::phys(h, SHADOW));
            let inside = x >= w.l + pad && x < w.r - pad + s && y >= w.t + pad && y < w.b - pad + s;
            if inside == ignoring {
                ignoring = !inside;
                if let Some(win) = app.get_webview_window(LABEL) {
                    let _ = win.set_ignore_cursor_events(ignoring);
                }
            }
        }
        std::thread::sleep(Duration::from_millis(33));
    }
    if let Some(win) = app.get_webview_window(LABEL) {
        let _ = win.set_ignore_cursor_events(false);
    }
    POLLING.store(false, Ordering::SeqCst);
}

#[tauri::command]
pub fn spike_drag_begin(app: AppHandle) {
    #[cfg(windows)]
    if let Some(h) = hwnd(&app) {
        let (x, y) = sys::cursor();
        *MANUAL.lock().unwrap() = Some((x, y, sys::window_rect(h)));
    }
}

#[tauri::command]
pub fn spike_drag_tick(app: AppHandle) {
    #[cfg(windows)]
    if let (Some(h), Some((cx, cy, start))) = (hwnd(&app), *MANUAL.lock().unwrap()) {
        let (x, y) = sys::cursor();
        let (dx, dy) = (x - cx, y - cy);
        let moved = R { l: start.l + dx, t: start.t + dy, r: start.r + dx, b: start.b + dy };
        let (r, edges) = if MAGNET_ON.load(Ordering::SeqCst) { sys::snapped(h, moved) } else { (moved, vec![]) };
        note_snap(&edges, "manual");
        sys::set_rect(h, r);
    }
}

#[tauri::command]
pub fn spike_drag_end() {
    *MANUAL.lock().unwrap() = None;
}

/// Sets the card height (logical), keeping the bottom edge fixed when `anchor_bottom`.
/// `one_call` moves and sizes in one SetWindowPos; otherwise Tauri set_size then set_position.
#[tauri::command]
pub fn spike_resize(app: AppHandle, card_h: f64, anchor_bottom: bool, one_call: bool) {
    #[cfg(windows)]
    if let (Some(h), Some(w)) = (hwnd(&app), app.get_webview_window(LABEL)) {
        let cur = sys::window_rect(h);
        let nh = sys::phys(h, card_h + 2.0 * PAD);
        let top = if anchor_bottom { cur.b - nh } else { cur.t };
        if one_call {
            sys::set_rect(h, R { l: cur.l, t: top, r: cur.r, b: top + nh });
        } else {
            let _ = w.set_size(tauri::PhysicalSize::new((cur.r - cur.l) as u32, nh as u32));
            let _ = w.set_position(tauri::PhysicalPosition::new(cur.l, top));
        }
        if CLICK_MODE.load(Ordering::SeqCst) == 1 {
            sys::set_region(h, true);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const WORK: R = R { l: 0, t: 0, r: 1920, b: 1040 };

    fn win(x: i32, y: i32) -> R {
        R { l: x, t: y, r: x + 348, b: y + 248 }
    }

    #[test]
    fn spike_snap_catches_within_magnet_and_releases_beyond() {
        // Card left = x + 24; target 12. Caught when card left in [-4, 28].
        let (r, e) = snap(win(-10, 500), WORK, 24, 12, 16);
        assert_eq!((r.l, e), (-12, vec!["left"]));
        let (r, e) = snap(win(4, 500), WORK, 24, 12, 16);
        assert_eq!((r.l, e), (-12, vec!["left"]));
        let (r, e) = snap(win(5, 500), WORK, 24, 12, 16);
        assert_eq!((r.l, e), (5, vec![]));
    }

    #[test]
    fn spike_snap_corner_and_far_edges() {
        let (r, e) = snap(win(1920 - 348 + 24 - 12 + 5, 1040 - 248 + 24 - 12 - 3), WORK, 24, 12, 16);
        assert_eq!(e, vec!["right", "bottom"]);
        assert_eq!((r.r - 24, r.b - 24), (1920 - 12, 1040 - 12));
    }
}
