import { BadRequestException, UnauthorizedException } from "@nestjs/common";
import type { Request, Response } from "express";
import { randomBytes, createHash } from "node:crypto";
import { Store, Query } from "./db";
import { photoProvider } from "./photos";
import {
  ranges,
  tones,
  defaultBody,
  haircuts,
  maxInseam,
  type Body,
} from "../../../packages/domain/model";
export const store = new Store();
const hash = (s: string) => createHash("sha256").update(s).digest("hex");

export function fail(message: string): never {
  throw new BadRequestException(message);
}
export function nameOf(x: unknown, max = 70) {
  if (typeof x !== "string" || !x.trim() || x.trim().length > max)
    fail("Tên chưa hợp lệ.");
  return x.trim();
}
export function bodyOf(x: any): Body {
  if (!x || !tones.includes(x.tone)) fail("Chọn màu da trong bảng.");
  x = {
    neckLength: defaultBody.neckLength,
    footLength: defaultBody.footLength,
    weight: defaultBody.weight,
    ...x,
  };
  const hair = x.hair === undefined ? "none" : x.hair;
  if (typeof hair !== "string" || !Object.hasOwn(haircuts, hair))
    fail("Chọn kiểu tóc trong danh sách.");
  const b: any = { tone: x.tone, hair };
  for (const [key, [min, max, , label]] of Object.entries(ranges)) {
    if (!Number.isInteger(x[key]) || x[key] < min || x[key] > max)
      fail(label + " ngoài khoảng hỗ trợ.");
    b[key] = x[key];
  }
  if (b.inseam > maxInseam(b))
    fail("Dài chân vượt giới hạn của hình thể đã chọn.");
  return b;
}
export function tokenOf(req: Request) {
  return hash(
    /(?:^|;\s*)nep_session=([a-f0-9]{64})(?:;|$)/.exec(
      req.headers.cookie || "",
    )?.[1] || "",
  );
}
export async function account(q: Query, req: Request, required = true) {
  const [user] = await q(
    "SELECT a.id,a.email,a.role FROM accounts a JOIN sessions s ON s.user_id=a.id WHERE s.token=$1 AND s.expires>$2",
    [tokenOf(req), Date.now()],
  );
  if (!user && required)
    throw new UnauthorizedException("Phiên đã hết hạn. Hãy tải lại trang.");
  return user;
}
export async function issue(q: Query, res: Response, id: string) {
  const token = randomBytes(32).toString("hex");
  const ttl = 30 * 86400000;
  await q("INSERT INTO sessions(token,user_id,expires) VALUES($1,$2,$3)", [
    hash(token),
    id,
    Date.now() + ttl,
  ]);
  res.cookie("nep_session", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: ttl,
  });
}
export const avatarSql =
  "SELECT a.id,v.id AS version,v.body FROM avatars a JOIN versions v ON v.avatar_id=a.id";
function avatar(row: any) {
  return row
    ? {
        id: row.id,
        version: row.version,
        body: { ...defaultBody, hair: "none", ...JSON.parse(row.body) },
      }
    : null;
}
export const productsSql =
  "SELECT p.id,p.name,p.style,p.price,p.status,s.name AS brand,l.details FROM products p JOIN shops s ON s.id=p.shop LEFT JOIN listings l ON l.product=p.id";
export function productRow({ details, ...product }: any) {
  return details ? { ...product, listing: JSON.parse(details) } : product;
}
export async function state(q: Query, user: any) {
  const [a] = await q(
    avatarSql + " WHERE a.owner=$1 AND a.current_version=v.id",
    [user.id],
  );
  const looks = await q(
    "SELECT l.id,l.name,l.items,v.id AS version,v.body,v.avatar_id FROM looks l JOIN versions v ON v.id=l.version WHERE l.owner=$1 ORDER BY l.created DESC,l.id",
    [user.id],
  );
  const [shop] = await q("SELECT id,name FROM shops WHERE owner=$1", [user.id]);
  const service = photoProvider();
  return {
    account: user,
    photoEnabled: !!service,
    photoProvider: service,
    avatar: avatar(a),
    shop: shop || null,
    looks: looks.map((l) => ({
      id: l.id,
      name: l.name,
      items: JSON.parse(l.items),
      avatar: avatar({ ...l, id: l.avatar_id }),
    })),
    favorites: (
      await q("SELECT product FROM favorites WHERE owner=$1", [user.id])
    ).map((r) => r.product),
    products: (
      await q(
        productsSql +
          " WHERE p.status='published' ORDER BY CASE WHEN p.id='air-tee' THEN 0 WHEN p.id='forma-polo' THEN 1 WHEN p.id='arc-pants' THEN 2 ELSE 3 END,p.name",
      )
    ).map(productRow),
    own: shop
      ? (
          await q(productsSql + " WHERE s.id=$1 ORDER BY p.name", [shop.id])
        ).map(productRow)
      : [],
    pending:
      user.role === "admin"
        ? (
            await q(productsSql + " WHERE p.status='pending' ORDER BY p.name")
          ).map(productRow)
        : [],
  };
}
