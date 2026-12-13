import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three";
import domain from "../dist/packages/domain/model.js";
import { clothing, wardrobe } from "../packages/scene/fitted.mjs";
import { dispose } from "../packages/scene/mannequin.mjs";

const { defaultBody, templates, haircuts } = domain;
test("all wardrobe assets ship as self-contained binary glTF with material maps", () => {
  for (const name of [
    "shoe",
    "limbs",
    ...Object.keys(templates),
    ...Object.keys(haircuts).filter((h) => h !== "none"),
  ]) {
    const data = readFileSync("apps/web/public/models/" + name + ".glb");
    assert.equal(data.toString("ascii", 0, 4), "glTF", name);
    assert.equal(data.readUInt32LE(8), data.length, name);
    const gltf = JSON.parse(
      data.toString("utf8", 20, 20 + data.readUInt32LE(12)),
    );
    assert.equal(gltf.meshes.length, 1, name);
    assert.equal(gltf.meshes[0].primitives.length, 1, name);
    assert.ok(
      gltf.images.every((img) => img.bufferView !== undefined),
      name,
    );
    assert.ok(gltf.materials[0].pbrMetallicRoughness.baseColorTexture, name);
    assert.ok(gltf.materials[0].normalTexture, name);
  }
});
test("size and body changes leave shared geometry and previous outfits untouched", () => {
  const geometry = new T.BoxGeometry(0.5, 1, 0.4, 2, 12, 2);
  geometry.computeBoundingBox();
  const model = new T.Mesh(geometry, new T.MeshStandardMaterial());
  const original = geometry.attributes.position.array.slice();
  for (const [style, template] of Object.entries(templates)) {
    const item = { style, color: template.palette[0], size: "S" };
    const small = clothing(defaultBody, item, model);
    const saved = small.geometry.attributes.position.array.slice();
    const large = clothing(defaultBody, { ...item, size: "XL" }, model);
    const width = (mesh) =>
      mesh.geometry.boundingBox.getSize(new T.Vector3()).x;
    assert.ok(width(large) > width(small), style);
    assert.deepEqual(geometry.attributes.position.array, original);
    assert.deepEqual(small.geometry.attributes.position.array, saved);
    assert.notEqual(small.material, model.material);
    dispose(small);
    dispose(large);
  }
  const outfit = [
    { style: "polo", size: "M", color: "#888888" },
    { style: "trousers", size: "M", color: "#aaaaaa" },
  ];
  for (const assets of [
    {},
    { short: model, shoe: model, polo: model, trousers: model },
  ]) {
    for (const body of [
      defaultBody,
      { ...defaultBody, height: 150, inseam: 80 },
      { ...defaultBody, height: 195, inseam: 65 },
    ]) {
      const figure = wardrobe(body, outfit, assets);
      const bounds = new T.Box3().setFromObject(figure, true);
      assert.ok(Math.abs(bounds.max.y - body.height / 100) < 0.04);
      assert.ok(Math.abs(bounds.min.y) < 0.02);
      dispose(figure);
    }
  }
  dispose(model);
});
