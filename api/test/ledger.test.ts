import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { genesisDigest } from "../src/lib/digest.js";
import { istDay } from "../src/lib/time.js";
import { get, makeApp, newBusiness, refund, spend, topup } from "./helpers.js";

let ctx: Awaited<ReturnType<typeof makeApp>>;
let app: Awaited<ReturnType<typeof makeApp>>["app"];
beforeAll(async () => { ctx = await makeApp(); app = ctx.app; });
afterAll(async () => { await ctx.close(); });

/** Runs SQL as a table owner with the append-only trigger switched off, to simulate someone tampering with the database. */
async function tamper(sql: string, params: unknown[] = []) {
  const c = await ctx.pool.connect();
  try {
    await c.query("ALTER TABLE ledger_entries DISABLE TRIGGER ledger_entries_no_update_delete");
    await c.query(sql, params);
  } finally {
    await c.query("ALTER TABLE ledger_entries ENABLE TRIGGER ledger_entries_no_update_delete");
    c.release();
  }
}

const CLOCK = (s: number) => `2026-12-23T05:00:${String(s).padStart(2, "0")}.000Z`;

async function seedDay(token: string, n = 5) {
  await topup(app, token, 100000, { clock: CLOCK(0) });
  const ids: string[] = [];
  for (let i = 1; i < n; i++) ids.push((await spend(app, token, 10, { clock: CLOCK(i) })).json().id);
  return ids;
}
const verify = async (token: string, day = "2026-12-23") => (await get(app, token, `/api/ledger/verify?day=${day}`)).json();

describe("auth", () => {
  it("401 without a token", async () => {
    for (const url of ["/api/ledger", "/api/ledger/verify", "/api/entries/x"]) {
      const res = await app.inject({ url });
      expect(res.statusCode, url).toBe(401);
      expect(res.json().code).toBe("UNAUTHENTICATED");
    }
  });
});

describe("GET /api/entries/:id", () => {
  it("returns the entry; 404 for unknown", async () => {
    const { token } = await newBusiness(app);
    const e = (await topup(app, token, 50)).json();
    const got = await get(app, token, `/api/entries/${e.id}`);
    expect(got.statusCode).toBe(200);
    expect(got.json()).toEqual(e);
    const missing = await get(app, token, "/api/entries/ent_nope");
    expect(missing.statusCode).toBe(404);
    expect(missing.json().code).toBe("NOT_FOUND");
  });
  it("another business's entry is a 404 identical to a missing one", async () => {
    const a = await newBusiness(app);
    const b = await newBusiness(app);
    const e = (await topup(app, a.token, 50)).json();
    const cross = await get(app, b.token, `/api/entries/${e.id}`);
    const missing = await get(app, b.token, "/api/entries/ent_nope");
    expect(cross.statusCode).toBe(404);
    expect(cross.json()).toEqual(missing.json());
  });
});

describe("GET /api/ledger", () => {
  it("lists a day ordered by seq ascending with a valid chain", async () => {
    const { token, businessId } = await newBusiness(app);
    await seedDay(token);
    const res = await get(app, token, "/api/ledger?day=2026-12-23");
    expect(res.statusCode).toBe(200);
    const { day, entries } = res.json();
    expect(day).toBe("2026-12-23");
    expect(entries.map((e: { seq: number }) => e.seq)).toEqual([1, 2, 3, 4, 5]);
    expect(entries[0].previousDigest).toBe(genesisDigest(businessId, "2026-12-23"));
    for (let i = 1; i < entries.length; i++) expect(entries[i].previousDigest).toBe(entries[i - 1].digest);
  });
  it("splits days at IST midnight", async () => {
    const { token } = await newBusiness(app);
    await topup(app, token, 10, { clock: "2026-12-20T18:29:59.999Z" });
    await topup(app, token, 10, { clock: "2026-12-20T18:30:00.000Z" });
    expect((await get(app, token, "/api/ledger?day=2026-12-20")).json().entries).toHaveLength(1);
    expect((await get(app, token, "/api/ledger?day=2026-12-21")).json().entries).toHaveLength(1);
  });
  it("an empty day has no entries", async () => {
    const { token } = await newBusiness(app);
    expect((await get(app, token, "/api/ledger?day=2020-01-01")).json()).toEqual({ day: "2020-01-01", entries: [] });
  });
  it("defaults to today in IST", async () => {
    const { token } = await newBusiness(app);
    const e = (await topup(app, token, 10)).json();
    const res = (await get(app, token, "/api/ledger")).json();
    expect(res.day).toBe(istDay(new Date()));
    expect(res.entries.map((x: { id: string }) => x.id)).toEqual([e.id]);
  });
  it("only shows the caller's own entries", async () => {
    const a = await newBusiness(app);
    const b = await newBusiness(app);
    await topup(app, a.token, 10, { clock: CLOCK(0) });
    expect((await get(app, b.token, "/api/ledger?day=2026-12-23")).json().entries).toEqual([]);
    expect((await verify(b.token)).count).toBe(0);
  });
  it.each(["2026-02-30", "2026-1-1", "20261223", "yesterday", "", "2026-12-23T00:00:00Z"])("400 VALIDATION for day=%j", async (day) => {
    const { token } = await newBusiness(app);
    for (const path of ["/api/ledger", "/api/ledger/verify"]) {
      const res = await get(app, token, `${path}?day=${encodeURIComponent(day)}`);
      expect(res.statusCode, `${path} ${day}`).toBe(400);
      expect(res.json().code).toBe("VALIDATION");
    }
  });
});

