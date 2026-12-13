import {
  ranges,
  type Body,
  type Measure,
} from "../../../packages/domain/model";

type Estimate = Partial<Pick<Body, Measure>>;

function median(values: number[]) {
  return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

// A frontal silhouette only gives widths. Depth is approximated using
// the same elliptical sections as the mannequin. These are editable seeds.
export function estimateShape(
  image: HTMLImageElement,
  heightCm: number,
): Estimate {
  const canvas = document.createElement("canvas");
  const scale = Math.min(
    1,
    720 / Math.max(image.naturalWidth, image.naturalHeight),
  );
  const w = (canvas.width = Math.round(image.naturalWidth * scale));
  const h = (canvas.height = Math.round(image.naturalHeight * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || h < 150 || w < 60) return {};
  ctx.drawImage(image, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const mask = new Uint8Array(w * h);
  let noisy = 0;
  for (let y = 0; y < h; y++) {
    // Sample both margins independently on each row to tolerate gentle gradients.
    const left = 4 * (w * y + 2),
      right = 4 * (w * y + w - 3);
    const transparent = pixels[left + 3] < 32 && pixels[right + 3] < 32;
    if (
      !transparent &&
      [0, 1, 2].some((k) => Math.abs(pixels[left + k] - pixels[right + k]) > 50)
    )
      noisy++;
    for (let x = 0; x < w; x++) {
      const index = y * w + x;
      if (pixels[index * 4 + 3] < 128) continue;
      let delta = 0;
      for (let k = 0; k < 3; k++) {
        const expected =
          pixels[left + k] + ((pixels[right + k] - pixels[left + k]) * x) / w;
        delta += (pixels[index * 4 + k] - expected) ** 2;
      }
      if (transparent || delta > 44 ** 2) mask[index] = 1;
    }
  }
  if (noisy > h * 0.16) return {};
  // Keep only the largest connected object, ignoring isolated background marks.
  const queue = new Int32Array(w * h);
  let largest = new Int32Array(0);
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    let count = 1;
    queue[0] = i;
    mask[i] = 0;
    for (let j = 0; j < count; j++) {
      const p = queue[j];
      for (const next of [p - w, p + w, p - 1, p + 1]) {
        if (!mask[next] || Math.abs((next % w) - (p % w)) > 1) continue;
        mask[next] = 0;
        queue[count++] = next;
      }
    }
    if (count > largest.length) largest = queue.slice(0, count);
  }
  let top = h,
    bottom = 0;
  for (const p of largest) {
    const y = Math.floor(p / w);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    mask[p] = 1;
  }
  const length = bottom - top;
  if (
    length < h * 0.55 ||
    top === 0 ||
    bottom === h - 1 ||
    largest.length < length ** 2 * 0.055 ||
    largest.length > length ** 2 * 0.42
  )
    return {};
  const row = (fraction: number) => Math.round(top + fraction * length) * w;
  const xs = [];
  for (let x = 0; x < w; x++) if (mask[row(0.38) + x]) xs.push(x);
  if (!xs.length) return {};
  const center = median(xs);
  // Follow the torso outwards to the first gap on each side, excluding arms.
  function widthAt(fraction: number) {
    const start = row(fraction);
    if (!mask[start + center]) return 0;
    let a = center,
      b = center;
    while (a > 0 && mask[start + a - 1]) a--;
    while (b < w - 1 && mask[start + b + 1]) b++;
    return b - a + 1;
  }
  const estimate: Estimate = {};
  function add(key: Measure, value: number) {
    const [low, high] = ranges[key];
    const cm = Math.round(value);
    if (cm >= low && cm <= high) estimate[key] = cm;
  }
  function measure(key: Measure, fraction: number, ratio: number) {
    const widths = [-0.012, -0.006, 0, 0.006, 0.012].map((offset) =>
      widthAt(fraction + offset),
    );
    add(key, ((median(widths) * heightCm) / length) * ratio);
  }
  measure("shoulders", 0.171, 0.9);
  measure("chest", 0.25, 2.72);
  measure("waist", 0.355, 2.705);
  measure("hips", 0.46, 2.79);
  // Locate a sustained gap between the two legs, if visible.
  let gap = 0;
  for (let y = Math.round(top + length * 0.44); y < top + length * 0.63; y++) {
    const line = mask.subarray(y * w, (y + 1) * w);
    const margin = Math.round(length * 0.13);
    const split =
      !line[center] &&
      line.subarray(Math.max(0, center - margin), center).includes(1) &&
      line.subarray(center + 1, center + margin).includes(1);
    gap = split ? gap + 1 : 0;
    if (gap >= length * 0.025) {
      add("inseam", ((bottom - y + gap) * heightCm) / length);
      break;
    }
  }
  return estimate;
}
