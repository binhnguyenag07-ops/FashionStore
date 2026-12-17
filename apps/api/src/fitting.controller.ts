import type { Query } from "./db";
import {
  Controller,
  Post,
  Delete,
  Req,
  Param,
  Body as Payload,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import type { Request } from "express";
import { randomUUID } from "node:crypto";
import {
  sizes,
  slotOf,
  optionsFor,
  type Slot,
  type Item,
} from "../../../packages/domain/model";
import {
  store,
  account,
  bodyOf,
  avatarSql,
  nameOf,
  fail,
  productsSql,
  productRow,
} from "./studio";
@Controller()
export class FittingController {
  @Post("avatar") saveAvatar(@Req() r: Request, @Payload() b: any) {
    const body = bodyOf(b?.body);
    return store.tx(async (q) => {
      const user = await account(q, r);
      const [prev] = await q("SELECT * FROM avatars WHERE owner=$1", [user.id]);
      if ((prev?.current_version ?? null) !== b.previousVersion)
        throw new ConflictException("Avatar đã thay đổi. Hãy tải lại trang.");
      const id = prev?.id || randomUUID(),
        version = randomUUID();
      if (!prev) {
        const inserted = await q(
          "INSERT INTO avatars(id,owner,current_version) VALUES($1,$2,$3) ON CONFLICT(owner) DO NOTHING RETURNING id",
          [id, user.id, version],
        );
        if (!inserted.length)
          throw new ConflictException("Avatar đã được tạo ở tab khác.");
      } else {
        const changed = await q(
          "UPDATE avatars SET current_version=$1 WHERE id=$2 AND current_version=$3 RETURNING id",
          [version, id, prev.current_version],
        );
        if (!changed.length)
          throw new ConflictException("Avatar đã thay đổi ở tab khác.");
      }
      await q("INSERT INTO versions(id,avatar_id,body) VALUES($1,$2,$3)", [
        version,
        id,
        JSON.stringify(body),
      ]);
      return { id, version, body };
    });
  }
  @Post("looks") saveLook(@Req() r: Request, @Payload() b: any) {
    const name = nameOf(b?.name);
    return store.tx(async (q) => {
      const u = await account(q, r);
      const [v] = await q(avatarSql + " WHERE a.owner=$1 AND v.id=$2", [
        u.id,
        String(b?.version || ""),
      ]);
      if (!v) throw new NotFoundException("Không tìm thấy phiên bản avatar.");
      const items = await validateOutfit(q, b.items);
      const id = randomUUID();
      await q(
        "INSERT INTO looks(id,owner,version,name,items,created) VALUES($1,$2,$3,$4,$5,$6)",
        [id, u.id, v.version, name, JSON.stringify(items), Date.now()],
      );
      return { id };
    });
  }
  @Delete("looks/:id") deleteLook(@Req() r: Request, @Param("id") id: string) {
    return store.tx(async (q) => {
      const u = await account(q, r);
      const removed = await q(
        "DELETE FROM looks WHERE owner=$1 AND id=$2 RETURNING id",
        [u.id, id],
      );
      if (!removed.length) throw new NotFoundException();
      return { ok: true };
    });
  }
  @Post("favorites/:id") favorite(
    @Req() r: Request,
    @Param("id") id: string,
    @Payload() b: any,
  ) {
    return store.tx(async (q) => {
      const u = await account(q, r);
      if (
        !(
          await q(
            "SELECT id FROM products WHERE status='published' AND id=$1",
            [id],
          )
        ).length
      )
        throw new NotFoundException();
      if (b?.saved === true)
        await q(
          "INSERT INTO favorites(owner,product) VALUES($1,$2) ON CONFLICT DO NOTHING",
          [u.id, id],
        );
      else if (b?.saved === false)
        await q("DELETE FROM favorites WHERE owner=$1 AND product=$2", [
          u.id,
          id,
        ]);
      else fail("Trạng thái chưa hợp lệ.");
      return { ok: true };
    });
  }
}
export async function validateOutfit(q: Query, inputItems: unknown) {
  if (
    !inputItems ||
    typeof inputItems !== "object" ||
    Array.isArray(inputItems) ||
    !Object.keys(inputItems).length
  )
    fail("Hãy chọn ít nhất một món.");
  const items: Partial<Record<Slot, Item>> = {};
  for (const [slot, input] of Object.entries(inputItems)) {
    const i = input as Item;
    if (!i || !sizes.includes(i.size)) fail("Size không hợp lệ.");
    const [p] = await q(
      productsSql + " WHERE p.id=$1 AND p.status='published'",
      [String(i.productId)],
    );
    if (!p || slot !== slotOf(p.style) || i.productId !== p.id)
      fail("Sản phẩm không hợp lệ.");
    const listing = optionsFor(productRow(p));
    if (!listing.chart[i.size] || !listing.colors.includes(i.color))
      fail("Món đồ, màu hoặc vị trí không hợp lệ.");
    items[slot as Slot] = { productId: p.id, color: i.color, size: i.size };
  }
  return items;
}
