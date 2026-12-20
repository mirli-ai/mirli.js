/** Browser model catalogue, download lifecycle and shared render queue. */
import { cachedFileBytes, files, SFX_CACHE, totalBytes, voiceFiles } from "./browser-files.js";


import type { AceStepPipeline, LoadProgressEvent } from "mirli.js";



/* ------------------------------------------------------------- the catalogue */

export interface AudioModel {
  id: string;
  repo: string;
  downloadBytes: number;
  runtime: "synth" | "diffusers" | "onnx" | "phonon" | "kokoro";
  requiresWebGPU: boolean;
  verification: "experimental" | "browser-tested";
  model: {
    id: string;
    name: string;
    family: string;
    vendor: string;
    description: string;
    category: "music" | "sfx" | "voice";
    task: "gen" | "tts";
    voice_ids: string[];
    license: { name: string; commercial: "yes" | "conditional" | "no"; url: string; note?: string };
    max_duration_s: number;
    sample_rate: number;
    channels: number;
    supports: Record<"seed" | "steps" | "lyrics" | "text" | "negative_prompt" | "cfg" | "voice_reference" | "extend" | "cover" | "repaint", boolean>;
    defaults: { duration_s: number; steps?: number; cfg?: number | null };
    vram_estimate_mb: number;
  };
}

/** ACE-Step 1.5 XL Turbo, from the package's model table (AGENTS.md): text to
 *  music, 48 kHz stereo, 8 steps, MIT. Text to music only in this release:
 *  no extend, cover or repaint. */
export const ACE_STEP_WEBGPU: AudioModel = {
  runtime: "diffusers", requiresWebGPU: true, verification: "experimental",
  id: "webgpu-ace-step-1.5-xl-turbo",
  repo: "ACE-Music/acestep-v15-xl-turbo-diffusers",
  downloadBytes: 10.8e9,
  model: {
    id: "webgpu-ace-step-1.5-xl-turbo",
    name: "ACE-Step 1.5 XL Turbo (WebGPU)",
    vendor: "ACE Studio / StepFun",
    description:
      "Songs and instrumentals from a prompt, with optional lyrics. Runs in this window on WebGPU with Hugging Face's Diffusers.js; the weights are kept in the browser's storage, not with your other models.",
    license: {
      name: "MIT License",
      commercial: "yes",
      url: "https://github.com/ace-step/ACE-Step-1.5/blob/main/LICENSE",
    },
    family: "ace_step",
    task: "gen",
    voice_ids: [],
    category: "music",
    max_duration_s: 240,
    sample_rate: 48_000,
    channels: 2,
    supports: {
      negative_prompt: false,
      seed: true,
      steps: true,
      cfg: false,
      lyrics: true,
      text: false,
      voice_reference: false,
      extend: false,
      cover: false,
      repaint: false,
    },
    defaults: { duration_s: 60, steps: 8, cfg: null },
    // Every component resident on the GPU, the package's default placement.
    vram_estimate_mb: 10_800,
  },
};

export const ACE_STEP_TURBO: AudioModel = {
  ...ACE_STEP_WEBGPU,
  id: "webgpu-ace-step-1.5-turbo",
  repo: "Runware/acestep-v15-turbo-diffusers",
  downloadBytes: 5_910_000_000,
  model: {
    ...ACE_STEP_WEBGPU.model,
    id: "webgpu-ace-step-1.5-turbo",
    name: "ACE-Step 1.5 Turbo (WebGPU)",
    description: "Experimental smaller Turbo checkpoint. Runware conversion of ACE-Step 1.5.",
    vram_estimate_mb: 5900,
    license: { ...ACE_STEP_WEBGPU.model.license, note: "Upstream ACE-Step is MIT. The Runware conversion has no separate license declaration." },
  },
};

export { splitStereo } from "./stereo.js";
export { HTDEMUCS, separate } from "./separate.js";

