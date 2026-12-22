import { createHash } from "node:crypto";
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("..", import.meta.url));
const COPIES = ["design/peep.js", "src/vendor/peep.js", "plugin/skills/goose/assets/peep.js"];
const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");

/** Copies whose sha256 differs from the first (the owner's design/peep.js). */
const differing = (base, files) => files.slice(1).filter((f) => sha(join(base, f)) !== sha(join(base, files[0])));

describe("peep.js copies", () => {
  it("are byte-identical to design/peep.js", () => {
    expect(differing(root, COPIES), "these copies differ from design/peep.js; a new version from the owner replaces all three").toEqual([]);
  });

  it("names the copy that differs", () => {
    const tmp = mkdtempSync(join(tmpdir(), "peep-copies-"));
    const flat = COPIES.map((f) => f.replace(/\//g, "_"));
    COPIES.forEach((f, i) => copyFileSync(join(root, f), join(tmp, flat[i])));
    writeFileSync(join(tmp, flat[1]), readFileSync(join(tmp, flat[1]), "utf8") + " ");
    expect(differing(tmp, flat)).toEqual([flat[1]]);
  });
});
