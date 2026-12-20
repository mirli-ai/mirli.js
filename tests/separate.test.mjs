import { test } from "node:test";
import assert from "node:assert/strict";
import { selectStems, separate } from "../dist/audio/separate.js";
import { models, HTDEMUCS } from "../dist/audio/index.js";

test("selects stereo stems and merges the remainder", () => {
  const parts = Object.fromEntries(["vocals","drums","bass","other"].map((key,i) =>
    [key, {left: [i+1,0], right: [0,-i-1]}]));
  const stems = selectStems(parts, {keep:["vocals"],rest:"merge"});
  assert.deepEqual([...stems.vocals], [1,0,0,-1]);
  assert.deepEqual([...stems.rest], [9,0,0,-9]);
  assert.equal(Object.keys(selectStems(parts, {keep:[],rest:"discard"})).length,4);
  assert.equal(HTDEMUCS.license.commercial,"no");
  assert.equal(models.filter(m => m.model.family === "ace_step").length,2);
});
test("invalid PCM fails before downloading", async () => {
  await assert.rejects(separate({left:[],right:[]}, {keep:[],rest:"discard"}), /channels/);
});
