import { Queryable } from "../config/database.js";
import { RefreshTokenEntity } from "../types/auth.types.js";

export interface CreateRefreshTokenParams {
  sessionId: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface IRefreshTokenRepository {
  create(params: CreateRefreshTokenParams, tx?: Queryable): Promise<RefreshTokenEntity>;
  findByTokenHash(tokenHash: string, tx?: Queryable): Promise<RefreshTokenEntity | null>;
  findByTokenHashForUpdate(
    tokenHash: string,
    tx?: Queryable,
  ): Promise<RefreshTokenEntity | null>;
  markRotated(tokenId: string, replacedByTokenId: string, tx?: Queryable): Promise<void>;
  revokeAllForSession(sessionId: string, tx?: Queryable): Promise<number>;
  revokeAllForUser(userId: string, tx?: Queryable): Promise<number>;
}

export class RefreshTokenRepository implements IRefreshTokenRepository {
  constructor(private readonly db: Queryable) {}

  async create(
    params: CreateRefreshTokenParams,
    tx?: Queryable,
  ): Promise<RefreshTokenEntity> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<RefreshTokenEntity>(
      `
      INSERT INTO refresh_tokens (session_id, user_id, token_hash, expires_at)
      VALUES ($1, $2, $3, $4)
      RETURNING id, session_id, user_id, token_hash, replaced_by_token_id, expires_at, revoked_at, created_at
      `,
      [params.sessionId, params.userId, params.tokenHash, params.expiresAt],
    );
    return rows[0]!;
  }

  async findByTokenHash(
    tokenHash: string,
    tx?: Queryable,
  ): Promise<RefreshTokenEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<RefreshTokenEntity>(
      `
      SELECT id, session_id, user_id, token_hash, replaced_by_token_id, expires_at, revoked_at, created_at
      FROM refresh_tokens
      WHERE token_hash = $1
      `,
      [tokenHash],
    );
    return rows[0] ?? null;
  }

  async findByTokenHashForUpdate(
    tokenHash: string,
    tx?: Queryable,
  ): Promise<RefreshTokenEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<RefreshTokenEntity>(
      `
      SELECT id, session_id, user_id, token_hash, replaced_by_token_id, expires_at, revoked_at, created_at
      FROM refresh_tokens
      WHERE token_hash = $1
      FOR UPDATE
      `,
      [tokenHash],
    );
    return rows[0] ?? null;
  }

  async markRotated(
    tokenId: string,
    replacedByTokenId: string,
    tx?: Queryable,
  ): Promise<void> {
    const runner = tx ?? this.db;
    await runner.query(
      `
      UPDATE refresh_tokens
      SET revoked_at = NOW(),
          replaced_by_token_id = $2
      WHERE id = $1
      `,
      [tokenId, replacedByTokenId],
    );
  }

  async revokeAllForSession(sessionId: string, tx?: Queryable): Promise<number> {
    const runner = tx ?? this.db;
    const { rowCount } = await runner.query(
      `
      UPDATE refresh_tokens
      SET revoked_at = NOW()
      WHERE session_id = $1 AND revoked_at IS NULL
      `,
      [sessionId],
    );
    return rowCount ?? 0;
  }

  async revokeAllForUser(userId: string, tx?: Queryable): Promise<number> {
    const runner = tx ?? this.db;
    const { rowCount } = await runner.query(
      `
      UPDATE refresh_tokens
      SET revoked_at = NOW()
      WHERE user_id = $1 AND revoked_at IS NULL
      `,
      [userId],
    );
    return rowCount ?? 0;
  }
}
