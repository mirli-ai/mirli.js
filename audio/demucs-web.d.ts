declare module "demucs-web" {
  export class DemucsProcessor {
    constructor(options: { ort: typeof import("onnxruntime-web/webgpu"); sessionOptions: { executionProviders: string[] }; onProgress: (event: { currentSegment: number }) => void });
    loadModel(buffer: ArrayBuffer): Promise<{ release(): Promise<void> }>;
    separate(left: Float32Array, right: Float32Array): Promise<Record<string, { left: Float32Array; right: Float32Array }>>;
  }
}
