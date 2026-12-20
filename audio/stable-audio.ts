import { InferenceSession, Tensor, env } from "onnxruntime-web/webgpu";
import { Tokenizer } from "@huggingface/tokenizers";
import type { AudioEngine, Progress } from "./index.js";

import { base, files, SFX_CACHE } from "./browser-files.js";

async function read(file: keyof typeof files, cache: Cache | undefined, signal: AbortSignal, report: Progress) {
  signal.throwIfAborted();
  const url = base + file;
  const hit = await cache?.match(url);
  const response = hit ?? await fetch(url, { signal });
  if (!response.ok || !response.body) throw new Error(file + " download failed (" + response.status + ")");
  const data = new Uint8Array(files[file]);
  const reader = response.body.getReader();
  let offset = 0;
  while (true) {
    signal.throwIfAborted();
    const { done, value } = await reader.read();
    if (done) break;
    data.set(value, offset);
    offset += value.length;
    report(file, offset);
  }
  if (offset !== data.length) throw new Error("Incomplete " + file);
  if (!hit && cache) {
    await cache.put(url, new Response(data, { headers: { "Content-Length": String(offset) } }))
      .catch(() => console.warn("Could not cache " + file));
  }
  return data;
}

// Distilled ping-pong sampler from the export's export_onnx.py reference.
export function timestep(step: number) {
  if (step === 0) return 1;
  if (step === 8) return 0;
  return 1 / (1 + Math.exp(2 - 8.2 * (1 - step / 8)));
}

function gaussian(seed: number) {
  const uniform = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) + 0.5) / 2 ** 32;
  return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
}

export function stereo(audio: Float32Array, frames: number) {
  const stride = audio.length / 2;
  if (stride < frames) throw new Error("Short Stable Audio output");
  const result = new Float32Array(frames * 2);
  let peak = 1;
  for (let i = 0; i < frames; i++) {
    result[i * 2] = audio[i];
    result[i * 2 + 1] = audio[stride + i];
    peak = Math.max(peak, Math.abs(audio[i]), Math.abs(audio[stride + i]));
  }
  if (!Number.isFinite(peak)) throw new Error("Invalid Stable Audio output");
  if (peak > 1) for (let i = 0; i < result.length; i++) result[i] /= peak;
  return result;
}

export async function loadSfx(signal: AbortSignal, report: Progress): Promise<AudioEngine> {
  env.wasm.numThreads = 1;
  const cache = await globalThis.caches?.open(SFX_CACHE).catch(() => undefined);
  const sessions: InferenceSession[] = [];
  const dispose = async () => { await Promise.all(sessions.map(s => s.release())); };
  async function graph(file: Exclude<keyof typeof files, "tokenizer.json">) {
    const bytes = await read(file, cache, signal, report);
    const session = await InferenceSession.create(bytes, {
      executionProviders: file === "cond.onnx" ? ["wasm"] : ["webgpu", "wasm"],
    });
    sessions.push(session);
    return session;
  }
  try {
    const json = await read("tokenizer.json", cache, signal, report);
    const tokenizer = new Tokenizer(JSON.parse(new TextDecoder().decode(json)), { eos_token: "</s>", pad_token: "<pad>" });
    const cond = await graph("cond.onnx");
    const dit = await graph("dit.onnx");
    const dec = await graph("dec.onnx");
    return {
      dispose,
      async render(req, seed, progress, abort) {
        const seconds = Math.min(11.89, Math.max(0.1, req.durationS));
        const ids = tokenizer.encode(req.prompt, { add_special_tokens: false }).ids.slice(0, 63);
        ids.push(1); // T5 EOS, padding is zero
        const tokens = new BigInt64Array(64);
        tokens.set(ids.map(BigInt));
        const mask = new BigInt64Array(64).fill(1n, 0, ids.length);
        const scalar = (x: number) => new Tensor("float32", [x], [1]);
        const { cross, global } = await cond.run({
          input_ids: new Tensor("int64", tokens, [1, 64]),
          attention_mask: new Tensor("int64", mask, [1, 64]),
          seconds_total: scalar(seconds),
        });
        const noise = gaussian(seed);
        const x = Float32Array.from({ length: 64 * 256 }, noise);
        for (let i = 0; i < 8; i++) {
          abort?.throwIfAborted();
          const t = timestep(i), next = timestep(i + 1);
          const { v } = await dit.run({ x: new Tensor("float32", x, [1, 64, 256]), t: scalar(t), cross, global });
          const velocity = v.data as Float32Array;
          for (let j = 0; j < x.length; j++) x[j] = (1 - next) * (x[j] - t * velocity[j]) + next * noise();
          progress?.((i + 1) / 9);
        }
        abort?.throwIfAborted();
        const frames = Math.round(seconds * 44100);
        const length = Math.ceil(frames / 2048);
        const z = new Float32Array(64 * length);
        for (let c = 0; c < 64; c++) z.set(x.subarray(c * 256, c * 256 + length), c * length);
        const { audio } = await dec.run({ z: new Tensor("float32", z, [1, 64, length]) });
        return { samples: stereo(audio.data as Float32Array, frames), sampleRate: 44100, channels: 2, seed, steps: 8 };
      },
    };
  } catch (error) {
    await dispose();
    throw error;
  }
}
