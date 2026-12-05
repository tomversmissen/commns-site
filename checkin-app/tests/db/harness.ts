// Runs the real migrations in PGlite (Postgres compiled to WebAssembly), on top of a small Supabase stub.
// No Docker and no Supabase project needed. Each test file gets a fresh database.

import { PGlite, type Transaction } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const supabaseDir = join(import.meta.dirname, "../../../supabase");

export type Uid = string;

export class TestDb {
  constructor(readonly pg: PGlite) {}

  static async create(): Promise<TestDb> {
    const pg = new PGlite();
    await pg.exec(readFileSync(join(supabaseDir, "tests/supabase-stub.sql"), "utf8"));
    const dir = join(supabaseDir, "migrations");
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      try {
        await pg.exec(readFileSync(join(dir, f), "utf8"));
      } catch (e) {
        throw new Error(`Migration ${f} failed: ${(e as Error).message}`);
      }
    }
    return new TestDb(pg);
  }

  /** Sets the server clock (private.test_clock). */
  async setClock(iso: string) {
    await this.pg.query(
      "insert into private.test_clock (fake_now) values ($1) on conflict (id) do update set fake_now = excluded.fake_now",
      [iso],
    );
  }

  /** Runs SQL as the database owner (like the Supabase SQL editor). */
  async admin<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    return (await this.pg.query<T>(sql, params)).rows;
  }

  /** Runs SQL as a logged in user (role authenticated, auth.uid() = uid), or as anon when uid is null. */
  async as<T = Record<string, unknown>>(uid: Uid | null, sql: string, params: unknown[] = []): Promise<T[]> {
    return this.pg.transaction(async (tx: Transaction) => {
      await tx.exec(`set local role ${uid ? "authenticated" : "anon"}`);
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [uid ?? ""]);
      return (await tx.query<T>(sql, params)).rows;
    });
  }

  /** Same as `as`, but returns the error message (or null when it succeeded). */
  async errorAs(uid: Uid | null, sql: string, params: unknown[] = []): Promise<string | null> {
    try {
      await this.as(uid, sql, params);
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  }

  async createUser(email: string): Promise<Uid> {
    const [row] = await this.admin<{ id: string }>("insert into auth.users (email) values ($1) returning id", [email]);
    return row.id;
  }

  /** A user with a profile and participation consent (and optionally photo consent). */
  async participant(name: string, opts: { photos?: boolean } = {}): Promise<Uid> {
    const uid = await this.createUser(`${name.toLowerCase()}@example.test`);
    await this.as(uid, "select public.create_profile($1)", [name]);
    await this.as(uid, "select public.give_consent('participation')");
    if (opts.photos) await this.as(uid, "select public.give_consent('photos')");
    return uid;
  }

  async makeAdmin(uid: Uid) {
    await this.admin("update public.profiles set is_admin = true where id = $1", [uid]);
  }

  async submit(uid: Uid, day: string, items: Partial<Record<"mornings" | "foods" | "hours" | "steps", boolean>> = {}, note?: string) {
    const all = { mornings: true, foods: true, hours: true, steps: true, ...items };
    return this.as<{ submit_check_in: unknown }>(uid, "select public.submit_check_in($1::date, $2::jsonb, $3)", [day, JSON.stringify(all), note ?? null]);
  }

  async progress(uid: Uid) {
    const [row] = await this.as<{ my_progress: unknown }>(uid, "select public.my_progress()");
    return row.my_progress as import("../../src/backend/types").Progress;
  }
}

/** Amsterdam is UTC+1 in January: local 20:00 is 19:00Z. */
export const ams = (date: string, time: string) => {
  const [h, m] = time.split(":").map(Number);
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCHours(h - 1, m);
  return d.toISOString();
};
