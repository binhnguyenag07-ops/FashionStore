import * as T from "three";

// Coordinates use metres. Rows describe a horizontal elliptical section [y, half-width, half-depth, z].
function shell(rows, color, { segments = 48, pleats = 0 } = {}) {
  const positions = [],
    indices = [];
  for (const [y, rx, rz, z = 0, x = 0] of rows) {
    for (let i = 0; i < segments; i++) {
      const angle = (i * 2 * Math.PI) / segments,
        fold = 1 + pleats * Math.cos(angle * 16);
      positions.push(
        x + rx * Math.sin(angle) * fold,
        y,
        z + rz * Math.cos(angle) * fold,
      );
    }
  }
  for (let r = 0; r < rows.length - 1; r++)
    for (let i = 0; i < segments; i++) {
      const a = r * segments + i,
        b = r * segments + ((i + 1) % segments);
      indices.push(a, b, a + segments, b, b + segments, a + segments);
    }
  // Caps have their own vertices so their normals do not crease the side seam.
  for (const r of [0, rows.length - 1]) {
    const first = positions.length / 3;
    positions.push(
      ...positions.slice(r * segments * 3, (r + 1) * segments * 3),
    );
    const center = positions.length / 3;
    positions.push(rows[r][4] || 0, rows[r][0], rows[r][3] || 0);
    for (let i = 0; i < segments; i++) {
      const a = first + i,
        b = first + ((i + 1) % segments);
      if (r === 0) indices.push(center, b, a);
      else indices.push(center, a, b);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ color, roughness: 0.84, side: T.DoubleSide }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
function oval(parent, x, y, z, rx, ry, rz, color) {
  const mesh = new T.Mesh(
    new T.SphereGeometry(1, 28, 22),
    new T.MeshStandardMaterial({ color, roughness: 0.82 }),
  );
  mesh.position.set(x, y, z);
  mesh.scale.set(rx, ry, rz);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
function limb(parent, start, end, rings, color) {
  const a = new T.Vector3(...start),
    b = new T.Vector3(...end),
    axis = b.clone().sub(a);
  const mesh = shell(
    rings.map(([t, r, d]) => [t * axis.length(), r, d]),
    color,
  );
  mesh.position.copy(a);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
  parent.add(mesh);
  return mesh;
}
function seam(parent, points, color, r = 0.0013) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  const mesh = new T.Mesh(
    new T.TubeGeometry(curve, 18, r, 5, false),
    new T.MeshStandardMaterial({ color }),
  );
  parent.add(mesh);
}
export function dimensions(b) {
  const neck = b.height / 100 - 0.24 - ((b.neckLength ?? 9) - 9) / 100,
    hipY = Math.min(neck - 0.34, b.inseam / 100 + 0.12),
    span = neck - hipY;
  return {
    hipY,
    waistY: hipY + span * 0.37,
    chestY: hipY + span * 0.72,
    neck,
    hip: b.hips / 558,
    waist: b.waist / 541,
    chest: b.chest / 544,
    shoulder: b.shoulders / 200,
  };
}
function hairstyle(g, y, cut, skin) {
  const hair = "#302723",
    eyes = "#362924";
  oval(g, 0, y + 0.133, -0.021, 0.085, 0.078, 0.092, hair);
  const fringe = oval(g, -0.024, y + 0.159, 0.05, 0.07, 0.034, 0.054, hair);
  fringe.rotation.z = 0.33;
  const side = oval(g, 0.049, y + 0.147, 0.05, 0.043, 0.031, 0.044, hair);
  side.rotation.z = -0.78;
  for (const s of [-1, 1]) {
    oval(g, s * 0.073, y + 0.12, 0.001, 0.011, 0.047, 0.049, hair);
    oval(g, s * 0.03, y + 0.093, 0.081, 0.005, 0.007, 0.004, eyes);
    seam(
      g,
      [
        [s * 0.018, y + 0.108, 0.088],
        [s * 0.034, y + 0.112, 0.08],
        [s * 0.045, y + 0.108, 0.073],
      ],
      hair,
      0.0024,
    );
    if (cut === "bob")
      oval(g, s * 0.076, y + 0.071, -0.019, 0.027, 0.103, 0.075, hair);
  }
  const lip = new T.Color(skin).multiplyScalar(0.42);
  seam(
    g,
    [
      [-0.015, y + 0.036, 0.078],
      [0, y + 0.033, 0.081],
      [0.015, y + 0.036, 0.078],
    ],
    lip,
    0.0018,
  );
  if (cut === "bob") oval(g, 0, y + 0.06, -0.07, 0.09, 0.111, 0.052, hair);
  if (cut === "bun") oval(g, 0, y + 0.166, -0.112, 0.061, 0.062, 0.063, hair);
}
export function mannequin(
  body,
  { portrait, top, bottom, shoes, detailedLimbs } = {},
) {
  const g = new T.Group(),
    { hipY, waistY, chestY, neck, hip, waist, chest, shoulder } =
      dimensions(body),
    skin = body.tone;
  const neckExtension = ((body.neckLength ?? 9) - 9) / 100;
  // Suppress covered skin so it cannot poke through a fitted garment.
  const bareShoulder = !top || top === "tank";
  if (bareShoulder)
    g.add(
      shell(
        [
          ...(!bottom
            ? [
                [hipY - 0.12, hip * 0.68, hip * 0.54],
                [hipY - 0.07, hip * 0.96, hip * 0.66],
                [hipY, hip, hip * 0.67],
              ]
            : []),
          [waistY - 0.055, waist, waist * 0.7],
          [chestY - 0.045, chest, chest * 0.71, 0.009],
          [chestY + 0.015, chest * 0.98, chest * 0.6, 0.001],
          [neck - 0.048, shoulder * 0.96, 0.081],
          [neck - 0.018, shoulder * 0.875, 0.068],
          [neck + 0.004, 0.063, 0.054],
        ],
        top ? skin : "#393936",
      ),
    );
  g.add(
    shell(
      [
        [neck - 0.04, 0.093, 0.063, -0.008],
        [neck - 0.015, 0.072, 0.054, -0.005],
        [neck + 0.004, 0.057, 0.049, -0.004],
        [neck + neckExtension + 0.047, 0.045, 0.044],
        [neck + neckExtension + 0.083, 0.04, 0.038],
      ],
      portrait ? new T.Color(skin).multiplyScalar(0.69) : skin,
    ),
  );
  if (!portrait) {
    const head = shell(
      [
        [0, 0.029, 0.042, 0.016],
        [0.012, 0.05, 0.065, 0.009],
        [0.04, 0.064, 0.075, 0.004],
        [0.075, 0.071, 0.086],
        [0.106, 0.077, 0.09, -0.003],
        [0.139, 0.078, 0.087, -0.005],
        [0.161, 0.071, 0.08, -0.006],
        [0.181, 0.051, 0.058, -0.005],
        [0.189, 0.015, 0.02],
      ],
      skin,
    );
    head.position.y = neck + neckExtension + 0.052;
    g.add(head);
    oval(g, 0, head.position.y + 0.067, 0.086, 0.01, 0.016, 0.01, skin);
    if (body.hair && body.hair !== "none")
      hairstyle(g, head.position.y, body.hair, skin);
    for (const s of [-1, 1]) {
      oval(
        g,
        s * 0.076,
        neck + neckExtension + 0.149,
        -0.005,
        0.013,
        0.024,
        0.016,
        skin,
      );
    }
  }
  const reach = Math.max(shoulder, hip, waist, chest);
  for (const s of [-1, 1]) {
    const x = s * hip * 0.51;
    if (!detailedLimbs) {
      const wristY = hipY - (top === "sweater" ? 0.1 : 0.071);
      const handx = s * (reach + 0.082);
      const elbow = (neck + hipY) / 2 - 0.046;
      // A continuous skin surface from the palm to the shoulder.
      const arm = [
        [wristY - 0.087, 0.013, 0.032, 0.028, handx],
        [wristY - 0.063, 0.017, 0.039, 0.027, handx],
        [wristY - 0.036, 0.019, 0.034, 0.023, handx],
        [wristY, 0.022, 0.026, 0.018, handx],
        [wristY + 0.05, 0.024, 0.029, 0.013, handx],
      ];
      if (top !== "sweater") {
        const mid = s * (reach + 0.049);
        const upper = s * (shoulder - 0.016);
        const span = (neck - hipY) / 0.56;
        arm.push(
          [elbow - 0.115 * span, 0.034, 0.036, 0.001, mid + s * 0.018],
          [elbow - 0.061 * span, 0.041, 0.043, -0.003, mid + s * 0.009],
          [elbow - 0.03 * span, 0.04, 0.041, -0.006, mid + s * 0.004],
          [elbow, 0.038, 0.04, -0.013, mid],
          [elbow + 0.035 * span, 0.041, 0.044, -0.023, mid - s * 0.002],
          [
            elbow + 0.088 * span,
            0.043,
            0.045,
            -0.035,
            mid + s * (bareShoulder ? -0.009 : 0.003),
          ],
          ...(!bareShoulder
            ? [[elbow + 0.135 * span, 0.014, 0.016, -0.037, mid - s * 0.005]]
            : []),
        );
        if (bareShoulder)
          arm.push(
            [neck - 0.13, 0.046, 0.052, 0, upper + s * 0.022],
            [neck - 0.082, 0.053, 0.058, 0, upper + s * 0.009],
            [neck - 0.05, 0.052, 0.057, 0, upper],
            [neck - 0.025, 0.041, 0.041, 0, upper - s * 0.009],
            [neck - 0.012, 0.019, 0.026, 0, upper - s * 0.016],
          );
      }
      g.add(shell(arm, skin));
      for (const [index, length] of [0.064, 0.073, 0.068, 0.054].entries()) {
        const z = 0.056 - index * 0.018;
        const finger = oval(
          g,
          handx - s * 0.006,
          wristY - 0.073 - length / 2,
          z,
          0.009,
          length / 2 + 0.006,
          0.009,
          skin,
        );
        finger.rotation.z = -s * 0.19;
      }
      oval(
        g,
        handx - s * 0.012,
        wristY - 0.061,
        0.063,
        0.012,
        0.038,
        0.012,
        skin,
      ).rotation.x = -0.49;
      if (bottom !== "trousers" && bottom !== "denim") {
        const kneeY = hipY * 0.52,
          kneeX = x * 1.1;
        const thighY = hipY - (bottom ? 0.157 : 0.065);
        const thighX = bottom === "shorts" ? x * 1.29 : x;
        g.add(
          shell(
            [
              [0.077, 0.026, 0.032, -0.004, x * 1.13],
              [0.127, 0.029, 0.034, -0.004, x * 1.13],
              [kneeY * 0.49, 0.036, 0.041, -0.007, x * 1.12],
              [kneeY * 0.68, 0.05, 0.055, -0.008, x * 1.11],
              [kneeY * 0.79, 0.054, 0.06, -0.005, kneeX],
              [kneeY * 0.9, 0.049, 0.054, 0.005, kneeX],
              [kneeY, 0.049, 0.055, 0.012, kneeX],
              [kneeY + 0.045, 0.055, 0.063, 0.007, kneeX],
              [
                T.MathUtils.lerp(kneeY, thighY, 0.65),
                hip * 0.417,
                hip * 0.47,
                0.001,
                T.MathUtils.lerp(kneeX, thighX, 0.65),
              ],
              [
                T.MathUtils.lerp(kneeY, thighY, 0.83),
                hip * 0.423,
                hip * 0.49,
                0,
                thighX,
              ],
              [thighY, hip * 0.347, hip * 0.44, 0, thighX],
            ],
            skin,
          ),
        );
      }
    }
    if (shoes) continue;
    const shoe = shell(
      [
        [0.02, 0.045, 0.112, 0.044],
        [0.031, 0.047, 0.113, 0.044],
        [0.05, 0.045, 0.11, 0.041],
        [0.075, 0.04, 0.08, 0.022],
        [0.101, 0.035, 0.043, -0.004],
      ],
      "#ded8ca",
    );
    shoe.position.x = x * 1.13;
    shoe.scale.z = (body.footLength ?? 23) / 23;
    g.add(shoe);
    const sole = shell(
      [
        [0.013, 0.046, 0.114, 0.044],
        [0.025, 0.048, 0.115, 0.044],
      ],
      "#aaa59a",
    );
    sole.position.x = x * 1.13;
    sole.scale.z = shoe.scale.z;
    g.add(sole);
  }
  // A permanent base layer is visible when clothing slots are empty.
  if (!bottom)
    g.add(
      shell(
        [
          [hipY - 0.102, hip * 0.88, 0.109],
          [hipY - 0.044, hip * 1.024, hip * 0.695],
          [hipY + 0.045, hip * 0.97, hip * 0.68],
        ],
        "#82756b",
      ),
    );
  return g;
}
export function garment(body, style, size, color) {
  const g = new T.Group(),
    { hipY, waistY, chestY, neck, hip, waist, chest, shoulder } =
      dimensions(body);
  const ease = { S: 0.01, M: 0.017, L: 0.025, XL: 0.035 }[size] ?? 0.017;
  const dark = new T.Color(color).multiplyScalar(0.67),
    light = new T.Color(color).lerp(new T.Color("#ffffff"), 0.13);
  if (["tee", "polo", "sweater", "tank"].includes(style)) {
    const knit = style === "sweater",
      tank = style === "tank",
      polo = style === "polo";
    const hem = hipY - (knit ? 0.026 : 0.045) - ease * 0.45;
    const h = hip + ease + 0.018,
      c = chest + ease + 0.008,
      w = Math.max(waist + ease * 1.2, h * 0.91);
    const rows = [
      [hem, h, h * 0.72],
      [hem + 0.023, h * 1.006, h * 0.734],
      [hipY + 0.014, h * 1.01, h * 0.74],
      [waistY, w, w * 0.72],
      [chestY - 0.043, c, c * 0.73, 0.01],
      [chestY + 0.008, c * 1.035, c * 0.71, 0.009],
      [neck - 0.065, tank ? shoulder * 0.82 : shoulder + 0.005, 0.111],
      [neck - 0.035, tank ? shoulder * 0.71 : shoulder, 0.098],
      [neck - 0.012, tank ? shoulder * 0.56 : shoulder * 0.82, 0.08],
      [neck + 0.001, 0.071, 0.063],
    ];
    g.add(shell(rows, color, { pleats: knit ? 0.013 : 0.004, segments: 96 }));
    g.add(
      shell(
        [
          [hem - 0.001, h * 1.008, h * 0.73],
          [hem + (knit ? 0.029 : 0.007), h * 1.014, h * 0.737],
        ],
        knit ? dark : color,
      ),
    );
    g.add(
      shell(
        [
          [neck - 0.009, 0.085, 0.073],
          [neck + 0.001, 0.077, 0.069],
          [neck + (knit ? 0.029 : 0.009), 0.069, 0.059],
        ],
        knit ? dark : light,
      ),
    );
    if (!tank)
      for (const s of [-1, 1]) {
        const endY = knit ? hipY - 0.086 : chestY - 0.073;
        const start = [s * (shoulder - 0.048), neck + 0.001, 0],
          end = [
            s * (Math.max(shoulder, hip, waist, chest) + (knit ? 0.09 : 0.045)),
            endY,
            knit ? 0.02 : 0,
          ];
        limb(
          g,
          start,
          end,
          [
            [0, 0.009, 0.012],
            [0.035, 0.038, 0.045],
            [0.104, 0.058 + ease * 0.5, 0.06 + ease * 0.35],
            [0.2, 0.066 + ease * 0.45, 0.066 + ease * 0.35],
            [0.4, 0.061 + ease * 0.45, 0.065 + ease * 0.35],
            [
              1,
              (knit ? 0.032 : 0.051) + ease * 0.5,
              (knit ? 0.032 : 0.054) + ease * 0.5,
            ],
          ],
          color,
        );
        limb(
          g,
          start,
          end,
          [
            [
              0.94,
              (knit ? 0.035 : 0.052) + ease * 0.5,
              (knit ? 0.036 : 0.056) + ease * 0.5,
            ],
            [
              1,
              (knit ? 0.031 : 0.051) + ease * 0.5,
              (knit ? 0.032 : 0.055) + ease * 0.5,
            ],
          ],
          knit || polo ? dark : light,
        );
      }
    if (polo) {
      g.add(
        shell(
          [
            [neck - 0.039, 0.103, 0.088],
            [neck - 0.009, 0.087, 0.077],
            [neck + 0.02, 0.071, 0.064],
          ],
          dark,
        ),
      );
      for (const s of [-1, 1]) {
        const flap = new T.BufferGeometry();
        flap.setAttribute(
          "position",
          new T.Float32BufferAttribute(
            [
              s * 0.002,
              neck + 0.008,
              0.067,
              s * 0.077,
              neck + 0.003,
              0.037,
              s * 0.061,
              neck - 0.076,
              0.119,
              s * 0.014,
              neck - 0.027,
              0.102,
            ],
            3,
          ),
        );
        flap.setIndex([0, 1, 2, 0, 2, 3]);
        flap.computeVertexNormals();
        g.add(
          new T.Mesh(
            flap,
            new T.MeshStandardMaterial({ color: dark, side: T.DoubleSide }),
          ),
        );
      }
      seam(
        g,
        [
          [0, neck - 0.023, 0.083],
          [0, neck - 0.07, 0.116],
          [0, neck - 0.12, c * 0.72 + 0.012],
        ],
        dark,
        0.005,
      );
      for (let i = 0; i < 2; i++)
        oval(
          g,
          0,
          neck - 0.052 - i * 0.039,
          i === 0 ? 0.109 : c * 0.72 + 0.013,
          0.004,
          0.004,
          0.003,
          "#e9e4d4",
        );
    }
  } else {
    const skirt = style === "skirt",
      short = style === "shorts",
      jean = style === "denim",
      top = waistY - 0.034;
    const h = hip + ease * 0.72,
      w = waist + ease * 0.64;
    if (skirt) {
      g.add(
        shell(
          [
            [hipY - 0.38, h * 1.45, h * 0.99],
            [hipY - 0.364, h * 1.45, h * 0.99],
            [hipY - 0.1, h * 1.12, h * 0.81],
            [hipY, h * 1.04, h * 0.71],
            [top, w, w * 0.74],
          ],
          color,
          { pleats: 0.035 },
        ),
      );
    } else {
      const end = short ? hipY - 0.285 : 0.102;
      for (const s of [-1, 1]) {
        const x = s * hip * 0.51;
        const rows = [
          [end, short ? h * 0.54 : h * 0.44, short ? h * 0.575 : h * 0.47],
          [
            end + 0.021,
            short ? h * 0.545 : h * 0.445,
            short ? h * 0.58 : h * 0.47,
          ],
          [short ? end + 0.07 : hipY * 0.5, h * 0.51, h * 0.55],
          [hipY - 0.18, h * 0.545, h * 0.64],
          [hipY - 0.09, h * 0.57, h * 0.704],
          [hipY - 0.055, h * 0.54, h * 0.69],
        ];
        const leg = shell(rows, color);
        leg.position.x = x;
        g.add(leg);
        seam(
          g,
          rows.map(([y, rx, rz]) => [x + s * rx * 0.96, y, rz * 0.25]),
          jean ? light : dark,
          0.0016,
        );
      }
      g.add(
        shell(
          [
            [hipY - 0.128, h * 0.72, h * 0.57],
            [hipY - 0.102, h * 0.94, h * 0.69],
            [hipY - 0.073, h * 1.02, h * 0.726],
            [hipY, h * 1.03, h * 0.73],
            [top - 0.03, w * 1.04, w * 0.77],
            [top, w, w * 0.75],
          ],
          color,
        ),
      );
      for (const s of [-1, 1])
        seam(
          g,
          [
            [s * w * 0.6, top - 0.02, w * 0.62],
            [s * h * 0.77, top - 0.065, h * 0.53],
            [s * h * 0.96, hipY + 0.025, h * 0.27],
          ],
          dark,
          0.002,
        );
      seam(
        g,
        [
          [0.012, top, w * 0.756],
          [0.014, hipY + 0.055, h * 0.714],
          [0, hipY - 0.031, h * 0.713],
        ],
        dark,
      );
    }
    g.add(
      shell(
        [
          [top - 0.026, w * 1.045, w * 0.785],
          [top + 0.003, w * 1.012, w * 0.763],
        ],
        dark,
      ),
    );
  }
  return g;
}
export function dispose(group) {
  group.traverse((o) => {
    o.geometry?.dispose();
    if (o.material) o.material.dispose();
  });
}
