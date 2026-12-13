// Extract the limb surfaces from the CC0 source in docs/MODELS.md.
// node scripts/limbs.mjs path/to/realistic-male-body-model.glb
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const source = readFileSync(process.argv[2]);
const end = 20 + source.readUInt32LE(12);
const json = JSON.parse(source.toString("utf8", 20, end));
const views = json.bufferViews.map((view) =>
  source.subarray(
    end + 8 + view.byteOffset,
    end + 8 + view.byteOffset + view.byteLength,
  ),
);
const [position, normal, uv, index] = json.accessors;
assert.deepEqual(
  json.accessors.map((a) => [a.bufferView, a.componentType, a.type]),
  [
    [0, 5126, "VEC3"],
    [1, 5126, "VEC3"],
    [2, 5126, "VEC2"],
    [3, 5125, "SCALAR"],
  ],
);
const h = position.max[1] - position.min[1];
const points = Array.from({ length: position.count }, (_, i) =>
  [0, 1, 2].map((axis) => {
    const center =
      axis === 1
        ? position.min[1]
        : (position.min[axis] + position.max[axis]) / 2;
    return (views[0].readFloatLE(i * 12 + axis * 4) - center) / h;
  }),
);
const remap = new Map(),
  indices = [];
for (let i = 0; i < index.count; i += 3) {
  const tri = [0, 1, 2].map((k) => views[3].readUInt32LE(4 * (i + k)));
  const [x, y] = [0, 1].map(
    (axis) => tri.reduce((v, k) => v + points[k][axis], 0) / 3,
  );
  const arm =
    y > 0.38 &&
    y < 0.85 &&
    Math.abs(x) > Math.max(0.09, Math.min(0.129, 0.303 - y * 0.31));
  const leg = y > 0.037 && y < 0.414 && Math.abs(x) < 0.134;
  if (!arm && !leg) continue;
  for (const id of tri) {
    if (!remap.has(id)) remap.set(id, remap.size);
    indices.push(remap.get(id));
  }
}
const selected = [...remap.keys()];
views[0] = Buffer.from(
  new Float32Array(selected.flatMap((id) => points[id])).buffer,
);
views[1] = Buffer.concat(
  selected.map((i) => views[1].subarray(i * 12, i * 12 + 12)),
);
views[2] = Buffer.concat(
  selected.map((i) => views[2].subarray(i * 8, i * 8 + 8)),
);
views[3] = Buffer.from(new Uint32Array(indices).buffer);
for (const accessor of [position, normal, uv]) accessor.count = selected.length;
position.min = [0, 1, 2].map((axis) =>
  Math.min(...selected.map((id) => Math.fround(points[id][axis]))),
);
position.max = [0, 1, 2].map((axis) =>
  Math.max(...selected.map((id) => Math.fround(points[id][axis]))),
);
delete uv.min;
delete uv.max;
index.count = indices.length;
const pad = (b, fill = 0) =>
  Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)]);
let offset = 0;
const bin = Buffer.concat(
  views.map((view, i) => {
    Object.assign(json.bufferViews[i], {
      byteOffset: offset,
      byteLength: view.length,
    });
    const data = pad(view);
    offset += data.length;
    return data;
  }),
);
json.buffers[0].byteLength = bin.length;
const header = pad(Buffer.from(JSON.stringify(json)), 32);
const prefix = Buffer.from(source.subarray(0, 20));
prefix.writeUInt32LE(28 + bin.length + header.length, 8);
prefix.writeUInt32LE(header.length, 12);
const binHeader = Buffer.from(source.subarray(end, end + 8));
binHeader.writeUInt32LE(bin.length);
writeFileSync(
  "apps/web/public/models/limbs.glb",
  Buffer.concat([prefix, header, binHeader, bin]),
);