const sfxRepo = "atauser001/stable-audio-open-small-onnx";
const voiceRepo = "gradium/phonon-31m-en";
const common = ACE_STEP_WEBGPU.model;
const fixed = { ...common.supports, lyrics: false, steps: false };
const SFX: AudioModel = {
  runtime: "onnx", requiresWebGPU: true, verification: "experimental",
  id: "webgpu-stable-audio-open-small", repo: sfxRepo, downloadBytes: totalBytes(files),
  model: {
    ...common, id: "webgpu-stable-audio-open-small",
    name: "Stable Audio Open Small", vendor: "Stability AI", family: "stable_audio",
    description: "Short stereo effects from a text prompt. Powered by Stability AI.",
    category: "sfx", max_duration_s: 11.89, sample_rate: 44100,
    supports: fixed, defaults: { duration_s: 5, steps: 8 }, vram_estimate_mb: 2118,
    license: {
      name: "Stability AI Community License", commercial: "conditional",
      url: "https://huggingface.co/atauser001/stable-audio-open-small-onnx/blob/main/LICENSE",
      note: "Commercial use requires registration. See the license for the $1M annual revenue threshold and enterprise terms.",
    },
  },
};
const VOICE: AudioModel = {
  runtime: "phonon", requiresWebGPU: false, verification: "experimental",
  id: "browser-phonon-en", repo: voiceRepo, downloadBytes: totalBytes(voiceFiles),
  model: {
    ...common, id: "browser-phonon-en",
    name: "Phonon 31M English", vendor: "Gradium", family: "phonon",
    description: "Read English text aloud in the default voice.",
    category: "voice", task: "tts", channels: 1, sample_rate: 24000, max_duration_s: 60,
    supports: { ...fixed, text: true }, defaults: { duration_s: 5 }, vram_estimate_mb: 65,
    license: { name: "Apache 2.0", commercial: "yes", url: "https://huggingface.co/gradium/phonon-31m-en" },
  },
};

const kokoroRepo = "onnx-community/Kokoro-82M-v1.0-ONNX";
const kokoroPrefix = "https://huggingface.co/" + kokoroRepo + "/resolve/main/";
export const kokoroVoices = ["af_heart", "af_alloy", "af_aoede", "af_bella", "af_jessica", "af_kore", "af_nicole", "af_nova", "af_river", "af_sarah", "af_sky", "am_adam", "am_echo", "am_eric", "am_fenrir", "am_liam", "am_michael", "am_onyx", "am_puck", "am_santa", "bf_emma", "bf_isabella", "bm_george", "bm_lewis", "bf_alice", "bf_lily", "bm_daniel", "bm_fable"] as const;
export const KOKORO: AudioModel = {
  runtime: "kokoro", requiresWebGPU: false, verification: "browser-tested",
  id: "browser-kokoro-en", repo: kokoroRepo, downloadBytes: 92361116,
  model: {
    ...VOICE.model, id: "browser-kokoro-en",
    name: "Kokoro 82M", vendor: "hexgrad", family: "kokoro",
    description: "English speech in American and British voices on this device.",
    voice_ids: [...kokoroVoices], vram_estimate_mb: 93,
    supports: { ...VOICE.model.supports, seed: false },
    license: { name: "Apache 2.0", commercial: "yes", url: "https://huggingface.co/" + kokoroRepo },
  },
};

const SYNTH: AudioModel = {
  runtime: "synth", requiresWebGPU: false, verification: "experimental",
  id: "mirli-synth-fx", repo: "Xenova/all-MiniLM-L6-v2", downloadBytes: 23_690_000,
  model: {
    ...common, id: "mirli-synth-fx", name: "Mirli Synth FX", vendor: "Mirli", family: "synth_fx",
    description: "MiniLM matches English prompts to synthesized game and UI effects. Try a laser, low impact, chime, wind or whoosh.",
    category: "sfx", max_duration_s: 12, sample_rate: 44100, channels: 1,
    supports: fixed, defaults: { duration_s: 2 }, vram_estimate_mb: 0,
    license: { name: "Apache 2.0", commercial: "yes", url: "https://huggingface.co/Xenova/all-MiniLM-L6-v2",
      note: "Apache 2.0 covers the MiniLM text encoder. Audio is synthesized locally without samples." },
  },
};
const synthPrefix = "https://huggingface.co/" + SYNTH.repo + "/resolve/main/";
export const WEBGPU_SPECS: readonly AudioModel[] = [ACE_STEP_TURBO, ACE_STEP_WEBGPU, SFX, VOICE, KOKORO, SYNTH];

