import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mannequin, dimensions, garment } from "./mannequin.mjs";
import { limbs, stand } from "./pose.mjs";
import { drape } from "./fabric.mjs";

const models = new Map();
export function loadModel(id) {
  if (!models.has(id)) {
    const request = new GLTFLoader()
      .loadAsync("/models/" + id + ".glb")
      .then(({ scene }) => {
        const mesh = scene.children[0];
        if (!mesh?.isMesh || !mesh.material.map)
          throw Error("Invalid studio model " + id);
        mesh.geometry.computeBoundingBox();
        return mesh;
      })
      .catch((error) => {
        models.delete(id);
        throw error;
      });
    models.set(id, request);
  }
  return models.get(id);
}

// Texture maps stay shared. All spatial edits are local to the current outfit.
function fit(source, project, tint) {
  const mesh = source.clone();
  const geometry = (mesh.geometry = source.geometry.clone());
  const { min, max } = geometry.boundingBox;
  const h = max.y - min.y;
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = (pos.getX(i) - (min.x + max.x) / 2) / h;
    const t = (pos.getY(i) - min.y) / h;
    const z = (pos.getZ(i) - (min.z + max.z) / 2) / h;
    pos.setXYZ(i, ...project(x, t, z));
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.computeVertexNormals();
  mesh.material = source.material.clone();
  mesh.material.color.copy(tint);
  mesh.material.metalness = 0;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

const mix = T.MathUtils.lerp,
  ramp = T.MathUtils.smoothstep;
function tintFor(target, reference) {
  const a = new T.Color(target),
    b = new T.Color(reference);
  return new T.Color(a.r / b.r, a.g / b.g, a.b / b.b);
}
function portrait(model, body) {
  const bob = body.hair === "bob",
    bun = body.hair === "bun";
  const height = bob ? 0.333 : bun ? 0.303 : 0.29;
  const scale = 1.036 * (body.height / 170) ** 0.34;
  const top = body.height / 100 + 0.01;
  const tint = tintFor(body.tone, "#e4bfa2");
  if (body.hair === "short") tint.multiply(new T.Color("#ffeeda"));
  return fit(
    model,
    (x, t, z) => {
      const depth = bun ? z - 0.102 : z;
      const base = mix(0.39, 1, ramp(t, 0.06, 0.29));
      return [
        x * base * height * scale,
        top - (1 - t) * height * scale,
        (depth * base + 0.042) * height * scale,
      ];
    },
    tint,
  );
}

function sneaker(model, body, s) {
  const length = (body.footLength + 2) / 100;
  const scale = length * 0.425;
  const mesh = fit(
    model,
    (x, t, z) => [x * scale, t * scale, z * scale],
    new T.Color("#f2ede6"),
  );
  mesh.position.set(((s * body.hips) / 558) * 0.607, 0.012, length * 0.23);
  mesh.rotation.y = s * 0.095;
  mesh.scale.x = s;
  return mesh;
}

// Local coordinates in the reference meshes are fractions of garment height.
// Compensate the cloth's neutral albedo before applying the selected colour.
const neutral = {
  tee: "#edeff3",
  polo: "#e9ebee",
  sweater: "#d6d2c5",
  tank: "#e8e9eb",
  trousers: "#af9975",
  denim: "#536d85",
  skirt: "#8192a3",
  shorts: "#8b9fb3",
};
function fittedGarment(model, body, { style, color, size }) {
  const { hipY, waistY, neck, shoulder, hip, waist, chest } = dimensions(body);
  const ease = { S: 0.008, M: 0.017, L: 0.027, XL: 0.04 }[size];
  const tint = tintFor(color, neutral[style]);
  const hipWidth = hip + ease * 0.65;
  const waistWidth = waist + ease * 0.65;
  const belt = waistY - 0.035;
  if (style === "trousers" || style === "denim") {
    const jeans = style === "denim";
    return fit(
      model,
      (x, t, z) => {
        const width = mix(hipWidth, waistWidth, ramp(t, 0.79, 1));
        const ankle = 1 - ramp(t, 0.12, 0.67);
        const depth = width * (jeans ? 4.9 : 4.12);
        return [
          (x * width) / (jeans ? 0.18 : 0.23),
          mix(0.076, belt, t),
          (z + ankle * (jeans ? 0.033 : 0.05)) * depth,
        ];
      },
      tint,
    );
  }
  if (style === "shorts" || style === "skirt") {
    const skirt = style === "skirt";
    const hem = hipY - (skirt ? 0.365 : 0.265);
    const lower = fit(
      model,
      (x, t, z) => {
        const width = mix(hipWidth, waistWidth, ramp(t, 0.73, 1));
        return [
          (x * width) / (skirt ? 0.292 : 0.46),
          mix(hem, belt, t),
          (z * width) / (skirt ? 0.428 : 0.51),
        ];
      },
      tint,
    );
    if (!skirt) {
      // Retain the denim weave and highlights without tinting the folded cuffs blue.
      lower.material.color.set(color);
      lower.material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <map_fragment>",
          `
          vec3 denim=texture2D(map, vMapUv).rgb;
          float luma=dot(denim,vec3(0.2126,0.7152,0.0722));
          diffuseColor.rgb*=clamp(0.23 + luma*2.7,0.26,1.35);
        `,
        );
      };
    }
    return lower;
  }
  const knit = style === "sweater",
    tank = style === "tank",
    polo = style === "polo";
  const hem = hipY - (knit ? 0.115 : 0.071) - ease * 0.45;
  const collar = neck + (polo ? 0.049 : tank ? 0 : 0.021);
  const reach = Math.max(shoulder, hip, waist, chest);
  const torso = Math.max(hip + 0.022, waist + 0.015) + ease;
  const middle = Math.max(waist + ease + 0.036, torso * 0.91);
  const bust = chest + ease + 0.025;
  return fit(
    model,
    (x, t, z) => {
      const w = mix(
        mix(torso, middle, ramp(t, 0.1, 0.41)),
        bust,
        ramp(t, 0.4, 0.68),
      );
      const shoulderWidth = shoulder + ease * 0.57;
      const width = mix(w, shoulderWidth, ramp(t, 0.65, 0.88));
      const reference = polo
        ? 0.24
        : knit
          ? 0.265
          : tank
            ? mix(0.3, 0.33, ramp(t, 0.7, 0.96))
            : 0.27;
      let scale = width / reference;
      if (knit)
        scale = mix(
          scale,
          (reach + 0.082) / 0.4,
          ramp(Math.abs(x), 0.265, 0.35) * (1 - ramp(t, 0.24, 0.64)),
        );
      const depth = mix(
        w * (polo ? 3.95 : 3.35),
        polo ? 0.75 : tank ? 0.69 : 0.6,
        ramp(t, 0.68, 0.96),
      );
      const zOffset = (polo ? 0.012 : tank ? 0.065 : 0.031) * ramp(t, 0.57, 1);
      const cuff = knit
        ? ramp(Math.abs(x), 0.276, 0.34) * (1 - ramp(t, 0.08, 0.31))
        : 0;
      return [
        x * scale,
        mix(hem, collar, t) + (tank ? 0.008 * ramp(t, 0.68, 1) : 0),
        z * depth + zOffset - cuff * 0.017,
      ];
    },
    tint,
  );
}

export function wardrobe(body, outfit, assets) {
  const top = outfit.find((i) =>
    ["polo", "tank", "tee", "sweater"].includes(i.style),
  );
  const bottom = outfit.find((i) => i !== top);
  const head = assets[body.hair];
  const group = mannequin(body, {
    detailedLimbs: !!assets.limbs,
    portrait: !!head,
    shoes: !!assets.shoe,
    top: top && assets[top.style] ? top.style : undefined,
    bottom: bottom && assets[bottom.style] ? bottom.style : undefined,
  });
  if (assets.limbs)
    group.add(limbs(assets.limbs, body, top?.style, bottom?.style));
  if (head) group.add(portrait(head, body));
  if (assets.shoe)
    for (const s of [-1, 1]) group.add(sneaker(assets.shoe, body, s));
  for (const item of outfit)
    group.add(clothing(body, item, assets[item.style]));
  return assets.limbs ? stand(group, body) : group;
}
export function clothing(body, item, model) {
  return model
    ? drape(fittedGarment(model, body, item), item.style, body)
    : garment(body, item.style, item.size, item.color);
}
