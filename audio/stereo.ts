// Radix-2 transform, in place. The inverse is normalized during overlap-add.
const size = 2048;
const hop = size / 4;
const sin = Float64Array.from({ length: size }, (_, i) => Math.sin(2 * Math.PI * i / size));
const windowFn = sin.map((_, i) => (1 - sin[(i + hop) % size]) / 2);
function fft(real: Float64Array, imag: Float64Array, inverse = false) {
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    while (j & bit) { j ^= bit; bit >>= 1; }
    j ^= bit;
    if (j > i) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
  }
  for (let half = 1; half < size; half *= 2) {
    const stride = size / (2 * half);
    for (let base = 0; base < size; base += 2 * half) {
      for (let i = base, k = 0; i < base + half; i++, k += stride) {
        const j = i + half;
        const c = sin[k + hop], s = inverse ? sin[k] : -sin[k];
        const x = c * real[j] - s * imag[j], y = s * real[j] + c * imag[j];
        real[j] = real[i] - x;
        imag[j] = imag[i] - y;
        real[i] += x;
        imag[i] += y;
      }
    }
  }
}

/** Extract shared, in-phase content by time-frequency masking. This separates
 * stereo placement, not instruments. The two stereo outputs sum to the input. */
export function splitStereo(left: Float32Array, right: Float32Array, progress?: (fraction: number) => void) {
  const n = left.length;
  if (!n || n !== right.length) throw new Error("Expected matching nonempty stereo channels");
  if (!left.some((x, i) => Math.abs(x - right[i]) > 1e-5)) throw new Error("Choose stereo audio with different left and right channels");
  const center = new Float32Array(2 * n), sides = new Float32Array(2 * n);
  const mid = new Float64Array(size), side = new Float64Array(size);
  const mi = new Float64Array(size), si = new Float64Array(size);
  for (let start = hop - size; start < n; start += hop) {
    mi.fill(0);
    si.fill(0);
    for (let i = 0; i < size; i++) {
      const j = start + i;
      const l = left[j] ?? 0, r = right[j] ?? 0;
      mid[i] = windowFn[i] * (l + r) / 2;
      side[i] = windowFn[i] * (l - r) / 2;
    }
    fft(mid, mi);
    fft(side, si);
    for (let i = 0; i < size; i++) {
      const m = mid[i] ** 2 + mi[i] ** 2, s = side[i] ** 2 + si[i] ** 2;
      const gain = Math.max(0, (m - s) / (m + s + 1e-16));
      mid[i] *= gain;
      mi[i] *= gain;
    }
    fft(mid, mi, true);
    // Four overlapping squared Hann windows sum to 1.5, including the padded ends.
    for (let i = Math.max(0, -start); i < size && start + i < n; i++) {
      center[2 * (start + i)] += mid[i] * windowFn[i] / (1.5 * size);
    }
    if (start >= 0 && start % (hop * 64) === 0) progress?.(start / n);
  }
  for (let i = 0; i < n; i++) {
    const x = center[2 * i];
    center[2 * i + 1] = x;
    sides[2 * i] = left[i] - x;
    sides[2 * i + 1] = right[i] - x;
  }
  progress?.(1);
  return { center, sides };
}
