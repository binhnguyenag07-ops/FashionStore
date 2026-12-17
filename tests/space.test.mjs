import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { readFile } from "node:fs/promises";
import { photoProvider } from "../dist/apps/api/src/photos.js";
import { startSpaceJob, spaceStatus } from "../dist/apps/api/src/space.js";

test("Space selection never falls back to paid, and only follows verified result URLs", async (t) => {
  process.env.FASHN_API_KEY = "paid-test";
  process.env.AI_PROVIDER = "huggingface";
  process.env.HF_TOKEN = "";
  assert.equal(photoProvider(), null);
  process.env.HF_TOKEN = "fixture";
  assert.equal(photoProvider(), "huggingface");
  const base = "https://fashn-ai-fashn-vton-1-5.hf.space/gradio_api";
  const image = await readFile("apps/web/public/garments/mannequin.png");
  const categories = [];
  let bad = false;
  const calls = t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url === base + "/upload") return Response.json(["/tmp/a", "/tmp/b"]);
    if (url === base + "/call/try_on") {
      categories.push(JSON.parse(init.body).data[2]);
      return Response.json({ event_id: "foo" });
    }
    if (url === base + "/call/try_on/foo") {
      const file = (bad ? "https://example.org" : base) + "/file=/tmp/out";
      return new Response(
        new ReadableStream({
          start(controller) {
            for (const part of [
              "event: heartbeat\r\ndata: null\r\n\r\nevent: com",
              "plete\ndata: " + JSON.stringify([{ url: file }]) + "\n\n",
            ])
              controller.enqueue(new TextEncoder().encode(part));
            controller.close();
          },
        }),
      );
    }
    return new Response(image);
  });
  async function run(id) {
    startSpaceJob(id, "YQ==", [
      { category: "tops", image: "YQ==" },
      { category: "bottoms", image: "Yg==" },
    ]);
    for (let i = 0; i < 500; i++) {
      const state = spaceStatus(id);
      if (state.status === "completed") return state.image;
      await delay(10);
    }
    throw Error("Timed out");
  }
  assert.match(await run("ok"), /^data:image\/jpeg;base64,/);
  assert.deepEqual(categories, ["tops", "bottoms"]);
  bad = true;
  await assert.rejects(run("bad"), /Hugging Face/);
  assert.ok(
    calls.mock.calls.every((c) => c.arguments[0].startsWith(base + "/")),
  );
});
