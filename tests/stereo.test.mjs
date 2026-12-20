import test from "node:test";
import assert from "node:assert/strict";
import { splitStereo } from "../dist/audio/index.js";

test("separates centered and panned tones, preserving the entire waveform", () => {
  const mid = Float32Array.from({ length: 44107 }, (_, i) => 0.4 * Math.sin(i * 0.06));
  const left = mid.map((x, i) => x + 0.25 * Math.sin(i * 0.28));
  const { center, sides } = splitStereo(left, mid);
  let error = 0;
  for (let i = 0; i < mid.length; i++) {
    error += (center[2*i] - mid[i]) ** 2;
    assert.ok(Math.abs(center[2*i] + sides[2*i] - left[i]) < 1e-6);
    assert.ok(Math.abs(center[2*i+1] + sides[2*i+1] - mid[i]) < 1e-6);
  }
  assert.ok(Math.sqrt(error / mid.length) < 0.01);
  assert.throws(() => splitStereo(mid, mid), /stereo/);
});
