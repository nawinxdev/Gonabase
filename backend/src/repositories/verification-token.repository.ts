import { Queryable } from "../config/database.js";
import { VerificationTokenEntity, VerificationTokenType } from "../types/auth.types.js";

export interface CreateVerificationTokenParams {
  userId: string;
  tokenType: VerificationTokenType;
  tokenHash: string;
  expiresAt: Date;
}

export interface IVerificationTokenRepository {
  create(
    params: CreateVerificationTokenParams,
    tx?: Queryable,
  ): Promise<VerificationTokenEntity>;
  findValidByHash(
    tokenHash: string,
    tokenType: VerificationTokenType,
    tx?: Queryable,
  ): Promise<VerificationTokenEntity | null>;
  markUsed(id: string, tx?: Queryable): Promise<void>;
  invalidateAllForUser(
    userId: string,
    tokenType: VerificationTokenType,
    tx?: Queryable,
  ): Promise<void>;
}

export class VerificationTokenRepository implements IVerificationTokenRepository {
  constructor(private readonly db: Queryable) {}

  async create(
    params: CreateVerificationTokenParams,
    tx?: Queryable,
  ): Promise<VerificationTokenEntity> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<VerificationTokenEntity>(
      `
      INSERT INTO verification_tokens (user_id, token_type, token_hash, expires_at)
      VALUES ($1, $2, $3, $4)
      RETURNING id, user_id, token_type, token_hash, expires_at, used_at, created_at
      `,
      [params.userId, params.tokenType, params.tokenHash, params.expiresAt],
    );
    return rows[0]!;
  }

  async findValidByHash(
    tokenHash: string,
    tokenType: VerificationTokenType,
    tx?: Queryable,
  ): Promise<VerificationTokenEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<VerificationTokenEntity>(
      `
      SELECT id, user_id, token_type, token_hash, expires_at, used_at, created_at
      FROM verification_tokens
      WHERE token_hash = $1
        AND token_type = $2
        AND used_at IS NULL
        AND expires_at > NOW()
      `,
      [tokenHash, tokenType],
    );
    return rows[0] ?? null;
  }

  async markUsed(id: string, tx?: Queryable): Promise<void> {
    const runner = tx ?? this.db;
    await runner.query(
      `
      UPDATE verification_tokens
      SET used_at = NOW()
      WHERE id = $1
      `,
      [id],
    );
  }

  async invalidateAllForUser(
    userId: string,
    tokenType: VerificationTokenType,
    tx?: Queryable,
  ): Promise<void> {
    const runner = tx ?? this.db;
    await runner.query(
      `
      UPDATE verification_tokens
      SET used_at = NOW()
      WHERE user_id = $1
        AND token_type = $2
        AND used_at IS NULL
      `,
      [userId, tokenType],
    );
  }
}
