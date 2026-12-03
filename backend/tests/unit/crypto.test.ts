import { describe, it, expect } from "vitest";
import {
  decryptSecret,
  encryptSecret,
  generateNumericOtp,
  generatePkcePair,
  generateRecoveryCodes,
  generateSecureToken,
  hashPassword,
  hashToken,
  hashWithPepper,
  normalizeRecoveryCode,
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

  it("encrypts and decrypts secrets with AES-256-GCM and detects tampering", () => {
    const key = "unit-test-mfa-encryption-key-at-least-32-chars";
    const secret = "JBSWY3DPEHPK3PXP";
    const encrypted = encryptSecret(secret, key);

    expect(encrypted.split(":")).toHaveLength(3);
    expect(decryptSecret(encrypted, key)).toBe(secret);

    // Tamper with ciphertext
    const parts = encrypted.split(":");
    const tampered = `${parts[0]}:${parts[1]}:${parts[2]!.slice(0, -2)}AA`;
    expect(() => decryptSecret(tampered, key)).toThrow();
  });

  it("generates 6-digit OTPs, PKCE S256 pairs, and recovery codes", () => {
    const otp = generateNumericOtp(6);
    expect(otp).toMatch(/^\d{6}$/);

    const pkce = generatePkcePair();
    expect(pkce.codeVerifier.length).toBeGreaterThanOrEqual(40);
    expect(pkce.codeChallenge).not.toBe(pkce.codeVerifier);

    const codes = generateRecoveryCodes(10);
    expect(codes).toHaveLength(10);
    for (const c of codes) {
      expect(c).toMatch(/^[2-9A-Z]{4}-[2-9A-Z]{4}$/);
    }
    expect(normalizeRecoveryCode(" abcd-ef23 ")).toBe("ABCDEF23");
    expect(hashWithPepper("ABCDEF23", "pepper")).toMatch(/^[a-f0-9]{64}$/);
  });
});
