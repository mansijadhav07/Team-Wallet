import { describe, expect, it } from "vitest";
import { entryDigest, genesisDigest } from "../src/lib/digest.js";
import { AppError } from "../src/lib/errors.js";
import { isValidDay, istDay, nowFor, parseClock } from "../src/lib/time.js";

describe("digest (spec worked example)", () => {
  const genesis = "354c36834472c1f48a796d9a2cc807d6eb8c08280118585712572ef64795b114";
  it("genesis matches", () => expect(genesisDigest("biz_demo", "2026-12-21")).toBe(genesis));
  it("entry digest matches", () => {
    const createdAt = "2026-12-20T18:45:00.000Z";
    expect(istDay(new Date(createdAt))).toBe("2026-12-21");
    expect(entryDigest(genesis, { id: "ent_001", type: "TOPUP", amount: 100000, createdAt, businessId: "biz_demo" })).toBe(
      "9da402d550c532b7fc85358ce15b50c1760b14408bf3ffb5ca7d2e84dd5b821b",
    );
  });
});

describe("time", () => {
  it("IST day boundary is 18:30:00.000Z", () => {
    expect(istDay(new Date("2026-12-20T18:29:59.999Z"))).toBe("2026-12-20");
    expect(istDay(new Date("2026-12-20T18:30:00.000Z"))).toBe("2026-12-21");
  });
  it("year boundary", () => expect(istDay(new Date("2026-12-31T18:30:00.000Z"))).toBe("2027-01-01"));
  it("X-Clock truncates to ms and converts offsets", () => {
    expect(parseClock("2026-12-20T09:15:02.114999Z").toISOString()).toBe("2026-12-20T09:15:02.114Z");
    expect(parseClock("2026-12-20T14:45:00+05:30").toISOString()).toBe("2026-12-20T09:15:00.000Z");
  });
  it("rejects bad X-Clock", () => {
    for (const bad of ["yesterday", "2026-12-20", "2026-13-40T00:00:00Z", "2026-12-20 10:00:00Z", ""]) {
      expect(() => parseClock(bad), bad).toThrow(AppError);
    }
  });
  it("uses real time when X-Clock is absent", () => {
    const d = nowFor({});
    expect(Math.abs(d.getTime() - Date.now())).toBeLessThan(1000);
  });
  it("validates days", () => {
    expect(isValidDay("2026-12-20")).toBe(true);
    for (const bad of ["2026-02-30", "2026-1-1", "20261220", "abc", "2026-12-20T00:00:00Z"]) expect(isValidDay(bad), bad).toBe(false);
  });
});
