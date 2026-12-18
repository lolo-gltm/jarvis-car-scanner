import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../scanner-core.js", import.meta.url), "utf8");
const sandbox = { window: {} };
vm.runInNewContext(source, sandbox, { filename: "scanner-core.js" });
const core = sandbox.window.JCS_SCANNER_CORE;

test("permite captura manual cuando la cámara está lista aunque no haya detección", () => {
  assert.equal(core.canCapture(0, 4, true), true);
  assert.equal(core.canCapture(2, 4, true), true);
});

test("bloquea captura si la cámara no está lista o se alcanzó el límite", () => {
  assert.equal(core.canCapture(0, 4, false), false);
  assert.equal(core.canCapture(4, 4, true), false);
  assert.equal(core.canCapture(-1, 4, true), false);
  assert.equal(core.canCapture(0, 0, true), false);
});

test("reduce imágenes grandes sin deformar su proporción", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(core.imageSize(4000, 3000))), { width: 1600, height: 1200 });
  assert.deepEqual(JSON.parse(JSON.stringify(core.imageSize(3000, 4000))), { width: 1200, height: 1600 });
});

test("no amplía fotografías pequeñas", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(core.imageSize(640, 480))), { width: 640, height: 480 });
});

test("rechaza dimensiones de imagen inválidas", () => {
  assert.throws(() => core.imageSize(0, 480), error => error?.name === "RangeError");
  assert.throws(() => core.imageSize(640, Number.NaN), error => error?.name === "RangeError");
  assert.throws(() => core.imageSize(640, 480, -1), error => error?.name === "RangeError");
});
