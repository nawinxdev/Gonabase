import { Queryable } from "../config/database.js";
import {
  AuthMethod,
  MfaChallengeEntity,
  MfaRecoveryCodeEntity,
} from "../types/auth.types.js";

export interface CreateMfaChallengeParams {
  userId: string;
  challengeHash: string;
  authMethod: AuthMethod;
  ipAddress: string | null;
  userAgent: string | null;
  expiresAt: Date;
  maxAttempts?: number;
}

export interface IMfaRepository {
  createChallenge(
    params: CreateMfaChallengeParams,
    tx?: Queryable,
  ): Promise<MfaChallengeEntity>;
  findValidChallengeForUpdate(
    challengeHash: string,
    tx?: Queryable,
  ): Promise<MfaChallengeEntity | null>;
  incrementChallengeAttempts(
    id: string,
    tx?: Queryable,
  ): Promise<MfaChallengeEntity | null>;
  markChallengeConsumed(id: string, tx?: Queryable): Promise<void>;

  replaceRecoveryCodes(
    userId: string,
    codeHashes: string[],
    tx?: Queryable,
  ): Promise<void>;
  findActiveRecoveryCodesForUserForUpdate(
    userId: string,
    tx?: Queryable,
  ): Promise<MfaRecoveryCodeEntity[]>;
  markRecoveryCodeUsed(id: string, tx?: Queryable): Promise<void>;
  countRemainingRecoveryCodes(userId: string, tx?: Queryable): Promise<number>;
  deleteAllRecoveryCodesForUser(userId: string, tx?: Queryable): Promise<void>;
}

export class MfaRepository implements IMfaRepository {
  constructor(private readonly db: Queryable) {}

  async createChallenge(
    params: CreateMfaChallengeParams,
    tx?: Queryable,
  ): Promise<MfaChallengeEntity> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<MfaChallengeEntity>(
      `
      INSERT INTO mfa_challenges (
        user_id, challenge_hash, auth_method, ip_address, user_agent, expires_at, max_attempts
      )
      VALUES ($1, $2, $3, $4::inet, $5, $6, $7)
      RETURNING id, user_id, challenge_hash, auth_method, attempts, max_attempts,
                host(ip_address) AS ip_address, user_agent, expires_at, consumed_at, created_at
      `,
      [
        params.userId,
        params.challengeHash,
        params.authMethod,
        params.ipAddress,
        params.userAgent,
        params.expiresAt,
        params.maxAttempts ?? 5,
      ],
    );
    return rows[0]!;
  }

  async findValidChallengeForUpdate(
    challengeHash: string,
    tx?: Queryable,
  ): Promise<MfaChallengeEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<MfaChallengeEntity>(
      `
      SELECT id, user_id, challenge_hash, auth_method, attempts, max_attempts,
             host(ip_address) AS ip_address, user_agent, expires_at, consumed_at, created_at
      FROM mfa_challenges
      WHERE challenge_hash = $1
        AND consumed_at IS NULL
        AND expires_at > NOW()
      FOR UPDATE
      `,
      [challengeHash],
    );
    return rows[0] ?? null;
  }

  async incrementChallengeAttempts(
    id: string,
    tx?: Queryable,
  ): Promise<MfaChallengeEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<MfaChallengeEntity>(
      `
      UPDATE mfa_challenges
      SET attempts = attempts + 1,
          consumed_at = CASE WHEN attempts + 1 >= max_attempts THEN NOW() ELSE consumed_at END
      WHERE id = $1
      RETURNING id, user_id, challenge_hash, auth_method, attempts, max_attempts,
                host(ip_address) AS ip_address, user_agent, expires_at, consumed_at, created_at
      `,
      [id],
    );
    return rows[0] ?? null;
  }

  async markChallengeConsumed(id: string, tx?: Queryable): Promise<void> {
    const runner = tx ?? this.db;
    await runner.query(
      `UPDATE mfa_challenges SET consumed_at = NOW() WHERE id = $1`,
      [id],
    );
  }

  async replaceRecoveryCodes(
    userId: string,
    codeHashes: string[],
    tx?: Queryable,
  ): Promise<void> {
    const runner = tx ?? this.db;
    await runner.query(`DELETE FROM mfa_recovery_codes WHERE user_id = $1`, [userId]);
    if (codeHashes.length === 0) return;

    await runner.query(
      `
      INSERT INTO mfa_recovery_codes (user_id, code_hash)
      SELECT $1, unnest($2::text[])
      `,
      [userId, codeHashes],
    );
  }

  async findActiveRecoveryCodesForUserForUpdate(
    userId: string,
    tx?: Queryable,
  ): Promise<MfaRecoveryCodeEntity[]> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<MfaRecoveryCodeEntity>(
      `
      SELECT id, user_id, code_hash, used_at, created_at
      FROM mfa_recovery_codes
      WHERE user_id = $1 AND used_at IS NULL
      FOR UPDATE
      `,
      [userId],
    );
    return rows;
  }

  async markRecoveryCodeUsed(id: string, tx?: Queryable): Promise<void> {
    const runner = tx ?? this.db;
    await runner.query(
      `UPDATE mfa_recovery_codes SET used_at = NOW() WHERE id = $1 AND used_at IS NULL`,
      [id],
    );
  }

  async countRemainingRecoveryCodes(userId: string, tx?: Queryable): Promise<number> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<{ count: string }>(
      `
      SELECT COUNT(*)::text AS count
      FROM mfa_recovery_codes
      WHERE user_id = $1 AND used_at IS NULL
      `,
      [userId],
    );
    return Number(rows[0]?.count ?? 0);
  }

  async deleteAllRecoveryCodesForUser(userId: string, tx?: Queryable): Promise<void> {
    const runner = tx ?? this.db;
    await runner.query(`DELETE FROM mfa_recovery_codes WHERE user_id = $1`, [userId]);
  }
}