export function isWebGpuModel(id: string | null | undefined): boolean {
  return Boolean(id && WEBGPU_SPECS.some((s) => s.id === id));
}

function spec(id: string): AudioModel {
  const s = WEBGPU_SPECS.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown WebGPU model ${id}`);
  return s;
}

/* ------------------------------------------------------------------- state */

export type WebGpuStatus = "not_installed" | "incomplete" | "downloading" | "installed" | "loaded" | "error";

export interface WebGpuModelState {
  status: WebGpuStatus;
  /** 0-1 while downloading or loading. */
  progress: number;
  /** Bytes read so far, while downloading. */
  loadedBytes: number;
  /** Bytes of this model already in the browser's cache, last measured. */
  cachedBytes: number;
  error: string | null;
}

/** Under this share of the stated size still cached, the model is incomplete. */
const COMPLETE = 0.95;

const states = new Map<string, WebGpuModelState>(
  WEBGPU_SPECS.map(s => [s.id, { status: "not_installed", progress: 0, loadedBytes: 0, cachedBytes: 0, error: null }]),
);

function setState(id: string, patch: Partial<WebGpuModelState>) {
  states.set(id, { ...webGpuState(id), ...patch });
}

export function webGpuState(id: string): WebGpuModelState {
  const state = states.get(id);
  if (!state) throw new Error("Unknown model " + id);
  return state;
}

/**
 * How many bytes of a model the browser already holds, read from Diffusers.js's
 * own cache rather than remembered: its `safetensors-cache-v1` database keeps
 * each file's byte ranges in `chunks`, keyed "url,start,end". Ranges survive an
 * interrupted download, and the browser may evict them, so only measuring says
 * what is really there. The database is never opened before the package has
 * made it: opening it first would create it at the wrong version.
 */
async function measureCache(id: string, remove = false): Promise<number> {
  if (id === SYNTH.id) {
    const cache = await caches.open("transformers-cache");
    return await cache.match(synthPrefix + "onnx/model_quantized.onnx") ? SYNTH.downloadBytes : 0;
  }
  if (id === KOKORO.id) {
    const cache = await caches.open("transformers-cache");
    return (await cache.match(kokoroPrefix + "onnx/model_quantized.onnx")) ? KOKORO.downloadBytes : 0;
  }
  if (spec(id).runtime !== "diffusers") return cachedFileBytes(id === VOICE.id);
  if (typeof indexedDB === "undefined") return 0;
  const name = "safetensors-cache-v1";
  if (!(await indexedDB.databases()).some((d) => d.name === name)) return 0;
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(name);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    if (!db.objectStoreNames.contains("chunks")) return 0;
    const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
      const req = db.transaction("chunks", "readonly").objectStore("chunks").getAllKeys();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const prefix = `https://huggingface.co/${spec(id).repo}/`;
    if (remove) {
      const stores = ["chunks", "meta"].filter(name => db.objectStoreNames.contains(name));
      const tx = db.transaction(stores, "readwrite");
      const range = IDBKeyRange.bound(prefix, prefix + "\uffff");
      tx.objectStore("chunks").delete(IDBKeyRange.bound([prefix], [prefix + "\uffff"]));
      if (stores.includes("meta")) tx.objectStore("meta").delete(range);
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
      });
      return 0;
    }
    let total = 0;
    for (const key of keys) {
      const [url, start, end] = Array.isArray(key) ? key : String(key).split(",");
      if (String(url).startsWith(prefix)) total += Math.max(0, Number(end) - Number(start));
    }
    return total;
  } finally {
    db.close();
  }
}

/** Measure the cache and set each model's status from it, unless it is loaded or loading. */
export async function refreshWebGpuCache(): Promise<void> {
  await Promise.all(
    WEBGPU_SPECS.map(async (s) => {
      const cachedBytes = await measureCache(s.id).catch(() => 0);
      const busy = pipes.has(s.id) || loads.has(s.id);
      setState(s.id, busy ? { cachedBytes } : { cachedBytes, status: statusFromCache(s, cachedBytes) });
    }),
  );
}

