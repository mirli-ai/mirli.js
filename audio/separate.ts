export const HTDEMUCS = {
  id: "browser-htdemucs", name: "HTDemucs", repo: "timcsy/demucs-web-onnx",
  downloadBytes: 180534758, sampleRate: 44100,
  license: { name: "Scientific use only (weights)", commercial: "no" as const,
    url: "https://github.com/facebookresearch/demucs/issues/327#issuecomment-1134828611" },
};
const names = ["vocals", "drums", "bass", "other"];
type Channels = { left: Float32Array; right: Float32Array };
export interface Selection { keep: string[]; rest: "merge" | "discard" }

export function selectStems(parts: Record<string, Channels>, selection: Selection) {
  const selected = selection.keep.length ? selection.keep : names;
  if (selected.some(key => !names.includes(key))) throw new Error("Unknown stem");
  const output: Record<string, Float32Array> = {};
  for (const name of names) {
    const key = selected.includes(name) ? name : "rest";
    if (key === "rest" && selection.rest !== "merge") continue;
    const { left, right } = parts[name];
    const out = output[key] ??= new Float32Array(left.length * 2);
    for (let i = 0; i < left.length; i++) {
      out[i * 2] += left[i];
      out[i * 2 + 1] += right[i];
    }
  }
  return output;
}

/** Research-only HTDemucs weights. Input is 44.1 kHz PCM, outputs are interleaved stereo. */
export async function separate({ left, right }: Channels, selection: Selection, progress?: (fraction: number) => void, signal?: AbortSignal) {
  if (!left.length || left.length !== right.length) throw new Error("Expected matching nonempty channels");
  signal?.throwIfAborted();
  const url = "https://huggingface.co/" + HTDEMUCS.repo + "/resolve/92e33df61cfc9eb820272aaa62d2ef6dcf4d950d/htdemucs_embedded.onnx";
  const cache = await globalThis.caches?.open("mirli-htdemucs-v1").catch(() => undefined);
  const hit = await cache?.match(url);
  const response = hit ?? await fetch(url, { signal });
  if (!response.ok) throw new Error("HTDemucs load failed: " + response.status);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== HTDEMUCS.downloadBytes) throw new Error("Incomplete HTDemucs weights");
  if (!hit && cache) await cache.put(url, new Response(bytes)).catch(() => {});
  signal?.throwIfAborted();
  const [{ DemucsProcessor }, ort] = await Promise.all([import("demucs-web"), import("onnxruntime-web/webgpu")]);
  ort.env.wasm.numThreads = 1;
  const count = Math.ceil(left.length / Math.floor(343980 * 0.75));
  const processor = new DemucsProcessor({
    ort, sessionOptions: { executionProviders: ["wasm"] },
    onProgress: ({ currentSegment }) => {
      signal?.throwIfAborted();
      progress?.(Math.min(1, currentSegment / count));
    },
  });
  const session = await processor.loadModel(bytes);
  try {
    signal?.throwIfAborted();
    return selectStems(await processor.separate(left, right), selection);
  } finally {
    await session.release();
  }
}
