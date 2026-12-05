// Ujian skema: setiap fail supabase/*.sql mesti berjalan pada pangkalan data kosong, dalam susunan README, dan selamat diulang.
// Juga memastikan SQL yang dipaparkan dalam app (src/lib/setup-sql.ts) sama dengan fail supabase/.
import pg from "pg";
import { readFileSync } from "node:fs";
import { SETUP_SQL, WATCH_SQL } from "../src/lib/setup-sql";

const sql = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
let fail = 0;
const ok = (c: unknown, m: string) => { if (!c) { fail++; console.log("  GAGAL:", m); } };

console.log("# SQL dalam app sama dengan fail supabase/");
ok(SETUP_SQL.trim() === sql("supabase/setup.sql").trim(), "SETUP_SQL berbeza daripada supabase/setup.sql");
ok(WATCH_SQL.trim() === sql("supabase/watch.sql").trim(), "WATCH_SQL berbeza daripada supabase/watch.sql");

const pool = new pg.Pool({ connectionString: process.env.PGURL || "postgres://postgres@/postgres?host=/tmp&port=5544" });
await pool.query("drop schema if exists public cascade; create schema public; drop schema if exists storage cascade");
await pool.query(sql("scripts/supabase-stub.sql"));

// Susunan mengikut README: setup dahulu; surat.sql sebelum fail yang guna _admin_ok.
const order = ["setup", "watch", "rsvp", "surat", "surat2", "surat3", "semak", "bukti", "rsvp2"];
const { readdirSync } = await import("node:fs");
const onDisk = readdirSync(new URL("../supabase/", import.meta.url)).filter((f) => f.endsWith(".sql")).map((f) => f.slice(0, -4)).sort();
ok(onDisk.join() === [...order].sort().join(), `fail SQL baharu mesti ditambah ke senarai ujian (ada: ${onDisk.join()})`);
for (const round of [1, 2]) {
  console.log(`# Jalankan semua fail SQL (pusingan ${round})`);
  for (const f of order) {
    try { await pool.query(sql(`supabase/${f}.sql`)); }
    catch (e) { ok(false, `supabase/${f}.sql pusingan ${round}: ${(e as Error).message}`); }
  }
}
await pool.end();
console.log(fail ? `Gagal: ${fail}` : "Skema: semua lulus");
process.exit(fail ? 1 : 0);
