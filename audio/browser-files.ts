export const SFX_CACHE = "mirli-sao-small-v1";
export const base = "https://huggingface.co/atauser001/stable-audio-open-small-onnx/resolve/8f9544df5933b9ed4a7e8ed7fa6f77b3dd48ddce/";
export const files = {
  "tokenizer.json": 1389353,
  "cond.onnx": 439547211,
  "dit.onnx": 1364171978,
  "dec.onnx": 312575029,
};

// phonon-tts 0.10.0 DEFAULT_MODEL, q8 and the built-in English voice.
export const voiceBase = "https://huggingface.co/gradium/phonon-31m-en/resolve/92741c5b07d085ff840e26fea8ce43110b87852f/";
export const voiceFiles = {
  "config.json": 4634,
  "tokenizer.json": 277967,
  "default-voice.safetensors": 256136,
  "model.q8.gguf": 64512352,
};

export function totalBytes(manifest: Record<string, number>) {
  return Object.values(manifest).reduce((sum, size) => sum + size, 0);
}

export async function cachedFileBytes(voice: boolean) {
  const cache = await caches.open(voice ? "phonon-tts-v1" : SFX_CACHE);
  const keys = new Set((await cache.keys()).map(k => k.url));
  const prefix = voice ? voiceBase : base;
  return Object.entries(voice ? voiceFiles : files).reduce(
    (sum, [name, size]) => sum + (keys.has(prefix + name) ? size : 0), 0,
  );
}
