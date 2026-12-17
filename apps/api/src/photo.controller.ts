import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Req,
  Res,
  NotFoundException,
  HttpException,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { randomUUID } from "node:crypto";
import { account, fail, store } from "./studio";
import { validateOutfit } from "./fitting.controller";
import {
  normalizePhoto,
  productSheet,
  provider,
  tryOnInputs,
  photoProvider,
} from "./photos";
import { startSpaceJob, spaceStatus } from "./space";

@Controller()
export class PhotoController {
  @Get("product-photo/:id/:color")
  async product(
    @Req() req: Request,
    @Res() res: Response,
    @Param("id") id: string,
    @Param("color") color: string,
  ) {
    const image = await store.tx(async (q) => {
      const user = await account(q, req, false);
      const [row] = await q(
        "SELECT f.image FROM product_photos f JOIN products p ON f.product=p.id JOIN shops s ON p.shop=s.id WHERE f.product=$1 AND f.color=$2 AND (p.status='published' OR s.owner=$3 OR $4='admin')",
        [id, "#" + color, user?.id ?? null, user?.role ?? ""],
      );
      return row?.image;
    });
    if (!image) throw new NotFoundException();
    res.type("image/jpeg").send(Buffer.from(image, "base64"));
  }

  @Post("photo-tryon")
  async create(@Req() req: Request, @Body() body: any) {
    if (body?.consent !== true) fail("Cần xác nhận trước khi gửi ảnh.");
    const service = photoProvider();
    if (!service)
      throw new ServiceUnavailableException(
        "Máy chủ chưa bật thử đồ bằng ảnh.",
      );
    if (body.provider !== service)
      fail("Dịch vụ thử đồ đã đổi. Hãy tải lại trang và xác nhận lại.");
    const { user, refs, parts } = await store.tx(async (q) => {
      const user = await account(q, req);
      const [owned] = await q(
        "SELECT id FROM avatars WHERE owner=$1 AND id=$2",
        [user.id, String(body.avatarId ?? "")],
      );
      if (!owned) fail("Hãy lưu avatar của bạn trước.");
      const items = await validateOutfit(q, body.items);
      const refs = [];
      for (const item of [items.top, items.bottom]) {
        if (!item) continue;
        const [row] = await q(
          "SELECT p.style,f.image FROM products p LEFT JOIN product_photos f ON p.id=f.product AND f.color=$1 WHERE p.id=$2",
          [item.color, item.productId],
        );
        refs.push({ style: row.style, image: row.image, color: item.color });
      }
      return {
        user,
        refs,
        parts:
          items.top && items.bottom
            ? "top and bottom"
            : items.top
              ? "top"
              : "bottom",
      };
    });
    const person = await normalizePhoto(body.photo);
    const garments =
      service === "huggingface"
        ? await Promise.all(
            refs.map(async (ref, index) => ({
              category:
                parts === "bottom" || index === 1
                  ? ("bottoms" as const)
                  : ("tops" as const),
              image: await productSheet([ref]),
            })),
          )
        : null;
    const clothes = garments ? null : await productSheet(refs);
    const id = randomUUID();
    // Reserve before sending, serializing concurrent reservations on PostgreSQL too.
    await store.tx(async (q) => {
      if (process.env.DATABASE_URL)
        await q("SELECT pg_advisory_xact_lock(820652)");
      const now = Date.now(),
        limit = Number(process.env.FASHN_DAILY_LIMIT || 5);
      await q("DELETE FROM photo_jobs WHERE created<$1", [now - 86400000]);
      const [row] = await q(
        "SELECT COUNT(*) AS total FROM photo_jobs WHERE created>=$1",
        [Math.floor(now / 86400000) * 86400000],
      );
      if (!Number.isSafeInteger(limit) || Number(row.total) >= limit)
        throw new HttpException("Đã hết lượt thử ảnh trong ngày.", 429);
      await q("INSERT INTO photo_jobs(id,owner,created) VALUES($1,$2,$3)", [
        id,
        user.id,
        now,
      ]);
    });
    if (garments) {
      await store.tx((q) =>
        q("UPDATE photo_jobs SET prediction=$1 WHERE id=$2", ["hf:" + id, id]),
      );
      startSpaceJob(id, person, garments);
      return { id };
    }
    const result = await provider("run", tryOnInputs(person, clothes!, parts));
    if (typeof result.id !== "string" || !/^[\w-]{1,180}$/.test(result.id))
      throw new ServiceUnavailableException("Không có mã xử lý ảnh.");
    await store.tx((q) =>
      q("UPDATE photo_jobs SET prediction=$1 WHERE id=$2", [result.id, id]),
    );
    return { id };
  }

  @Get("photo-tryon/:id")
  async status(@Req() req: Request, @Param("id") id: string) {
    const job = await store.tx(async (q) => {
      const user = await account(q, req);
      return (
        await q(
          "SELECT prediction FROM photo_jobs WHERE owner=$1 AND id=$2 AND created>$3",
          [user.id, id, Date.now() - 3600000],
        )
      )[0];
    });
    if (!job?.prediction)
      throw new NotFoundException("Lượt thử không tồn tại hoặc đã hết hạn.");
    if (job.prediction === "hf:" + id) return spaceStatus(id);
    const result = await provider("status/" + job.prediction);
    if (["starting", "in_queue", "processing"].includes(result.status))
      return { status: "processing" };
    const image = result.output?.[0];
    if (
      result.status !== "completed" ||
      typeof image !== "string" ||
      !/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(image)
    )
      throw new ServiceUnavailableException("Dịch vụ không trả về ảnh hợp lệ.");
    return { status: "completed", image };
  }
}
