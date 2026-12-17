import { Pool } from "pg";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { seedProducts } from "../../../packages/domain/model";

type Param = string | number | null;
export type Query = (sql: string, args?: Param[]) => Promise<any[]>;
const schema = [
  "CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, email TEXT UNIQUE, secret TEXT, role TEXT NOT NULL DEFAULT 'user')",
  "CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES accounts(id),expires BIGINT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS avatars (id TEXT PRIMARY KEY, owner TEXT NOT NULL UNIQUE REFERENCES accounts(id),current_version TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS versions (id TEXT PRIMARY KEY,avatar_id TEXT NOT NULL REFERENCES avatars(id),body TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS shops (id TEXT PRIMARY KEY,owner TEXT UNIQUE REFERENCES accounts(id),name TEXT NOT NULL UNIQUE)",
  "CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY,shop TEXT NOT NULL REFERENCES shops(id), name TEXT NOT NULL,style TEXT NOT NULL,price INTEGER NOT NULL,status TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS listings (product TEXT PRIMARY KEY REFERENCES products(id), details TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS product_photos (product TEXT REFERENCES products(id),color TEXT,image TEXT NOT NULL,PRIMARY KEY(product,color))",
  "CREATE TABLE IF NOT EXISTS photo_jobs (id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES accounts(id),prediction TEXT,created BIGINT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS looks (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES accounts(id),version TEXT NOT NULL REFERENCES versions(id),name TEXT NOT NULL,items TEXT NOT NULL,created BIGINT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS favorites (owner TEXT NOT NULL REFERENCES accounts(id),product TEXT NOT NULL REFERENCES products(id),PRIMARY KEY(owner,product))",
];
export class Store {
  private pg?: Pool;
  private local?: DatabaseSync;
  private tail: Promise<unknown> = Promise.resolve();
  constructor() {
    if (process.env.DATABASE_URL)
      this.pg = new Pool({ connectionString: process.env.DATABASE_URL });
    else {
      const path = process.env.SQLITE_PATH || ".data/fashion.sqlite";
      mkdirSync(dirname(path), { recursive: true });
      this.local = new DatabaseSync(path);
      this.local.exec(
        "PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000",
      );
    }
  }
  async tx<T>(work: (query: Query) => Promise<T>): Promise<T> {
    if (this.pg) {
      const client = await this.pg.connect();
      try {
        await client.query("BEGIN");
        const value = await work(
          async (sql, args) => (await client.query(sql, args)).rows,
        );
        await client.query("COMMIT");
        return value;
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }
    const db = this.local!;
    const execute = async () => {
      db.exec("BEGIN IMMEDIATE");
      try {
        const result = await work(async (sql, args = []) => {
          const params: Param[] = [];
          const statement = db.prepare(
            sql.replace(/\$(\d+)/g, (_, i) => {
              params.push(args[Number(i) - 1]);
              return "?";
            }),
          );
          return statement.all(...params);
        });
        db.exec("COMMIT");
        return result;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    };
    const run = this.tail.then(execute);
    this.tail = run.catch(() => {});
    return run;
  }
  async init() {
    await this.tx(async (q) => {
      if (this.pg) await q("SELECT pg_advisory_xact_lock(820651)");
      for (const sql of schema) await q(sql);
      for (const [id, style, name, brand, price] of seedProducts) {
        await q(
          "INSERT INTO shops(id,name) VALUES($1,$1) ON CONFLICT DO NOTHING",
          [brand],
        );
        await q(
          "INSERT INTO products(id,style,name,shop,price,status) VALUES($1,$2,$3,$4,$5,'published') ON CONFLICT DO NOTHING",
          [id, style, name, brand, price],
        );
      }
    });
  }
  async close() {
    await this.pg?.end();
    this.local?.close();
  }
}
