import * as T from "three";
import { dimensions } from "./mannequin.mjs";

const { lerp: mix, smoothstep: ramp } = T.MathUtils;
const centers = [
  [0.39, 0.179],
  [0.46, 0.178],
  [0.53, 0.18],
  [0.6, 0.158],
  [0.646, 0.147],
  [0.706, 0.126],
  [0.79, 0.112],
  [0.85, 0.098],
];
function armAxis(y) {
  for (let i = 1; i < centers.length; i++) {
    const [end, b] = centers[i];
    if (y <= end) {
      const [start, a] = centers[i - 1];
      return mix(a, b, (y - start) / (end - start));
    }
  }
  return centers.at(-1)[1];
}

// The limb asset uses fractions of the reference person's full height.
// Keep hand lengths independent of torso length, and hide everything inside sleeves.
export function limbs(source, body, top, bottom) {
  const { hipY, neck, shoulder, hip, chest, waist } = dimensions(body);
  const reach = Math.max(shoulder, hip, chest, waist);
  const armsOpen = !top || top === "tank";
  const long = top === "sweater";
  const handY = hipY - (long ? 0.094 : 0.066);
  const keepLegs = bottom !== "denim" && bottom !== "trousers";
  const vertices = source.geometry.attributes.position;
  const triangles = source.geometry.index.array;
  const mesh = source.clone();
  const geometry = (mesh.geometry = source.geometry.clone());
  const position = geometry.attributes.position;
  const used = [],
    map = new Map();
  const ratio = Math.min(1.11, Math.max(0.89, body.chest / 90));
  const build = T.MathUtils.clamp(body.shoulders / 40, 0.9, 1.08);
  const skin = new T.Color(body.tone);
  const neutral = new T.Color("#f7c9b0");
  mesh.material = source.material.clone();
  mesh.material.color.setRGB(
    skin.r / neutral.r,
    skin.g / neutral.g,
    skin.b / neutral.b,
  );
  mesh.material.metalness = 0;
  mesh.material.roughness = 0.87;
  mesh.castShadow = mesh.receiveShadow = true;
  for (let i = 0; i < triangles.length; i += 3) {
    let x = 0,
      y = 0;
    for (let j = i; j < i + 3; j++) {
      x += Math.abs(vertices.getX(triangles[j])) / 3;
      y += vertices.getY(triangles[j]) / 3;
    }
    const arm = y > 0.421 || x > 0.136;
    if (arm ? y > (long ? 0.54 : armsOpen ? 0.85 : 0.666) : !keepLegs) continue;
    for (let j = i; j < i + 3; j++) {
      const id = triangles[j];
      if (!map.has(id)) map.set(id, arm);
      used.push(id);
    }
  }
  for (let i = 0; i < vertices.count; i++) {
    if (!map.has(i)) {
      position.setXYZ(i, 0, hipY, 0);
      continue;
    }
    const x = vertices.getX(i),
      t = vertices.getY(i),
      z = vertices.getZ(i);
    const s = Math.sign(x);
    if (map.get(i)) {
      const wrist = ramp(t, 0.52, 0.66);
      const upper = ramp(t, armsOpen ? 0.66 : 0.7, 0.82);
      const taper = armsOpen ? 1 : 1 - 0.23 * ramp(t, 0.633, 0.666);
      const size = build * ratio * taper * mix(1.47, 1.44, wrist);
      const center = mix(
        mix(reach + (long ? 0.08 : 0.06), reach + 0.045, wrist),
        shoulder - 0.016,
        upper,
      );
      const py =
        t < 0.521
          ? handY + (t - 0.521) * 1.42
          : mix(handY, neck - 0.006, (t - 0.521) / (armsOpen ? 0.313 : 0.203));
      position.setXYZ(
        i,
        s *
          (center +
            T.MathUtils.clamp(Math.abs(x) - armAxis(t), -0.041, 0.042) * size),
        py,
        z * size + 0.024 * wrist - 0.018 * ramp(t, 0.6, 0.65),
      );
    } else {
      const center = mix(0.067, 0.055, ramp(t, 0.18, 0.4));
      const side = mix(
        0.581,
        bottom === "shorts" ? 0.66 : 0.51,
        ramp(t, 0.21, 0.4),
      );
      const y = mix(0.067, hipY - 0.127, (t - 0.038) / 0.373);
      position.setXYZ(
        i,
        s * (hip * side + (Math.abs(x) - center) * 1.56 * ratio),
        y,
        (z + 0.033 * (1 - ramp(t, 0.17, 0.42))) * 1.48,
      );
    }
  }
  geometry.setIndex(used);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return mesh;
}

// A shared deformation field keeps the body and every garment in the same pose.
export function stand(group, body) {
  const { hipY, neck, hip } = dimensions(body);
  const v = new T.Vector3(),
    inverse = new T.Matrix4();
  group.updateMatrixWorld(true);
  group.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry,
      position = geometry.attributes.position;
    inverse.copy(mesh.matrixWorld).invert();
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      const { x, y, z } = v;
      const leg = 1 - ramp(y, hipY * 0.42, hipY - 0.085);
      const side = Math.tanh(30 * x);
      const upper = ramp(y, hipY, neck);
      const hand = ramp(Math.abs(x), hip + 0.046, hip + 0.09) * (1 - upper);
      const head = ramp(y, neck + 0.005, neck + 0.095);
      const angle = 0.085 - 0.152 * upper + 0.24 * head;
      const hips = ramp(y, 0.1, hipY) * (1 - upper);
      const foot = 1 - ramp(y, 0.12, hipY * 0.72);
      const travel = -0.068 * side * leg;
      v.x =
        x * Math.cos(angle) +
        z * Math.sin(angle) +
        0.039 * hips +
        side * foot * 0.022 -
        0.016 * upper;
      v.y = y + x * (0.046 * hips - 0.064 * (upper - head));
      v.z =
        z * Math.cos(angle) -
        x * Math.sin(angle) +
        travel +
        0.018 * hand * side +
        0.018 * upper;
      v.applyMatrix4(inverse);
      position.setXYZ(i, v.x, v.y, v.z);
    }
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  });
  return group;
}
