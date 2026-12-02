import jwt, { SignOptions } from "jsonwebtoken";
import { env } from "../config/env.js";
import { AccessTokenPayload } from "../types/auth.types.js";
import { UnauthorizedError } from "../utils/errors.js";
import { generateSecureToken, hashToken } from "../utils/crypto.js";

export interface OpaqueTokenPair {
  rawToken: string;
  tokenHash: string;
}

export class TokenService {
  private readonly accessSecret: string;
  private readonly accessExpiresIn: string;
  private readonly issuer = "gonabase";
  private readonly audience = "gonabase-api";

  constructor(
    accessSecret: string = env.JWT_ACCESS_SECRET,
    accessExpiresIn: string = env.JWT_ACCESS_EXPIRES_IN,
  ) {
    this.accessSecret = accessSecret;
    this.accessExpiresIn = accessExpiresIn;
  }

  signAccessToken(payload: Omit<AccessTokenPayload, "type">): string {
    const tokenPayload: AccessTokenPayload = {
      ...payload,
      type: "access",
    };

    return jwt.sign(tokenPayload, this.accessSecret, {
      algorithm: "HS256",
      expiresIn: this.accessExpiresIn as SignOptions["expiresIn"],
      issuer: this.issuer,
      audience: this.audience,
    });
  }

  verifyAccessToken(token: string): AccessTokenPayload {
    try {
      const decoded = jwt.verify(token, this.accessSecret, {
        algorithms: ["HS256"],
        issuer: this.issuer,
        audience: this.audience,
      }) as AccessTokenPayload;

      if (decoded.type !== "access" || !decoded.sub || !decoded.sid) {
        throw new UnauthorizedError("Invalid access token payload", "INVALID_TOKEN");
      }

      return decoded;
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        throw error;
      }
      throw new UnauthorizedError("Invalid or expired access token", "INVALID_TOKEN");
    }
  }

  generateOpaqueToken(byteLength = 32): OpaqueTokenPair {
    const rawToken = generateSecureToken(byteLength);
    const tokenHash = hashToken(rawToken);
    return { rawToken, tokenHash };
  }

  hashOpaqueToken(rawToken: string): string {
    return hashToken(rawToken);
  }
}