describe("GET /api/ledger/verify", () => {
  it("empty day: ok, count 0, lastDigest = genesis, firstBadEntryId null", async () => {
    const { token, businessId } = await newBusiness(app);
    expect(await verify(token, "2020-01-01")).toEqual({
      day: "2020-01-01", ok: true, count: 0, lastDigest: genesisDigest(businessId, "2020-01-01"), firstBadEntryId: null,
    });
  });
  it("untouched day verifies and lastDigest is the last entry's digest", async () => {
    const { token } = await newBusiness(app);
    await seedDay(token);
    const entries = (await get(app, token, "/api/ledger?day=2026-12-23")).json().entries;
    expect(await verify(token)).toEqual({ day: "2026-12-23", ok: true, count: 5, lastDigest: entries[4].digest, firstBadEntryId: null });
  });
  it("includes refunds in the chain", async () => {
    const { token } = await newBusiness(app);
    await topup(app, token, 1000, { clock: CLOCK(0) });
    const s = (await spend(app, token, 100, { clock: CLOCK(1) })).json();
    await refund(app, token, s.id, 40, { clock: CLOCK(2) });
    expect(await verify(token)).toMatchObject({ ok: true, count: 3 });
  });
  it("detects a changed amount", async () => {
    const { token } = await newBusiness(app);
    const ids = await seedDay(token);
    await tamper("UPDATE ledger_entries SET amount = 9999 WHERE id = $1", [ids[1]]);
    expect(await verify(token)).toMatchObject({ ok: false, firstBadEntryId: ids[1] });
  });
  it("detects a changed createdAt", async () => {
    const { token } = await newBusiness(app);
    const ids = await seedDay(token);
    await tamper("UPDATE ledger_entries SET created_at = created_at + interval '1 millisecond' WHERE id = $1", [ids[2]]);
    expect(await verify(token)).toMatchObject({ ok: false, firstBadEntryId: ids[2] });
  });
  it("detects a deleted entry", async () => {
    const { token } = await newBusiness(app);
    const ids = await seedDay(token);
    await tamper("DELETE FROM ledger_entries WHERE id = $1", [ids[1]]);
    const r = await verify(token);
    expect(r.ok).toBe(false);
    expect(r.firstBadEntryId).toBe(ids[2]);
    expect(r.count).toBe(4);
  });
  it("detects swapped order", async () => {
    const { token } = await newBusiness(app);
    const ids = await seedDay(token);
    // Swap the seq of the two entries at seq 3 and 4. The unique (business, day, seq) forces a temporary value.
    await tamper("UPDATE ledger_entries SET seq = 99 WHERE id = $1", [ids[1]]);
    await tamper("UPDATE ledger_entries SET seq = 3 WHERE id = $1", [ids[2]]);
    await tamper("UPDATE ledger_entries SET seq = 4 WHERE id = $1", [ids[1]]);
    const r = await verify(token);
    expect(r.ok).toBe(false);
    expect(r.firstBadEntryId).toBe(ids[2]);
  });
  it("tampering with one business's day does not affect another business", async () => {
    const a = await newBusiness(app);
    const b = await newBusiness(app);
    const idsA = await seedDay(a.token);
    await seedDay(b.token);
    await tamper("UPDATE ledger_entries SET amount = 1 WHERE id = $1", [idsA[0]]);
    expect((await verify(a.token)).ok).toBe(false);
    expect((await verify(b.token)).ok).toBe(true);
  });
});
