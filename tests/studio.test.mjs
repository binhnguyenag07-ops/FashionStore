import test from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
const model = (await import("../dist/packages/domain/model.js")).default;
test("avatar, looks, guest upgrade, catalog publication and ownership across accounts", async (t) => {
  const tmp = await mkdtemp(join(tmpdir(), "nep-test-"));
  const listener = createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const port = listener.address().port;
  await new Promise((r) => listener.close(r));
  const env = {
    ...process.env,
    API_PORT: String(port),
    SQLITE_PATH: join(tmp, "db"),
    DATABASE_URL: process.env.TEST_DATABASE_URL || "",
    COOKIE_SECURE: "false",
    AI_PROVIDER: "fashn",
    HF_TOKEN: "",
    FASHN_API_KEY: "fake-for-tests",
    FASHN_DAILY_LIMIT: "1",
  };
  const server = spawn(
    process.execPath,
    ["--import", "./tests/mock-fashn.mjs", "dist/apps/api/src/main.js"],
    {
      env,
      stdio: ["ignore", "ignore", "pipe"],
    },
  );
  let logs = "";
  server.stderr.on("data", (b) => (logs += b));
  t.after(async () => {
    if (server.exitCode === null) {
      const done = once(server, "exit");
      server.kill();
      await done;
    }
    await rm(tmp, { recursive: true, force: true });
  });
  const base = "http://127.0.0.1:" + port + "/api/";
  let ready = false;
  const deadline = Date.now() + 45000;
  while (server.exitCode === null && Date.now() < deadline && !ready) {
    try {
      ready = (await fetch(base + "health")).ok;
    } catch {
      await delay(200);
    }
  }
  assert.ok(ready, logs);
  function client() {
    let cookie = "";
    return async (path, method = "GET", data = {}, status) => {
      const res = await fetch(base + path, {
        method,
        headers: { Cookie: cookie, "Content-Type": "application/json" },
        body: method === "GET" ? undefined : JSON.stringify(data),
      });
      const set = res.headers.get("set-cookie");
      if (set) cookie = set.split(";")[0];
      const json = await res.json();
      if (status) assert.equal(res.status, status, JSON.stringify(json));
      else assert.ok(res.ok, JSON.stringify(json));
      return json;
    };
  }
  const a = client(),
    b = client();
  const initial = await a("session", "POST");
  await b("session", "POST");
  assert.ok(initial.products.length >= 8);
  assert.equal(initial.avatar, null);
  const first = await a("avatar", "POST", {
    body: model.defaultBody,
    previousVersion: null,
  });
  const items = {
    top: {
      productId: "air-tee",
      size: "M",
      color: model.templates.tee.palette[0],
    },
    bottom: {
      productId: "arc-pants",
      size: "L",
      color: model.templates.trousers.palette[2],
    },
  };
  const photo =
    "data:image/png;base64," +
    (await readFile("apps/web/public/garments/mannequin.png")).toString(
      "base64",
    );
  const trial = {
    photo,
    items,
    avatarId: first.id,
    consent: true,
    provider: "fashn",
  };
  assert.equal(initial.photoProvider, "fashn");
  await a("photo-tryon", "POST", { ...trial, provider: "huggingface" }, 400);
  await a("photo-tryon", "POST", { ...trial, consent: false }, 400);
  await b("photo-tryon", "POST", trial, 400);
  await a(
    "photo-tryon",
    "POST",
    { ...trial, photo: "data:image/png;base64,dGVzdA==" },
    400,
  );
  const job = await a("photo-tryon", "POST", trial);
  await b("photo-tryon/" + job.id, "GET", {}, 404);
  assert.equal((await a("photo-tryon/" + job.id)).status, "processing");
  assert.equal((await a("photo-tryon/" + job.id)).image, photo);
  await a("photo-tryon", "POST", trial, 429);
  const look = await a("looks", "POST", {
    name: "Bộ A",
    version: first.version,
    items,
  });
  await b(
    "looks",
    "POST",
    { name: "Copy", version: first.version, items },
    404,
  );
  await b("looks/" + look.id, "DELETE", {}, 404);
  const swapped = {
    ...items,
    top: {
      productId: "forma-polo",
      size: "S",
      color: model.templates.polo.palette[1],
    },
  };
  await a("looks", "POST", {
    name: "Bộ B",
    version: first.version,
    items: swapped,
  });
  await a(
    "looks",
    "POST",
    { name: "Slot sai", version: first.version, items: { bottom: items.top } },
    400,
  );
  const later = await a("avatar", "POST", {
    body: { ...model.defaultBody, chest: 102 },
    previousVersion: first.version,
  });
  assert.equal(first.id, later.id);
  assert.notEqual(first.version, later.version);
  await a(
    "avatar",
    "POST",
    { body: model.defaultBody, previousVersion: first.version },
    409,
  );
  await a("favorites/air-tee", "POST", { saved: true });
  const email = randomUUID() + "@example.test",
    password = "demo-test-strong";
  await a("register", "POST", { email, password });
  await a("logout", "POST");
  await a("studio", "GET", {}, 401);
  await a("login", "POST", { email, password });
  const restored = await a("studio");
  assert.equal(restored.avatar.version, later.version);
  assert.deepEqual(restored.looks.find((l) => l.id === look.id).items, items);
  assert.equal(
    restored.looks.find((l) => l.id === look.id).avatar.body.chest,
    model.defaultBody.chest,
  );
  assert.ok(restored.favorites.includes("air-tee"));
  await a("shop", "POST", { name: "Nhà " + randomUUID() });
  const listing = {
    colors: [model.templates.polo.palette[1]],
    chart: { S: [85, 90], L: [91, 104] },
    purchaseUrl: "https://example.test/polo",
  };
  const entry = {
    name: "Polo kiểm thử",
    price: 390000,
    style: "polo",
    listing,
  };
  await a(
    "products",
    "POST",
    { ...entry, listing: { ...listing, chart: { S: [85, 90], M: [89, 100] } } },
    400,
  );
  await a(
    "products",
    "POST",
    { ...entry, listing: { ...listing, purchaseUrl: "http://example.test/" } },
    400,
  );
  const product = await a("products", "POST", {
    ...entry,
    photos: { [listing.colors[0]]: photo },
  });
  const productPhoto =
    "product-photo/" + product.id + "/" + listing.colors[0].slice(1);
  await b(productPhoto, "GET", {}, 404);
  assert.ok(!(await b("studio")).products.some((p) => p.id === product.id));
  await b("moderation/" + product.id, "POST", { status: "published" }, 403);
  execFileSync(
    process.execPath,
    ["dist/apps/api/src/main.js", "grant-admin", email],
    { env, stdio: "pipe" },
  );
  await a("moderation/" + product.id, "POST", { status: "published" });
  const published = (await b("studio")).products.find(
    (p) => p.id === product.id,
  );
  assert.deepEqual(published.listing, {
    ...listing,
    photoColors: listing.colors,
  });
  const publicPhoto = await fetch(base + productPhoto);
  assert.ok(publicPhoto.ok);
  assert.equal(publicPhoto.headers.get("content-type"), "image/jpeg");
  assert.equal(model.suggest(first.body, published), "S");
  const saveItem = (size, color, status) =>
    a(
      "looks",
      "POST",
      {
        name: "Test bảng size",
        version: first.version,
        items: { top: { productId: product.id, size, color } },
      },
      status,
    );
  await saveItem("M", listing.colors[0], 400);
  await saveItem("S", model.templates.polo.palette[0], 400);
  await saveItem("S", listing.colors[0], 201);
  await a("looks/" + look.id, "DELETE");
  assert.ok(!(await a("studio")).looks.some((l) => l.id === look.id));
});
