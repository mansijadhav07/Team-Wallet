import { randomUUID } from "node:crypto";

export const newId = (prefix: "biz" | "usr" | "ent" | "prt"): string => `${prefix}_${randomUUID().replace(/-/g, "")}`;
