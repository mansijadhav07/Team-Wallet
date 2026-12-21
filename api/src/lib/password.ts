import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";

// bcrypt only reads the first 72 bytes, so hash a fixed-length digest of the password instead.
const prehash = (password: string) => createHash("sha256").update(password, "utf8").digest("base64");
export const hashPassword = (password: string) => bcrypt.hash(prehash(password), 10);
// Compared against when the user is unknown so both failure paths cost the same time.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);
export const verifyPassword = (password: string, hash: string | undefined) => bcrypt.compare(prehash(password), hash ?? DUMMY_HASH);
