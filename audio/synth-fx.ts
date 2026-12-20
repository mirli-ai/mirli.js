import type { AudioEngine, Progress } from "./index.js";

const patches = {
  laser: "sci-fi laser zap ray gun blaster shooting pew pew",
  chime: "bright bell chime sparkling magic coins success notification",
  click: "short button click tap keyboard switch interface tick",
  impact: "heavy punch thud deep bass drum slam cinematic impact",
  boom: "explosion boom thunder crash rumble blast",
  wind: "ambient wind blowing breeze storm white noise",
  whoosh: "fast whoosh swoosh air swish sweeping transition",
  rise: "rising pitch riser charging power up accelerating",
  alert: "warning alarm siren error beeping buzzer",
};
type Patch = keyof typeof patches;
const names = Object.keys(patches) as Patch[];
const rate = 44100;

export async function loadSynth(repo: string, report: Progress, signal: AbortSignal): Promise<AudioEngine> {
  const { pipeline } = await import("@huggingface/transformers");
  const encode = await pipeline("feature-extraction", repo, {
    device: "wasm", dtype: "q8", local_files_only: false,
    progress_callback: e => { if (e.status === "progress") report(e.file, e.loaded); },
  });
  try {
    signal.throwIfAborted();
    const options = { pooling: "mean", normalize: true } as const;
    const bank = await encode(Object.values(patches), options);
    return {
      async dispose() { bank.dispose(); await encode.dispose(); },
      async render(req, seed, progress, abort) {
        const text = req.prompt.trim().toLowerCase();
        const embedding = await encode(text, options);
        const vector = embedding.data;
        const scores = names.map((name, i) => {
          let dot = 0;
          for (let j = 0; j < vector.length; j++) dot += Number(vector[j]) * Number(bank.data[i * vector.length + j]);
          return { name, score: dot + (text.includes(name) ? 0.35 : 0) };
        }).sort((a, b) => b.score - a.score);
        embedding.dispose();
        abort?.throwIfAborted();
        progress?.(0.5);
        const pitch = /low|deep|dark|heavy/.test(text) ? 0.65 : /bright|high|tiny/.test(text) ? 1.55 : 1;
        const samples = synthesize(scores[0].name, req.durationS, seed, pitch);
        return { samples, seed, sampleRate: rate, channels: 1, steps: 0 };
      },
    };
  } catch (error) {
    await encode.dispose();
    throw error;
  }
}

// Original oscillator and filtered noise patches. No audio samples or external assets.
export function synthesize(patch: Patch, duration: number, seed: number, pitch = 1) {
  if (!Number.isFinite(duration) || duration <= 0 || duration > 12) throw new Error("Invalid duration");
  const samples = new Float32Array(Math.round(rate * duration));
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const tuning = pitch * (0.9 + 0.2 * random());
  const tau = Math.PI * 2;
  let phase = 0, low = 0, high = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate, u = i / samples.length;
    const noise = 2 * random() - 1;
    const swell = Math.sin(Math.PI * u);
    low += (noise - low) * (0.012 + 0.15 * swell ** 3);
    high += (noise - high) * 0.45;
    let value = 0;
    switch (patch) {
      case "laser":
        phase += tau * tuning * (85 + 1800 * Math.exp(-8 * u)) / rate;
        value = (Math.sin(phase + 1.6 * Math.sin(phase * 2)) + 0.15 * noise) * Math.exp(-5 * u);
        break;
      case "chime": {
        const p = tau * 740 * tuning * t;
        value = (Math.sin(p) + 0.6 * Math.sin(1.5 * p) + 0.4 * Math.sin(2.012 * p)) * Math.exp(-4 * u);
        break;
      }
      case "click":
        value = (noise + Math.sin(tau * 1300 * tuning * t)) * Math.exp(-170 * t);
        break;
      case "impact":
        phase += tau * tuning * (55 + 185 * Math.exp(-55 * t)) / rate;
        value = 1.6 * Math.sin(phase) * Math.exp(-10 * t) + noise * Math.exp(-75 * t);
        break;
      case "boom":
        value = (6 * low + high * Math.exp(-15 * t) + Math.sin(260 * tuning * t)) * Math.exp(-5 * u);
        break;
      case "wind":
        value = 2 * low * (0.6 + 0.3 * Math.sin(tau * tuning * t)) * Math.sqrt(swell);
        break;
      case "whoosh":
        value = (4 * low + 0.6 * high * swell) * swell ** 5;
        break;
      case "rise":
        phase += tau * tuning * 90 * 2 ** (4 * u) / rate;
        value = (Math.sin(phase) + low) * u;
        break;
      case "alert":
        phase += tau * tuning * (Math.floor(t * 5) % 2 ? 660 : 880) / rate;
        value = Math.sin(phase) * Math.sin(Math.PI * t * 5) ** 2;
        break;
    }
    const fade = Math.min(1, i / 32, (samples.length - 1 - i) / 441);
    samples[i] = 0.86 * fade * Math.tanh(value);
  }
  return samples;
}
