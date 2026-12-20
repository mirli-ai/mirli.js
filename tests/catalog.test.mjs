import { test } from "node:test";
import assert from "node:assert/strict";
import { models, generate, status, floatWav, kokoroVoices } from "../dist/audio/index.js";
import { stereo, timestep } from "../dist/audio/stable-audio.js";

test("catalogue is usable without a browser or model downloads", () => {
  assert.equal(new Set(models.map(m => m.id)).size, models.length);
  assert.equal(kokoroVoices.length, 28);
  for (const m of models) {
    assert.equal(m.id, m.model.id);
    assert.equal(status(m.id).status, "not_installed");
    assert.ok(m.downloadBytes > 0 && m.model.license.url);
  }
});

test("invalid requests do not start a download", async () => {
  await assert.rejects(generate("missing", {prompt:"test"}), /Unknown/);
  await assert.rejects(generate("browser-kokoro-en", {prompt:"test", voice:"missing"}), /voice/);
  await assert.rejects(generate("webgpu-stable-audio-open-small", {prompt:"test", durationS:12}), /duration/);
});

test("stereo samples and the shifted denoising schedule", () => {
  assert.deepEqual([timestep(0), timestep(8)], [1, 0]);
  const samples = stereo(new Float32Array([1, 2, 9, -1, -2, 9]), 2);
  assert.deepEqual([...samples], [0.5, -0.5, 1, -1]);
  assert.equal(floatWav(samples, 44100, 2).byteLength, 60);
});
