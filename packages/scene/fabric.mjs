import * as T from "three";
const { smoothstep: ramp } = T.MathUtils;
const bell = (distance, width) => Math.exp(-((distance / width) ** 2));

// Small displacements in metres. Keep collars, buttons, waistbands and cuffs fixed.
export function drape(mesh, style, body) {
  const upper = ["polo", "tee", "sweater", "tank"].includes(style);
  const pants = ["trousers", "denim"].includes(style);
  const { geometry, material } = mesh;
  const { min, max } = geometry.boundingBox;
  const p = geometry.attributes.position;
  const colors = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const u = Math.abs(x),
      h = (y - min.y) / (max.y - min.y);
    let displacement = 0,
      light = 1;
    if (upper) {
      const side = 1 - ramp(u, body.hips / 558, body.hips / 558 + 0.058);
      const front = ramp(Math.abs(z), 0.025, 0.117);
      const stress = h - 0.28 * x + 0.06 * Math.sin(12 * x + 0.6);
      const rib = Math.sin(47 * stress + 0.7 * Math.sin(26 * x));
      const waist = bell(stress - 0.235, 0.128);
      const diagonal = bell(h + 1.35 * u - 0.86, 0.085) * ramp(u, 0.068, 0.17);
      const weight = style === "sweater" ? 0.58 : style === "tank" ? 0.42 : 1;
      const folds =
        weight *
        front *
        side *
        (waist * (0.0036 * rib + 0.0017 * Math.sin(stress * 79)) +
          0.005 * diagonal * Math.sin(68 * (h + 1.5 * u)) +
          0.0035 *
            Math.sin(62 * x + 1.4 * Math.sin(5 * h)) *
            bell(h - 0.27, 0.31));
      displacement = folds;
      light += folds * 15;
      light -= 0.2 * ramp(h, 0.8, 0.99) * bell(x, 0.088);
      light -= 0.23 * bell(u - 0.185, 0.042) * bell(h - 0.59, 0.11);
    } else if (pants) {
      const outside = u - 0.114;
      const phase =
        h + 0.42 * outside * Math.sign(x) + 0.016 * Math.sin(x * 17);
      const knee = bell(phase - 0.39, 0.081);
      const cuff = bell(phase - 0.084, 0.061);
      const folds =
        0.0039 *
        (knee + cuff) *
        Math.sin(phase * 100 + 14 * x + Math.sin(z * 27));
      displacement =
        folds + 0.0024 * bell(outside, 0.012) * ramp(z, 0.01, 0.06);
      light += folds * 24;
    }
    if (!upper)
      light -=
        0.29 * ramp(y, body.inseam / 100 - 0.012, body.inseam / 100 + 0.07);
    p.setZ(i, z + Math.sign(z) * displacement);
    colors.push(light, light, light);
  }
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  material.vertexColors = true;
  material.roughness = 0.94;
  material.normalScale.setScalar(style === "sweater" ? 1.33 : 1.12);
  return mesh;
}
