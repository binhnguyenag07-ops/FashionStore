// Loaded only by test child processes. No external network or paid predictions.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import sharp from "sharp";
let polled = false;
globalThis.fetch = async (url, init) => {
  if (process.env.AI_PROVIDER === "huggingface") {
    assert.equal(init.headers.get("Authorization"), "Bearer fake-for-tests");
    const base = "https://fashn-ai-fashn-vton-1-5.hf.space/gradio_api";
    if (url === base + "/upload") {
      assert.equal(init.body.getAll("files").length, 2);
      return Response.json(["/tmp/person.jpg", "/tmp/garment.jpg"]);
    }
    if (url === base + "/call/try_on") {
      const { data } = JSON.parse(init.body);
      assert.equal(data[0].path, "/tmp/person.jpg");
      assert.equal(data[1].meta._type, "gradio.FileData");
      assert.ok(["tops", "bottoms"].includes(data[2]));
      assert.deepEqual(data.slice(3), ["flat-lay", 50, 1.5, 42, true]);
      return Response.json({ event_id: "fixture-job" });
    }
    if (url === base + "/call/try_on/fixture-job") {
      return new Response(
        'event: heartbeat\ndata: null\n\nevent: complete\ndata: [{"path":"/tmp/output.png"}]\n\n',
      );
    }
    assert.equal(url, base + "/file=/tmp/output.png");
    return new Response(readFileSync("apps/web/public/garments/mannequin.png"));
  }
  assert.equal(init.headers.Authorization, "Bearer fake-for-tests");
  if (url === "https://api.fashn.ai/v1/run") {
    const { model_name, inputs } = JSON.parse(init.body);
    assert.equal(model_name, "tryon-max");
    assert.equal(inputs.return_base64, true);
    assert.equal(inputs.generation_mode, "quality");
    assert.equal(inputs.resolution, "2k");
    for (const key of ["model_image", "product_image"]) {
      assert.ok(inputs[key].startsWith("data:image/jpeg;base64,"));
      const meta = await sharp(
        Buffer.from(inputs[key].split(",")[1], "base64"),
      ).metadata();
      assert.equal(meta.format, "jpeg");
      assert.ok(!meta.exif);
    }
    polled = false;
    return Response.json({ id: "fixture-job", error: null });
  }
  assert.equal(url, "https://api.fashn.ai/v1/status/fixture-job");
  if (!polled) {
    polled = true;
    return Response.json({ status: "processing" });
  }
  return Response.json({
    status: "completed",
    output: [
      "data:image/png;base64," +
        readFileSync("apps/web/public/garments/mannequin.png").toString(
          "base64",
        ),
    ],
  });
};
