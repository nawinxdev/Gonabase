import { describe, it, expect } from "vitest";
import {
  generateSecureToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from "../../src/utils/crypto.js";

describe("crypto utilities", () => {
  it("hashes passwords with Argon2id and verifies them", async () => {
    const password = "SuperSecure!Password123";
    const hashed = await hashPassword(password);

    expect(hashed.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(hashed, password)).toBe(true);
    expect(await verifyPassword(hashed, "WrongPassword!123")).toBe(false);
  });

  it("generates unique random opaque tokens and deterministic SHA-256 hashes", () => {
    const tokenA = generateSecureToken();
    const tokenB = generateSecureToken();

    expect(tokenA).not.toBe(tokenB);
    expect(tokenA.length).toBeGreaterThanOrEqual(40);
    expect(hashToken(tokenA)).toBe(hashToken(tokenA));
    expect(hashToken(tokenA)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashToken(tokenA)).not.toBe(hashToken(tokenB));
  });
});