function statusFromCache(s: AudioModel, cachedBytes: number): WebGpuStatus {
  if (cachedBytes >= s.downloadBytes * (s.runtime === "diffusers" ? COMPLETE : 1)) return "installed";
  return cachedBytes > 0 ? "incomplete" : "not_installed";
}


let gpuOk: Promise<boolean> | null = null;
/** Whether this window has a WebGPU adapter. Asked once; false while prerendering. */
export function hasWebGpu(): Promise<boolean> {
  gpuOk ??= (async () => {
    if (typeof navigator === "undefined") return false;
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
    if (!gpu) return false;
    try {
      return Boolean(await gpu.requestAdapter());
    } catch {
      return false;
    }
  })();
  return gpuOk;
}

/* ------------------------------------------------------------------ engine */

export type Progress = (file: string, loaded: number) => void;
export interface AudioEngine {
  dispose(): void | Promise<void>;
  render(req: BrowserRequest, seed: number, progress?: (fraction: number) => void, signal?: AbortSignal): Promise<WebGpuTake>;
}
type Pipeline = AceStepPipeline | AudioEngine;
const pipes = new Map<string, Pipeline>();
const loads = new Map<string, { promise: Promise<Pipeline>; abort: AbortController }>();
/** The pipeline takes one call at a time, so renders wait their turn here. */
let queue: Promise<unknown> = Promise.resolve();

/**
 * Download what the cache lacks and load the model onto the GPU. A second
 * caller joins the load already running.
 */
export function loadWebGpuModel(id: string): Promise<Pipeline> {
  const ready = pipes.get(id);
  if (ready) return Promise.resolve(ready);
  const running = loads.get(id);
  if (running) return running.promise;
  const s = spec(id);
  const abort = new AbortController();
  const complete = webGpuState(id).status === "installed";
  setState(id, { status: complete ? "installed" : "downloading", progress: 0, loadedBytes: 0, error: null });
  // Ask the browser not to evict the weights under storage pressure.
  void navigator.storage?.persist?.().catch(() => false);
  const bytes = new Map<string, number>();
  const promise = (async () => {
    const report: Progress = (file, size) => {
      bytes.set(file, size);
      const loaded = [...bytes.values()].reduce((a, b) => a + b, 0);
      setState(id, { loadedBytes: loaded, progress: Math.min(0.99, loaded / s.downloadBytes) });
    };
    let pipe: Pipeline;
    if (s.runtime === "synth") {
      pipe = await (await import("./synth-fx.js")).loadSynth(s.repo, report, abort.signal);
    } else if (s.runtime === "onnx") {
      pipe = await (await import("./stable-audio.js")).loadSfx(abort.signal, report);
    } else if (s.runtime === "kokoro") {
      const { KokoroTTS, TextSplitterStream } = await import("kokoro-js");
      const tts = await KokoroTTS.from_pretrained(kokoroRepo, {
        device: "wasm", dtype: "q8",
        progress_callback: event => {
          if (event.status === "progress") report(event.file, event.loaded);
        },
      });
      pipe = {
        async dispose() { await tts.model.dispose(); },
        async render(req, _seed, progress, signal) {
          const voice = kokoroVoices.find(v => v === req.voice) ?? "af_heart";
          const chunks: Float32Array[] = [];
          let length = 0;
          progress?.(0.1);
          // kokoro-js 1.2.1 leaves the implicit string stream open.
          const script = new TextSplitterStream();
          script.push(req.prompt);
          script.close();
          for await (const { audio } of tts.stream(script, { voice })) {
            signal?.throwIfAborted();
            chunks.push(audio.audio);
            length += audio.audio.length;
          }
          if (!length) throw new Error("Kokoro returned no speech.");
          const samples = new Float32Array(length);
          let offset = 0;
          for (const chunk of chunks) {
            samples.set(chunk, offset);
            offset += chunk.length;
          }
          return { samples, seed: 0, channels: 1, sampleRate: 24000, steps: 0 };
        },
      };
    } else if (s.runtime === "phonon") {
      const { PhononTTS } = await import("phonon-tts");
      const tts = await PhononTTS.load({
        lang: "en", device: "auto",
        onProgress: ({ file, loaded }) => report(file, loaded),
      });
      pipe = {
        dispose: () => tts.dispose(),
        async render(req, seed, progress, signal) {
          progress?.(0.1);
          const samples = await tts.synth(req.prompt, { seed, signal });
          return { samples, seed, channels: 1, sampleRate: tts.sampleRate, steps: 0 };
        },
      };
    } else {
      const { AceStepPipeline } = await import("mirli.js");
      pipe = await AceStepPipeline.from_pretrained(s.repo, {
        signal: abort.signal,
        progress_callback: (e: LoadProgressEvent) => {
          if (e.component && e.loaded !== undefined) report(e.component, e.loaded);
        },
      });
    }
    if (abort.signal.aborted) {
      await pipe.dispose();
      abort.signal.throwIfAborted();
    }
    pipes.set(id, pipe);
    setState(id, { status: "loaded", progress: 1 });
    void refreshWebGpuCache();
    return pipe;
  })();
  promise.then(
    () => loads.delete(id),
    (e: unknown) => {
      loads.delete(id);
      const cancelled = abort.signal.aborted;
      setState(id, { progress: 0, error: cancelled ? null : e instanceof Error ? e.message : String(e) });
      void refreshWebGpuCache();
    },
  );
  loads.set(id, { promise, abort });
  return promise;
}

