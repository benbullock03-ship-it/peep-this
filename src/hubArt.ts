/** Pixel chick, bell and hawk mark, from the owner's pick in design/hub-view/ (AV-161, option c). Palette maths follow src/vendor/peep.js. */

export type ChickPose = "working" | "done" | "worried" | "waving";
const PAL: Record<string, string> = { yellow: "#F7D64A", pink: "#F7A8C8", lavender: "#C2A7EE", blue: "#8DC7F2", green: "#A5DC93" };
const INK = [40, 24, 52];

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const css = (a: number[]) => "#" + a.map((v) => v.toString(16).padStart(2, "0")).join("");

function chickPalette(color: string): Record<string, string> {
  const b = hex(PAL[color] ?? PAL.yellow);
  return {
    B: css(b), L: css(mix(b, [255, 255, 255], 0.5)), S: css(mix(b, [96, 60, 120], 0.3)), k: css(mix(b, INK, 0.62)),
    p: css(mix(b, [255, 90, 130], 0.42)), e: "#4A2C1A", w: "#FFFFFF", o: "#F2A83A", O: "#C97F1E",
    r: "#FF5D5D", a: "#FFB23E", m: "#7DFFA6", c: "#7FE6FF", W: "#FFFDF5", V: "#D9D2C2",
  };
}

/** The 16x16 egg-capped chick; `f` is the animation frame (two ticks). */
export function chickGrid(pose: ChickPose, f: number): string[] {
  const N = 16;
  const g = Array.from({ length: N }, () => Array<string>(N).fill("."));
  const put = (x: number, y: number, c: string) => {
    if (x >= 0 && y >= 0 && x < N && y < N) g[y][x] = c;
  };
  const cx = 7.5, cy = 8.5, rx = 6.2, ry = 5.3;
  const inside = (x: number, y: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  const shake = pose === "worried" ? f % 2 : 0;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      put(x + shake, y, edge ? "k" : y <= cy - 2 && x <= cx ? "L" : y >= cy + 2 ? "S" : "B");
    }
  const P = (list: number[][], c: string) => list.forEach(([x, y]) => put(x + shake, y, c));
  for (let y = 4; y <= 6; y++)
    for (let x = 0; x < N; x++) if (inside(x, y) && (y < 6 || x % 2 === 0)) put(x + shake, y, y === 4 || y === 6 ? "k" : "W");
  for (let x = 0; x < N; x++) if (inside(x, 6) && x % 2 === 1) put(x + shake, 6, "V");
  for (let x = 0; x < N; x++) if (inside(x, 5)) put(x + shake, 5, x % 2 ? "W" : "V");
  P([[7, 9], [8, 9]], "o");
  P([[3, 9], [12, 9]], "p");
  P([[6, 14], [9, 14]], "O");
  P([[5, 15], [6, 15], [9, 15], [10, 15]], "o");
  const wingL = (y: number) => P([[2, y], [2, y + 1], [3, y + 1]], "S");
  const tick = f % 2;
  if (pose === "working") {
    P([[5, 8], [10, 8]], "e");
    wingL(tick ? 9 : 10);
    P([[13, tick ? 10 : 9], [13, tick ? 11 : 10], [12, tick ? 11 : 10]], "S");
    P([[14, 3 + tick], [14, 4 + tick]], "c");
  } else if (pose === "done") {
    P([[4, 8], [5, 7], [6, 8], [9, 8], [10, 7], [11, 8]], "e");
    wingL(9);
    P([[13, 9], [13, 10], [12, 10]], "S");
    P(tick ? [[13, 1], [12, 2], [13, 2], [14, 2], [13, 3]] : [[13, 2], [14, 3], [12, 3], [12, 1], [14, 1]], "m");
  } else if (pose === "worried") {
    P([[3, 6], [4, 5], [5, 5], [12, 6], [11, 5], [10, 5]], "e");
    P([[5, 7], [5, 8], [10, 7], [10, 8]], "e");
    wingL(10);
    P([[13, 10], [13, 11], [12, 11]], "S");
    P([[13, 3], [13, 4]], "r");
    P(tick ? [[1, 0], [3, 0], [2, 1], [1, 2], [3, 2]] : [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]], "r");
  } else {
    P([[5, 7], [5, 8], [10, 7], [10, 8]], "e");
    wingL(10);
    if (tick) {
      P([[14, 6], [15, 6], [14, 7], [15, 7], [14, 8]], "S");
      P([[14, 5], [15, 5], [16, 6]], "k");
    } else {
      P([[14, 4], [15, 4], [14, 5], [15, 5], [14, 6]], "S");
      P([[14, 3], [15, 3]], "k");
    }
    P([[2, 0], [2, 1], [2, 2], [2, 4]], "a");
  }
  if (pose === "done" && tick) {
    g.shift();
    g.splice(15, 0, Array<string>(N).fill("."));
    g.length = N;
  }
  return g.map((r) => r.join(""));
}

export const BELL = ["....kkkk....", "...kyYYYk...", "..kyYYYYYk..", "..kyYYYYYk..", "..kyYYYYYk..", ".kyYYYYYYSk.", ".kyYYYYYYSk.", "kyYYYYYYYYSk", "kSSSSSSSSSSk", ".kkkkkkkkkk.", "....kccc....", ".....kk....."];
const BELL_PAL = { k: "#7A5A10", y: "#FFF0A0", Y: "#F7D64A", S: "#D9A520", c: "#D9A520" };
export const HAWK = ["..kkkkkkkk..", ".kbbbbbbbbk.", "kbbBbbbbBbbk", "kbwwkbbkwwbk", "kbwekbbkewbk", "kbbbbbbbbbbk", ".kbbbhhbbbk.", "..kbbhhbbk..", "...kbhhbk...", "....khhk....", ".....kk....."];
const HAWK_LIT = { k: "#3A2A1A", b: "#9A6A38", B: "#6E4624", w: "#FFE066", e: "#3A2A1A", h: "#FFB23E" };
const HAWK_OFF = { k: "#6B6578", b: "#A49FB0", B: "#8E889A", w: "#C9C4D2", e: "#6B6578", h: "#B3AEBD" };

export function paint(cv: HTMLCanvasElement, rows: readonly string[], pal: Record<string, string>, scale: number) {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  cv.width = w;
  cv.height = h;
  cv.style.width = `${w * scale}px`;
  cv.style.height = `${h * scale}px`;
  const x = cv.getContext("2d");
  if (!x) return;
  x.clearRect(0, 0, w, h);
  rows.forEach((r, y) =>
    [...r].forEach((c, i) => {
      if (pal[c]) {
        x.fillStyle = pal[c];
        x.fillRect(i, y, 1, 1);
      }
    }),
  );
}

export const paintChick = (cv: HTMLCanvasElement, pose: ChickPose, color: string, f: number) => paint(cv, chickGrid(pose, f), chickPalette(color), 2);
export const paintBell = (cv: HTMLCanvasElement) => paint(cv, BELL, BELL_PAL, 1);
export const paintHawk = (cv: HTMLCanvasElement, lit: boolean) => paint(cv, HAWK, lit ? HAWK_LIT : HAWK_OFF, 2);
