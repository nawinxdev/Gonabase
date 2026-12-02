import { describe, it, expect } from "vitest";
import {
  registerSchema,
  sessionIdParamSchema,
} from "../../src/schemas/auth.schemas.js";

describe("auth validation schemas", () => {
  it("normalizes email to lowercase and trims whitespace", () => {
    const result = registerSchema.parse({
      body: {
        email: "  Alice@GoNaBase.IO  ",
        password: "StrongPassword1!",
        name: "  Alice  ",
      },
    });

    expect(result.body.email).toBe("alice@gonabase.io");
    expect(result.body.name).toBe("Alice");
  });

  it("rejects weak passwords", () => {
    const result = registerSchema.safeParse({
      body: {
        email: "alice@gonabase.io",
        password: "weak",
      },
    });

    expect(result.success).toBe(false);
  });

  it("validates UUID format for sessionId params", () => {
    expect(
      sessionIdParamSchema.safeParse({ params: { sessionId: "not-a-uuid" } }).success,
    ).toBe(false);
    expect(
      sessionIdParamSchema.safeParse({
        params: { sessionId: "550e8400-e29b-41d4-a716-446655440000" },
      }).success,
    ).toBe(true);
  });
});
