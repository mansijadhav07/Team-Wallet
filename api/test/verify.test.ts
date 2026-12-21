import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type ChainEntry, entryDigest, genesisDigest, verifyChain } from "../src/lib/digest.js";

const BIZ = "biz_unit";
const DAY = "2026-12-21";

function buildChain(n = 5): ChainEntry[] {
  const out: ChainEntry[] = [];
  let prev = genesisDigest(BIZ, DAY);
  for (let i = 1; i <= n; i++) {
    const e = { id: `ent_${i}`, type: i % 2 ? "TOPUP" : "SPEND", amount: i * 100, createdAt: `2026-12-21T05:00:0${i}.000Z`, businessId: BIZ };
    const digest = entryDigest(prev, e);
    out.push({ ...e, day: DAY, seq: i, previousDigest: prev, digest });
    prev = digest;
  }
  return out;
}

describe("verifyChain (pure)", () => {
  it("accepts an untouched chain", () => {
    const chain = buildChain();
    expect(verifyChain(BIZ, DAY, chain)).toEqual({ ok: true, count: 5, lastDigest: chain[4]!.digest, firstBadEntryId: null });
  });
  it("empty day: ok, count 0, lastDigest is the genesis digest", () => {
    expect(verifyChain(BIZ, DAY, [])).toEqual({ ok: true, count: 0, lastDigest: genesisDigest(BIZ, DAY), firstBadEntryId: null });
  });
  it.each(["amount", "type", "createdAt", "id"] as const)("catches a changed %s", (field) => {
    const chain = buildChain();
    const value = { amount: 999, type: "REFUND", createdAt: "2026-12-21T05:09:09.000Z", id: "ent_forged" }[field];
    (chain[2] as unknown as Record<string, unknown>)[field] = value;
    const r = verifyChain(BIZ, DAY, chain);
    expect(r.ok).toBe(false);
    expect(r.firstBadEntryId).toBe(chain[2]!.id);
  });
  it("catches a changed first entry", () => {
    const chain = buildChain();
    chain[0]!.amount = 1;
    expect(verifyChain(BIZ, DAY, chain).firstBadEntryId).toBe("ent_1");
  });
  it("catches a deleted middle entry at the entry after the gap", () => {
    const chain = buildChain();
    chain.splice(2, 1);
    const r = verifyChain(BIZ, DAY, chain);
    expect(r.ok).toBe(false);
    expect(r.firstBadEntryId).toBe("ent_4");
  });
  it("catches a deleted first entry", () => {
    const chain = buildChain();
    chain.shift();
    expect(verifyChain(BIZ, DAY, chain).firstBadEntryId).toBe("ent_2");
  });
  it("catches swapped order", () => {
    const chain = buildChain();
    [chain[1], chain[2]] = [chain[2]!, chain[1]!];
    const r = verifyChain(BIZ, DAY, chain);
    expect(r.ok).toBe(false);
    expect(r.firstBadEntryId).toBe("ent_3");
  });
  it("catches an entry forged with a recomputed digest but the wrong previousDigest", () => {
    const chain = buildChain();
    const e = chain[3]!;
    e.previousDigest = "0".repeat(64);
    e.digest = entryDigest(e.previousDigest, e);
    expect(verifyChain(BIZ, DAY, chain).firstBadEntryId).toBe("ent_4");
  });
  it("reports only the FIRST bad entry when several are bad", () => {
    const chain = buildChain();
    chain[1]!.amount = 7;
    chain[3]!.amount = 8;
    expect(verifyChain(BIZ, DAY, chain).firstBadEntryId).toBe("ent_2");
  });
  it("documents the known limit: a deleted last entry is not detectable", () => {
    const chain = buildChain();
    chain.pop();
    expect(verifyChain(BIZ, DAY, chain).ok).toBe(true);
  });
});
