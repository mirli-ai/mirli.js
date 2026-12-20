import { test } from "node:test";
import assert from "node:assert/strict";
import { synthesize } from "../dist/audio/synth-fx.js";
import { models } from "../dist/audio/index.js";

test("commercial CPU effects use seeded, bounded patches", () => {
  const s = models.find(m => m.id === "mirli-synth-fx");
  assert.equal(s.model.license.commercial, "yes");
  assert.equal(s.requiresWebGPU, false);
  for (const name of ["click","laser","chime","alert","boom","wind","rise","impact","whoosh"]) {
    const take = synthesize(name, 1, 12);
    assert.equal(take.length, 44100);
    assert(take.every(x => Math.abs(x) <= 1));
    assert(take.some(x => Math.abs(x) > 0.1));
    assert.deepEqual(take, synthesize(name, 1, 12));
    assert.notDeepEqual(take, synthesize(name, 1, 14));
  }
});