/** Stop a download or load in progress. What already arrived stays cached. */
export function cancelWebGpuLoad(id: string): void {
  loads.get(id)?.abort.abort(new DOMException("Cancelled", "AbortError"));
}

/** Free the GPU memory the model holds; its weights stay cached. */
export async function unloadWebGpuModel(id: string): Promise<void> {
  const pipe = pipes.get(id);
  pipes.delete(id);
  await pipe?.dispose();
  await refreshWebGpuCache();
}

/** Unload and delete the cached weights. */
export async function deleteWebGpuModel(id: string): Promise<void> {
  spec(id);
  cancelWebGpuLoad(id);
  await loads.get(id)?.promise.catch(() => {});
  await unloadWebGpuModel(id);
  if (id === SYNTH.id) {
    const cache = await caches.open("transformers-cache");
    await Promise.all((await cache.keys()).filter(key => key.url.startsWith(synthPrefix)).map(key => cache.delete(key)));
  } else if (id === KOKORO.id) {
    for (const name of ["transformers-cache", "kokoro-voices"]) {
      const cache = await caches.open(name);
      await Promise.all((await cache.keys()).filter(key => key.url.startsWith(kokoroPrefix)).map(key => cache.delete(key)));
    }
  } else if (id === VOICE.id) await (await import("phonon-tts")).clearCache();
  else if (id === SFX.id) await caches.delete(SFX_CACHE);
  else {
    await measureCache(id, true);
    const cache = await caches.open("resource-cache-v1");
    const prefix = "https://huggingface.co/" + spec(id).repo + "/";
    await Promise.all((await cache.keys()).filter(key => key.url.startsWith(prefix)).map(key => cache.delete(key)));
  }
  setState(id, { status: "not_installed", progress: 0, loadedBytes: 0, cachedBytes: 0, error: null });
}

export interface BrowserRequest {
  voice?: string | null;
  model: string;
  prompt: string;
  lyrics?: string | null;
  durationS: number;
  bpm?: number | null;
  keyscale?: string | null;
  /** Unset picks one; the take records which. */
  seed?: number | null;
  steps?: number | null;
}

export interface WebGpuTake {
  /** Interleaved samples in [-1, 1]. */
  samples: Float32Array;
  sampleRate: number;
  channels: number;
  seed: number;
  steps: number;
}

/** Make one take. Calls made while another runs start when it ends.
 *  `onProgress` gets 0-1 over the denoising steps. */
