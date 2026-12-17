import {
  Controller,
  Post,
  Req,
  Param,
  Body as Payload,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import type { Request } from "express";
import { randomUUID } from "node:crypto";
import {
  templates,
  sizes,
  type Listing,
  type Style,
} from "../../../packages/domain/model";
import { store, nameOf, account, fail } from "./studio";
import { normalizePhoto } from "./photos";
function readListing(input: Listing, style: Style): Listing {
  if (
    !input ||
    !Array.isArray(input.colors) ||
    !input.colors.length ||
    input.colors.some((c) => !templates[style].palette.includes(c))
  )
    fail("Chọn ít nhất một màu của mẫu 3D.");
  const chart: Listing["chart"] = {};
  let last = 0;
  for (const size of sizes) {
    const pair = input.chart?.[size];
    if (pair === undefined) continue;
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      !pair.every(Number.isInteger) ||
      pair[0] < 40 ||
      pair[1] > 180 ||
      pair[0] > pair[1] ||
      pair[0] <= last
    )
      fail("Nhập khoảng số đo tăng dần, từ 40 đến 180 cm, không chồng lấn.");
    last = pair[1];
    chart[size] = pair;
  }
  if (!last) fail("Chọn ít nhất một kích cỡ.");
  const result: Listing = { chart, colors: [...new Set(input.colors)] };
  if (input.purchaseUrl) {
    if (
      typeof input.purchaseUrl !== "string" ||
      input.purchaseUrl.length > 1500 ||
      !URL.canParse(input.purchaseUrl)
    )
      fail("Kiểm tra đường dẫn sản phẩm.");
    const url = new URL(input.purchaseUrl);
    if (url.protocol !== "https:" || url.username || url.password)
      fail("Dùng liên kết HTTPS đến trang bán hàng.");
    result.purchaseUrl = url.href;
  }
  return result;
}
@Controller()
export class BrandsController {
  @Post("shop") createShop(@Req() r: Request, @Payload() b: any) {
    const name = nameOf(b?.name, 50);
    return store.tx(async (q) => {
      const u = await account(q, r);
      if (!u.email)
        throw new ForbiddenException("Đăng ký tài khoản để mở gian hàng.");
      const created = await q(
        "INSERT INTO shops(id,name,owner) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id",
        [randomUUID(), name, u.id],
      );
      if (!created.length)
        throw new ConflictException("Tên đã có hoặc bạn đã sở hữu gian hàng.");
      return created[0];
    });
  }
  @Post("products") async createProduct(@Req() r: Request, @Payload() b: any) {
    const name = nameOf(b?.name),
      style = b?.style,
      price = b?.price;
    if (
      typeof style !== "string" ||
      !Object.hasOwn(templates, style) ||
      !Number.isInteger(price) ||
      price < 1 ||
      price > 1000000000
    )
      fail("Kiểm tra mẫu 3D và giá.");
    const listing =
      b.listing === undefined ? null : readListing(b.listing, style as Style);
    const photos: Record<string, string> = {};
    if (listing && b.photos) {
      await store.tx(async (q) => {
        const u = await account(q, r);
        if (!(await q("SELECT id FROM shops WHERE owner=$1", [u.id])).length)
          throw new ForbiddenException();
      });
      for (const color of listing.colors) {
        if (b.photos[color])
          photos[color] = await normalizePhoto(b.photos[color], 1600);
      }
      if (Object.keys(photos).length) listing.photoColors = Object.keys(photos);
    }
    return store.tx(async (q) => {
      const user = await account(q, r);
      const [shop] = await q("SELECT id FROM shops WHERE owner=$1", [user.id]);
      if (!shop) throw new ForbiddenException("Hãy tạo gian hàng trước.");
      const id = randomUUID();
      await q(
        "INSERT INTO products(id,shop,name,style,price,status) VALUES($1,$2,$3,$4,$5,'pending')",
        [id, shop.id, name, style, price],
      );
      if (listing)
        await q("INSERT INTO listings(product,details) VALUES($1,$2)", [
          id,
          JSON.stringify(listing),
        ]);
      for (const [color, image] of Object.entries(photos))
        await q(
          "INSERT INTO product_photos(product,color,image) VALUES($1,$2,$3)",
          [id, color, image],
        );
      return { id };
    });
  }
  @Post("moderation/:id") moderate(
    @Req() r: Request,
    @Param("id") id: string,
    @Payload() b: any,
  ) {
    return store.tx(async (q) => {
      if ((await account(q, r)).role !== "admin")
        throw new ForbiddenException();
      if (!["published", "rejected"].includes(b?.status))
        fail("Trạng thái chưa hợp lệ.");
      const rows = await q(
        "UPDATE products SET status=$1 WHERE id=$2 AND status='pending' RETURNING id",
        [b.status, id],
      );
      if (!rows.length) throw new ConflictException("Sản phẩm đã được xử lý.");
      return rows[0];
    });
  }
}
