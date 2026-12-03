import { Queryable } from "../config/database.js";
import { VerificationTokenEntity, VerificationTokenType } from "../types/auth.types.js";

export interface CreateVerificationTokenParams {
  userId: string;
  tokenType: VerificationTokenType;
  tokenHash: string;
  expiresAt: Date;
  maxAttempts?: number;
}

const VT_COLUMNS = `
  id, user_id, token_type, token_hash, attempts, max_attempts,
  expires_at, used_at, created_at
`;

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
  findValidByHashForUpdate(
    tokenHash: string,
    tokenType: VerificationTokenType,
    tx?: Queryable,
  ): Promise<VerificationTokenEntity | null>;
  findLatestActiveForUserForUpdate(
    userId: string,
    tokenType: VerificationTokenType,
    tx?: Queryable,
  ): Promise<VerificationTokenEntity | null>;
  incrementAttempts(id: string, tx?: Queryable): Promise<VerificationTokenEntity | null>;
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
      INSERT INTO verification_tokens (user_id, token_type, token_hash, expires_at, max_attempts)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING ${VT_COLUMNS}
      `,
      [
        params.userId,
        params.tokenType,
        params.tokenHash,
        params.expiresAt,
        params.maxAttempts ?? 5,
      ],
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
      SELECT ${VT_COLUMNS}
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

  async findValidByHashForUpdate(
    tokenHash: string,
    tokenType: VerificationTokenType,
    tx?: Queryable,
  ): Promise<VerificationTokenEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<VerificationTokenEntity>(
      `
      SELECT ${VT_COLUMNS}
      FROM verification_tokens
      WHERE token_hash = $1
        AND token_type = $2
        AND used_at IS NULL
        AND expires_at > NOW()
      FOR UPDATE
      `,
      [tokenHash, tokenType],
    );
    return rows[0] ?? null;
  }

  async findLatestActiveForUserForUpdate(
    userId: string,
    tokenType: VerificationTokenType,
    tx?: Queryable,
  ): Promise<VerificationTokenEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<VerificationTokenEntity>(
      `
      SELECT ${VT_COLUMNS}
      FROM verification_tokens
      WHERE user_id = $1
        AND token_type = $2
        AND used_at IS NULL
        AND expires_at > NOW()
      ORDER BY created_at DESC
      LIMIT 1
      FOR UPDATE
      `,
      [userId, tokenType],
    );
    return rows[0] ?? null;
  }

  async incrementAttempts(
    id: string,
    tx?: Queryable,
  ): Promise<VerificationTokenEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<VerificationTokenEntity>(
      `
      UPDATE verification_tokens
      SET attempts = attempts + 1,
          used_at = CASE WHEN attempts + 1 >= max_attempts THEN NOW() ELSE used_at END
      WHERE id = $1
      RETURNING ${VT_COLUMNS}
      `,
      [id],
    );
    return rows[0] ?? null;
  }

  async markUsed(id: string, tx?: Queryable): Promise<void> {
    const runner = tx ?? this.db;
    await runner.query(
      `UPDATE verification_tokens SET used_at = NOW() WHERE id = $1`,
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
