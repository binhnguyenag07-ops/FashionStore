// Render catalog PNGs offline using the same fitted meshes as the interactive room.
import { chromium } from "playwright-core";
import { existsSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
const templates = JSON.parse(readFileSync("packages/domain/templates.json"));
const dir = "apps/web/public/garments";
mkdirSync(dir, { recursive: true });
const executablePath =
  process.env.BROWSER_PATH ||
  [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/chromium",
    "/usr/bin/google-chrome",
  ].find(existsSync);
if (!executablePath) throw Error("Set BROWSER_PATH to Chromium or Chrome.");
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: [
    "--no-proxy-server",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});
try {
  const page = await browser.newPage();
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://catalog.test") return route.abort();
    const file = url.pathname.slice(1);
    if (!file)
      return route.fulfill({
        contentType: "text/html",
        body: '<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/":"/node_modules/three/"}}</script>',
      });
    if (file.startsWith("models/"))
      return route.fulfill({
        path: "apps/web/public/" + file,
        contentType: "model/gltf-binary",
      });
    if (
      file.startsWith("node_modules/three/") ||
      file.startsWith("packages/scene/")
    )
      return route.fulfill({ path: file, contentType: "text/javascript" });
    return route.abort();
  });
  await page.goto("http://catalog.test/");
  await page.exposeFunction("savePreview", (name, url) => {
    if (!/^[a-z]+(-[0-2])?$/.test(name)) throw Error("Invalid preview name");
    writeFileSync(
      dir + "/" + name + ".png",
      Buffer.from(url.split(",")[1], "base64"),
    );
  });
  await page.evaluate(async (templates) => {
    const T = await import("three");
    const { clothing, loadModel, wardrobe } =
      await import("/packages/scene/fitted.mjs");
    const { dispose } = await import("/packages/scene/mannequin.mjs");
    const body = {
      height: 170,
      shoulders: 41,
      inseam: 78,
      neckLength: 9,
      footLength: 23,
      tone: "#e4bfa2",
      chest: 90,
      waist: 74,
      hips: 94,
      hair: "short",
    };
    const r = new T.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    r.setSize(570, 510);
    const scene = new T.Scene();
    const key = new T.DirectionalLight(0xfffcf5, 2.3);
    key.position.set(-3, 4, 4);
    const rim = new T.DirectionalLight(0xffffff, 1.45);
    rim.position.set(3, 3, -3);
    scene.add(key, rim, new T.HemisphereLight(0xfff9f5, 0xd8cabc, 1.48));
    async function draw(object, name, angle = -0.23) {
      object.rotation.set(0.04, angle, 0);
      scene.add(object);
      const box = new T.Box3().setFromObject(object, true);
      const center = box.getCenter(new T.Vector3()),
        span = box.getSize(new T.Vector3());
      const h = Math.max(span.y / 0.83, span.x / 0.86) / 2,
        w = (h * 570) / 510;
      const camera = new T.OrthographicCamera(-w, w, h, -h, 0.05, 10);
      camera.position.copy(center);
      camera.position.z += 3;
      r.render(scene, camera);
      await window.savePreview(name, r.domElement.toDataURL());
      scene.remove(object);
      dispose(object);
    }
    const assets = {};
    for (const [style, info] of Object.entries(templates)) {
      assets[style] = await loadModel(style);
      for (const [i, color] of info.palette.entries()) {
        await draw(
          clothing(body, { style, size: "M", color }, assets[style]),
          style + "-" + i,
        );
      }
    }
    assets.shoe = await loadModel("shoe");
    assets.limbs = await loadModel("limbs");
    assets.short = await loadModel("short");
    await draw(
      wardrobe(
        body,
        [
          { style: "polo", size: "M", color: templates.polo.palette[2] },
          {
            style: "trousers",
            size: "M",
            color: templates.trousers.palette[1],
          },
        ],
        assets,
      ),
      "mannequin",
      0,
    );
    r.dispose();
  }, templates);
} finally {
  await browser.close();
}
