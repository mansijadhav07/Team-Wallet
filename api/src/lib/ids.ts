import { randomUUID } from "node:crypto";

export const newId = (prefix: "biz" | "usr" | "ent"): string => `${prefix}_${randomUUID().replace(/-/g, "")}`;
