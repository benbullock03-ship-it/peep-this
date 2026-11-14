// AV-34 throwaway spike page; see src-tauri/src/spike.rs.
import "./vendor/peep.js";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const lines: string[] = [];
function log(msg: string) {
  lines.push(msg);
  $("log").textContent = lines.slice(-5).join("\n");
}
listen<string>("spike-log", (e) => log(e.payload));

const showScale = () => ($("scale").textContent = `scale ${devicePixelRatio}`);
showScale();
matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener("change", showScale);
window.addEventListener("resize", showScale);

const apply = () =>
  invoke("spike_set", { magnet: $<HTMLInputElement>("magnet").checked, click: Number($<HTMLSelectElement>("click").value) });
$("magnet").addEventListener("change", apply);
$("click").addEventListener("change", apply);
apply();

const grip = $("grip");
let frame = 0;
grip.addEventListener("pointerdown", (e) => {
  grip.setPointerCapture(e.pointerId);
  invoke("spike_drag_begin");
});
grip.addEventListener("pointermove", (e) => {
  if (!grip.hasPointerCapture(e.pointerId) || frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    invoke("spike_drag_tick");
  });
});
grip.addEventListener("pointerup", () => invoke("spike_drag_end"));
grip.addEventListener("lostpointercapture", () => {
  log("manual: lost capture");
  invoke("spike_drag_end");
});

let cardH = 200;
document.querySelectorAll<HTMLButtonElement>("button[data-h]").forEach((b) =>
  b.addEventListener("click", () => {
    const target = Number(b.dataset.h);
    const steps = Number(b.dataset.steps);
    const from = cardH;
    const anchorBottom = $<HTMLInputElement>("bottom").checked;
    const oneCall = $<HTMLInputElement>("one").checked;
    for (let i = 1; i <= steps; i++) {
      setTimeout(() => {
        cardH = Math.round(from + ((target - from) * i) / steps);
        invoke("spike_resize", { cardH, anchorBottom, oneCall });
      }, ((i - 1) * 160) / Math.max(steps - 1, 1));
    }
  }),
);
