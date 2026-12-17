import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { mkdirSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
const require = createRequire(import.meta.url);
const executablePath =
  process.env.BROWSER_PATH ||
  [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/chromium",
    "/usr/bin/google-chrome",
  ].find(existsSync);
if (!executablePath)
  throw Error("Set BROWSER_PATH to a Chromium browser executable.");
const tmp = mkdtempSync(join(tmpdir(), "nep-ui-"));
const children = [];
const base = process.env.STUDIO_URL || "http://127.0.0.1:3417";
let browser;
try {
  if (!process.env.STUDIO_URL) {
    const env = {
      ...process.env,
      SQLITE_PATH: join(tmp, "studio.sqlite"),
      DATABASE_URL: "",
      API_PORT: "4517",
      INTERNAL_API_URL: "http://127.0.0.1:4517",
      COOKIE_SECURE: "false",
      AI_PROVIDER: "huggingface",
      HF_TOKEN: "fake-for-tests",
      FASHN_API_KEY: "",
      FASHN_DAILY_LIMIT: "3",
      NEXT_TELEMETRY_DISABLED: "1",
    };
    children.push(
      spawn(
        process.execPath,
        ["--import", "./tests/mock-fashn.mjs", "dist/apps/api/src/main.js"],
        {
          env,
          stdio: "inherit",
        },
      ),
      spawn(
        process.execPath,
        [
          require.resolve("next/dist/bin/next"),
          "dev",
          "apps/web",
          "--webpack",
          "-H",
          "127.0.0.1",
          "-p",
          "3417",
        ],
        { env, stdio: "inherit" },
      ),
    );
  }
  let ready = false;
  for (let i = 0; i < 200 && !ready; i++) {
    try {
      ready = (await fetch(base + "/api/health")).ok;
    } catch {
      await delay(300);
    }
  }
  assert.ok(ready, "Local API unavailable");
  browser = await chromium.launch({
    executablePath,
    headless: true,
    args: [
      "--no-proxy-server",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
  });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  await page.goto(base, { timeout: 90000 });
  await page.getByRole("button", { name: "Tạo avatar", exact: true }).waitFor();
  await page
    .locator(".example-stage .portrait")
    .evaluate((img) => img.decode());
  mkdirSync("test-results", { recursive: true });
  await page.screenshot({ path: "test-results/photo-desktop.png" });
  if (!process.env.STUDIO_URL) {
    const sample = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    sample.on("pageerror", (e) => errors.push(e.message));
    await sample.goto(base);
    await sample
      .locator(".example-stage .portrait")
      .evaluate((img) => img.decode());
    await sample.screenshot({ path: "test-results/photo-mobile.png" });
    await sample
      .getByRole("button", { name: "Tải ảnh toàn thân của bạn" })
      .click();
    await sample
      .getByLabel("Chọn ảnh toàn thân")
      .setInputFiles("apps/web/public/example.png");
    await sample.getByLabel(/Ghi nhớ ảnh/).check();
    await sample.getByRole("button", { name: "Lưu ảnh và số đo" }).click();
    await sample.getByRole("button", { name: "Thử bộ này trên ảnh" }).waitFor();
    await sample.reload();
    await sample.getByRole("button", { name: "Thử bộ này trên ảnh" }).click();
    await sample.getByText(/Space công khai của FASHN/).waitFor();
    await sample
      .getByRole("button", { name: "Đồng ý gửi ảnh và tạo ảnh thử" })
      .click();
    await sample.getByRole("button", { name: "Ảnh gốc", exact: true }).click();
    await sample.getByRole("button", { name: "Sau khi thử" }).click();
    await sample
      .getByRole("button", { name: "Thử Áo thun Air Cotton", exact: true })
      .click();
    await sample.getByRole("button", { name: "Chọn để thử trên ảnh" }).click();
    await sample.getByRole("button", { name: "Thử bộ này trên ảnh" }).waitFor();
    assert.equal(await sample.locator(".compare").count(), 0);
    await sample.getByRole("button", { name: "Xóa ảnh", exact: true }).click();
    await sample.getByRole("button", { name: "Xóa ảnh khỏi máy" }).click();
    await sample.locator(".example-stage").waitFor();
    await sample.reload();
    await sample.getByRole("button", { name: "Chỉnh avatar" }).waitFor();
    await sample.locator(".example-stage").waitFor();
    await sample.close();
    console.log(
      "Local photo persistence, confirmation, mocked render, compare, swap and deletion passed.",
    );
  }
  await page.getByRole("button", { name: "Avatar 3D", exact: true }).click();
  async function waitForModels(area = ".stage") {
    await page
      .locator(area + ' canvas[data-models="ready"][data-light="studio"]')
      .waitFor({ timeout: 60000 });
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
  }
  await waitForModels();
  await page.waitForFunction(() =>
    [...document.querySelectorAll(".card img")].every(
      (img) => img.complete && img.naturalWidth > 0,
    ),
  );
  await page
    .locator(".stage canvas")
    .evaluate((c) => c.getContext("webgl2").finish());
  mkdirSync("test-results", { recursive: true });
  await page.screenshot({ path: "test-results/desktop.png" });
  await page.getByRole("button", { name: "Phóng to phòng thử" }).click();
  await page.getByRole("button", { name: "Xoay phải" }).click();
  await waitForModels();
  await page
    .locator(".stage:visible")
    .screenshot({ path: "test-results/detail.png" });
  await page.getByRole("button", { name: "Góc nhìn ban đầu" }).click();
  await page.getByRole("button", { name: "Thu nhỏ", exact: true }).click();
  await page
    .getByRole("button", { name: "Thử Polo Forma", exact: true })
    .click();
  await page.getByRole("button", { name: "Thử trên avatar" }).click();
  await waitForModels(".mini-stage");
  for (const hair of ["bob", "bun", "short"]) {
    await page.locator("dialog select").first().selectOption(hair);
    await waitForModels(".mini-stage");
  }
  await page
    .getByText("Tạo dáng người từ ảnh toàn thân", { exact: true })
    .click();
  await page
    .getByLabel("Chọn ảnh toàn thân")
    .setInputFiles("apps/web/public/garments/mannequin.png");
  const board = page.locator(".photo-board");
  await board.locator("img").evaluate((img) => img.decode());
  await page.getByRole("button", { name: "Ước lượng tự động" }).click();
  await page.getByRole("button", { name: "Dùng số đo ước lượng" }).waitFor();
  const rect = await board.boundingBox();
  for (const [x, y] of [
    [0.5, 0.08],
    [0.5, 0.88],
    [0.41, 0.24],
    [0.59, 0.24],
  ]) {
    await board.click({ position: { x: rect.width * x, y: rect.height * y } });
  }
  await page.getByRole("button", { name: /^Áp dụng/ }).click();
  await page.getByRole("button", { name: "Lưu avatar và thử đồ" }).click();
  await page.locator(".worn-info").filter({ hasText: "Polo Forma" }).waitFor();
  await page
    .getByRole("button", { name: "Thử Áo thun Air Cotton", exact: true })
    .click();
  await page.getByRole("button", { name: "Thử trên avatar" }).click();
  await page.locator(".worn-info").filter({ hasText: "Air Cotton" }).waitFor();
  await page.getByRole("button", { name: "Lưu bộ phối", exact: true }).click();
  await page.getByLabel("Tên bộ phối").fill("Studio review");
  await page
    .locator("dialog")
    .getByRole("button", { name: "Lưu bộ phối", exact: true })
    .click();
  await page.getByRole("button", { name: /^Studio review/ }).waitFor();
  await page.reload();
  await page.getByRole("button", { name: "Bộ phối", exact: true }).click();
  await page.getByRole("button", { name: /^Studio review/ }).click();
  await page
    .getByRole("button", { name: "Chỉnh avatar", exact: true })
    .waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Avatar 3D", exact: true }).click();
  await waitForModels();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.screenshot({ path: "test-results/mobile.png" });
  await page.getByRole("button", { name: "Tài khoản" }).click();
  await page.getByLabel("Email").fill("test-" + Date.now() + "@example.test");
  await page.getByLabel("Mật khẩu").fill("studio_test_password");
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();
  await page.getByRole("button", { name: "Gian hàng", exact: true }).click();
  await page.getByLabel("Tên thương hiệu").fill("Demo " + Date.now());
  await page.getByRole("button", { name: "Tạo gian hàng" }).click();
  await page.getByLabel("Tên sản phẩm").fill("Áo thử nghiệm");
  await page.getByLabel("Giá bán").fill("220000");
  await page.getByLabel("Màu bán 1").uncheck();
  await page.getByRole("checkbox", { name: "XL", exact: true }).uncheck();
  await page.getByRole("button", { name: "Gửi duyệt sản phẩm" }).click();
  await page.getByText("Chờ duyệt", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Desktop and mobile fitting, avatar persistence and outfit round trip passed.",
  );
} finally {
  await browser?.close();
  await Promise.all(
    children.map(async (child) => {
      if (child.exitCode === null) {
        const done = once(child, "exit");
        child.kill();
        await done;
      }
    }),
  );
  rmSync(tmp, { recursive: true, force: true });
}
