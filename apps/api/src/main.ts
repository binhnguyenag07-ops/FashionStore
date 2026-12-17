import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { Module } from "@nestjs/common";
import type { Request, Response } from "express";
import { store } from "./studio";
import { AccountsController } from "./accounts.controller";
import { FittingController } from "./fitting.controller";
import { BrandsController } from "./brands.controller";
import { PhotoController } from "./photo.controller";
import { json } from "express";
@Module({
  controllers: [
    AccountsController,
    FittingController,
    BrandsController,
    PhotoController,
  ],
})
class App {}
async function main() {
  await store.init();
  if (process.argv[2] === "grant-admin") {
    const rows = await store.tx((q) =>
      q("UPDATE accounts SET role='admin' WHERE email=$1 RETURNING id", [
        (process.argv[3] || "").toLowerCase(),
      ]),
    );
    if (!rows.length) throw Error("Đăng ký tài khoản trước khi cấp quyền.");
    await store.close();
    return;
  }
  const app = await NestFactory.create(App, {
    logger: ["error", "warn"],
    bodyParser: false,
  });
  app.setGlobalPrefix("api");
  const throttle = new Map<string, { count: number; until: number }>();
  app.use((r: Request, res: Response, next: () => void) => {
    res.setHeader("Cache-Control", "no-store");
    if (!["GET", "HEAD", "OPTIONS"].includes(r.method)) {
      if (
        r.headers["sec-fetch-site"] === "cross-site" ||
        !r.is("application/json")
      )
        return res.status(403).json({ message: "Yêu cầu không hợp lệ." });
      if (["/api/login", "/api/register"].includes(r.path)) {
        const now = Date.now();
        for (const [key, v] of throttle)
          if (v.until < now) throttle.delete(key);
        const key = r.socket.remoteAddress || "local",
          v = throttle.get(key) || { count: 0, until: now + 60000 };
        v.count++;
        throttle.set(key, v);
        if (v.count > 60)
          return res.status(429).json({ message: "Thử lại sau một phút." });
      }
    }
    next();
  });
  app.use(["/api/photo-tryon", "/api/products"], json({ limit: "8mb" }));
  app.use(json({ limit: "100kb" }));
  await app.listen(
    Number(process.env.API_PORT || 4100),
    process.env.API_HOST || "127.0.0.1",
  );
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