export function renderBrowserAudio(
  req: BrowserRequest,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<WebGpuTake> {
  const run = queue.then(async () => {
    signal?.throwIfAborted();
    const pipe = await loadWebGpuModel(req.model);
    signal?.throwIfAborted();
    if ("render" in pipe) {
      const seed = req.seed ?? crypto.getRandomValues(new Uint32Array(1))[0];
      const take = await pipe.render(req, seed, onProgress, signal);
      signal?.throwIfAborted();
      return take;
    }
    const { Generator } = await import("mirli.js");
    const generator = new Generator();
    const seed = req.seed ?? generator.seed();
    generator.manual_seed(seed);
    const steps = req.steps ?? spec(req.model).model.defaults.steps ?? 8;
    const { audios } = await pipe({
      prompt: req.prompt,
      lyrics: req.lyrics ?? "",
      audio_duration: req.durationS,
      bpm: req.bpm ?? undefined,
      keyscale: req.keyscale || undefined,
      num_inference_steps: steps,
      generator,
      output_type: "pt",
      signal,
      progress_callback: (stage, step, total) => {
        if (stage === "denoise" && step !== undefined && total) onProgress?.(step / total);
      },
    });
    const out = audios[0];
    return { samples: out.audio, sampleRate: out.sampling_rate, channels: out.channels, seed, steps };
  });
  queue = run.catch(() => {});
  return run;
}

/** A short render, timed: the Models page's self-test. */
export async function selfTestWebGpuModel(id: string): Promise<{ ok: boolean; elapsedS: number; renderedS: number | null; error: string | null }> {
  const t0 = performance.now();
  try {
    const take = await renderBrowserAudio({ model: id, prompt: spec(id).model.task === "tts" ? "Hello from Mirli." : id === SFX.id ? "a dog barking" : "short piano phrase", durationS: 5, steps: 2 });
    return { ok: true, renderedS: take.samples.length / take.channels / take.sampleRate, elapsedS: (performance.now() - t0) / 1000, error: null };
  } catch (e) {
    return { ok: false, renderedS: null, elapsedS: (performance.now() - t0) / 1000, error: e instanceof Error ? e.message : String(e) };
  }
}

/** A take as a 32-bit float WAV (the layout `RawAudio.toBlob()` writes), as
 *  bytes. Not a Blob: once ~10 GB of weights have streamed through,
 *  Chromium's blob store can be full and posting a Blob fails with
 *  ERR_BLOB_OUT_OF_MEMORY. */
export function floatWav(samples: Float32Array, sampleRate: number, channels: number): ArrayBuffer {
  const buf = new ArrayBuffer(44 + samples.length * 4);
  const v = new DataView(buf);
  const tag = (at: number, s: string) => {
    for (let i = 0; i < 4; i++) v.setUint8(at + i, s.charCodeAt(i));
  };
  tag(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 4, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 3, true);
  v.setUint16(22, channels, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * channels * 4, true);
  v.setUint16(32, channels * 4, true);
  v.setUint16(34, 32, true);
  tag(36, "data");
  v.setUint32(40, samples.length * 4, true);
  new Float32Array(buf, 44).set(samples);
  return buf;
}

/** Public browser entry points. No weights are loaded on import. */
export const models = WEBGPU_SPECS;
export const load = loadWebGpuModel;
export const unload = unloadWebGpuModel;
export const remove = deleteWebGpuModel;
export const status = webGpuState;
export async function generate(id: string, options: Omit<BrowserRequest, "model" | "durationS"> & {
  durationS?: number;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}) {
  const { onProgress, signal, ...request } = options;
  const model = spec(id);
  if (!request.prompt.trim()) throw new Error("A prompt is required");
  if (request.voice && !model.model.voice_ids.includes(request.voice)) throw new Error("Unknown voice for " + id);
  const durationS = request.durationS ?? model.model.defaults.duration_s;
  if (!Number.isFinite(durationS) || durationS <= 0 || durationS > model.model.max_duration_s) throw new Error("Invalid duration");
  return renderBrowserAudio({ ...request, durationS, model: id }, onProgress, signal);
}
