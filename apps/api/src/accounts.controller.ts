import {
  Controller,
  Get,
  Post,
  Req,
  Res,
  Body as Payload,
  HttpCode,
  ConflictException,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { randomUUID, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { store, fail, issue, tokenOf, account, state } from "./studio";
const derive = promisify(scrypt);
async function authInput(b: any) {
  const email = String(b?.email || "")
      .trim()
      .toLowerCase(),
    password = b?.password;
  if (
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
    email.length > 200 ||
    typeof password !== "string" ||
    password.length < 10 ||
    password.length > 128
  )
    fail("Nhập email hợp lệ và mật khẩu từ 10 đến 128 ký tự.");
  return { email, password };
}
@Controller()
export class AccountsController {
  @Get("health") health() {
    return store.tx(async (q) => {
      await q("SELECT 1");
      return { ok: true };
    });
  }
  @Post("session") @HttpCode(200) bootstrap(
    @Req() r: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return store.tx(async (q) => {
      let user = await account(q, r, false);
      if (!user) {
        user = { id: randomUUID(), email: null, role: "user" };
        await q("INSERT INTO accounts(id) VALUES($1)", [user.id]);
        await issue(q, res, user.id);
      }
      return state(q, user);
    });
  }
  @Get("studio") studio(@Req() r: Request) {
    return store.tx(async (q) => state(q, await account(q, r)));
  }
  @Post("register") async register(
    @Req() r: Request,
    @Res({ passthrough: true }) res: Response,
    @Payload() b: any,
  ) {
    const { email, password } = await authInput(b);
    const salt = randomBytes(16).toString("hex");
    const digest = (await derive(password, salt, 64)) as Buffer;
    return store.tx(async (q) => {
      const user = await account(q, r);
      if (user.email) throw new ConflictException("Tài khoản đã đăng ký.");
      try {
        const rows = await q(
          "UPDATE accounts SET email=$1,secret=$2 WHERE id=$3 AND email IS NULL RETURNING id",
          [email, salt + ":" + digest.toString("hex"), user.id],
        );
        if (!rows.length) throw new ConflictException();
      } catch (e: any) {
        if (e.code === "23505" || String(e.message).includes("UNIQUE"))
          throw new ConflictException("Email đã được sử dụng.");
        throw e;
      }
      await q("DELETE FROM sessions WHERE user_id=$1", [user.id]);
      await issue(q, res, user.id);
      return { ok: true };
    });
  }
  @Post("login") async login(
    @Req() r: Request,
    @Res({ passthrough: true }) res: Response,
    @Payload() b: any,
  ) {
    const { email, password } = await authInput(b);
    const [user] = await store.tx((q) =>
      q("SELECT id,secret FROM accounts WHERE email=$1", [email]),
    );
    const [salt, expected] = (
      user?.secret || "0000000000000000:" + "00".repeat(64)
    ).split(":");
    const actual = (await derive(password, salt, 64)) as Buffer;
    if (!timingSafeEqual(actual, Buffer.from(expected, "hex")) || !user)
      throw new UnauthorizedException("Email hoặc mật khẩu chưa đúng.");
    return store.tx(async (q) => {
      await q("DELETE FROM sessions WHERE token=$1", [tokenOf(r)]);
      await issue(q, res, user.id);
      return { ok: true };
    });
  }
  @Post("logout") logout(
    @Req() r: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return store.tx(async (q) => {
      await q("DELETE FROM sessions WHERE token=$1", [tokenOf(r)]);
      res.clearCookie("nep_session", { path: "/" });
      return { ok: true };
    });
  }
}
