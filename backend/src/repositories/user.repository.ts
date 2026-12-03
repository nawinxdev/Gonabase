import { Queryable } from "../config/database.js";
import { UserEntity } from "../types/auth.types.js";

export interface CreateUserParams {
  email: string;
  name?: string | null;
  passwordHash: string | null;
  emailVerified?: boolean;
}

const USER_COLUMNS = `
  id, email, name, password_hash, email_verified, email_verified_at,
  mfa_enabled, mfa_secret_encrypted, mfa_enabled_at, mfa_last_totp_step,
  created_at, updated_at
`;

export interface IUserRepository {
  create(params: CreateUserParams, tx?: Queryable): Promise<UserEntity>;
  findById(id: string, tx?: Queryable): Promise<UserEntity | null>;
  findByEmail(email: string, tx?: Queryable): Promise<UserEntity | null>;
  markEmailVerified(userId: string, tx?: Queryable): Promise<UserEntity | null>;
  updatePasswordHash(
    userId: string,
    passwordHash: string,
    tx?: Queryable,
  ): Promise<UserEntity | null>;
  setMfaSecret(
    userId: string,
    encryptedSecret: string | null,
    tx?: Queryable,
  ): Promise<UserEntity | null>;
  enableMfa(
    userId: string,
    lastTotpStep: number,
    tx?: Queryable,
  ): Promise<UserEntity | null>;
  disableMfa(userId: string, tx?: Queryable): Promise<UserEntity | null>;
  updateLastTotpStep(
    userId: string,
    step: number,
    tx?: Queryable,
  ): Promise<void>;
}

export class UserRepository implements IUserRepository {
  constructor(private readonly db: Queryable) {}

  async create(params: CreateUserParams, tx?: Queryable): Promise<UserEntity> {
    const runner = tx ?? this.db;
    const verified = params.emailVerified ?? false;
    const { rows } = await runner.query<UserEntity>(
      `
      INSERT INTO users (email, name, password_hash, email_verified, email_verified_at)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING ${USER_COLUMNS}
      `,
      [
        params.email.toLowerCase(),
        params.name ?? null,
        params.passwordHash,
        verified,
        verified ? new Date() : null,
      ],
    );
    return rows[0]!;
  }

  async findById(id: string, tx?: Queryable): Promise<UserEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<UserEntity>(
      `SELECT ${USER_COLUMNS} FROM users WHERE id = $1`,
      [id],
    );
    return rows[0] ?? null;
  }

  async findByEmail(email: string, tx?: Queryable): Promise<UserEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<UserEntity>(
      `SELECT ${USER_COLUMNS} FROM users WHERE LOWER(email) = LOWER($1)`,
      [email],
    );
    return rows[0] ?? null;
  }

  async markEmailVerified(userId: string, tx?: Queryable): Promise<UserEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<UserEntity>(
      `
      UPDATE users
      SET email_verified = TRUE,
          email_verified_at = COALESCE(email_verified_at, NOW())
      WHERE id = $1
      RETURNING ${USER_COLUMNS}
      `,
      [userId],
    );
    return rows[0] ?? null;
  }

  async updatePasswordHash(
    userId: string,
    passwordHash: string,
    tx?: Queryable,
  ): Promise<UserEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<UserEntity>(
      `
      UPDATE users
      SET password_hash = $2
      WHERE id = $1
      RETURNING ${USER_COLUMNS}
      `,
      [userId, passwordHash],
    );
    return rows[0] ?? null;
  }

  async setMfaSecret(
    userId: string,
    encryptedSecret: string | null,
    tx?: Queryable,
  ): Promise<UserEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<UserEntity>(
      `
      UPDATE users
      SET mfa_secret_encrypted = $2
      WHERE id = $1
      RETURNING ${USER_COLUMNS}
      `,
      [userId, encryptedSecret],
    );
    return rows[0] ?? null;
  }

  async enableMfa(
    userId: string,
    lastTotpStep: number,
    tx?: Queryable,
  ): Promise<UserEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<UserEntity>(
      `
      UPDATE users
      SET mfa_enabled = TRUE,
          mfa_enabled_at = COALESCE(mfa_enabled_at, NOW()),
          mfa_last_totp_step = $2
      WHERE id = $1
      RETURNING ${USER_COLUMNS}
      `,
      [userId, lastTotpStep],
    );
    return rows[0] ?? null;
  }

  async disableMfa(userId: string, tx?: Queryable): Promise<UserEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<UserEntity>(
      `
      UPDATE users
      SET mfa_enabled = FALSE,
          mfa_secret_encrypted = NULL,
          mfa_enabled_at = NULL,
          mfa_last_totp_step = NULL
      WHERE id = $1
      RETURNING ${USER_COLUMNS}
      `,
      [userId],
    );
    return rows[0] ?? null;
  }

  async updateLastTotpStep(userId: string, step: number, tx?: Queryable): Promise<void> {
    const runner = tx ?? this.db;
    await runner.query(
      `UPDATE users SET mfa_last_totp_step = $2 WHERE id = $1`,
      [userId, step],
    );
  }
}
