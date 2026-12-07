import { Queryable } from "../config/database.js";
import { MetadataMap, UserEntity, UserRole, UserStatus } from "../types/auth.types.js";

export interface CreateUserParams {
  email: string;
  name?: string | null;
  passwordHash: string | null;
  emailVerified?: boolean;
  role?: UserRole;
  isDeveloper?: boolean;
  developerCompany?: string | null;
}

export interface UpdateProfileParams {
  name?: string | null;
  bio?: string | null;
  phone?: string | null;
  location?: string | null;
  publicMetadata?: MetadataMap;
}

export interface AdminListUsersParams {
  search?: string;
  role?: UserRole;
  status?: UserStatus;
  verified?: boolean;
  mfa?: boolean;
  sort: "newest" | "oldest" | "email";
  page: number;
  limit: number;
}

export interface AdminUsersStats {
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  adminUsers: number;
  mfaEnabledUsers: number;
}

export interface AdminUpdateUserParams {
  name?: string | null;
  role?: UserRole;
  publicMetadata?: MetadataMap;
  privateMetadata?: MetadataMap;
}

const USER_COLUMNS = `
  id, email, name, password_hash, email_verified, email_verified_at,
  mfa_enabled, mfa_secret_encrypted, mfa_enabled_at, mfa_last_totp_step,
  role, status, suspended_at, suspended_reason,
  avatar_url, bio, phone, location, pending_email,
  public_metadata, private_metadata,
  is_developer, developer_company, developer_onboarded_at,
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
  updateLastTotpStep(userId: string, step: number, tx?: Queryable): Promise<void>;

  updateProfile(
    userId: string,
    params: UpdateProfileParams,
    tx?: Queryable,
  ): Promise<UserEntity | null>;
  setAvatarUrl(
    userId: string,
    avatarUrl: string | null,
    tx?: Queryable,
  ): Promise<UserEntity | null>;
  setPendingEmail(
    userId: string,
    pendingEmail: string | null,
    tx?: Queryable,
  ): Promise<UserEntity | null>;
  confirmPendingEmail(userId: string, tx?: Queryable): Promise<UserEntity | null>;
  deleteById(userId: string, tx?: Queryable): Promise<boolean>;

  adminListUsers(
    params: AdminListUsersParams,
  ): Promise<{ items: UserEntity[]; total: number; page: number; limit: number }>;
  adminGetStats(): Promise<AdminUsersStats>;
  adminUpdateUser(
    userId: string,
    params: AdminUpdateUserParams,
    tx?: Queryable,
  ): Promise<UserEntity | null>;
  adminSuspendUser(
    userId: string,
    reason: string,
    tx?: Queryable,
  ): Promise<UserEntity | null>;
  adminUnsuspendUser(userId: string, tx?: Queryable): Promise<UserEntity | null>;
  setDeveloperStatus(
    userId: string,
    isDeveloper: boolean,
    companyName?: string | null,
    tx?: Queryable,
  ): Promise<UserEntity | null>;
}

export class UserRepository implements IUserRepository {
  constructor(private readonly db: Queryable) {}

  async create(params: CreateUserParams, tx?: Queryable): Promise<UserEntity> {
    const runner = tx ?? this.db;
    const verified = params.emailVerified ?? false;
    const { rows } = await runner.query<UserEntity>(
      `
      INSERT INTO users (
        email, name, password_hash, email_verified, email_verified_at, role,
        is_developer, developer_company, developer_onboarded_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING ${USER_COLUMNS}
      `,
      [
        params.email.toLowerCase(),
        params.name ?? null,
        params.passwordHash,
        verified,
        verified ? new Date() : null,
        params.role ?? "user",
        params.isDeveloper ?? false,
        params.developerCompany ?? null,
        params.isDeveloper ? new Date() : null,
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

  async updateProfile(
    userId: string,
    params: UpdateProfileParams,
    tx?: Queryable,
  ): Promise<UserEntity | null> {
    const runner = tx ?? this.db;
    const sets: string[] = [];
    const values: unknown[] = [userId];

    if (params.name !== undefined) {
      values.push(params.name);
      sets.push(`name = $${values.length}`);
    }
    if (params.bio !== undefined) {
      values.push(params.bio);
      sets.push(`bio = $${values.length}`);
    }
    if (params.phone !== undefined) {
      values.push(params.phone);
      sets.push(`phone = $${values.length}`);
    }
    if (params.location !== undefined) {
      values.push(params.location);
      sets.push(`location = $${values.length}`);
    }
    if (params.publicMetadata !== undefined) {
      values.push(JSON.stringify(params.publicMetadata));
      sets.push(`public_metadata = $${values.length}::jsonb`);
    }

    if (sets.length === 0) {
      return this.findById(userId, tx);
    }

    const { rows } = await runner.query<UserEntity>(
      `
      UPDATE users
      SET ${sets.join(", ")}
      WHERE id = $1
      RETURNING ${USER_COLUMNS}
      `,
      values,
    );
    return rows[0] ?? null;
  }

  async setAvatarUrl(
    userId: string,
    avatarUrl: string | null,
    tx?: Queryable,
  ): Promise<UserEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<UserEntity>(
      `
      UPDATE users
      SET avatar_url = $2
      WHERE id = $1
      RETURNING ${USER_COLUMNS}
      `,
      [userId, avatarUrl],
    );
    return rows[0] ?? null;
  }

  async setPendingEmail(
    userId: string,
    pendingEmail: string | null,
    tx?: Queryable,
  ): Promise<UserEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<UserEntity>(
      `
      UPDATE users
      SET pending_email = $2
      WHERE id = $1
      RETURNING ${USER_COLUMNS}
      `,
      [userId, pendingEmail ? pendingEmail.toLowerCase() : null],
    );
    return rows[0] ?? null;
  }

  async confirmPendingEmail(userId: string, tx?: Queryable): Promise<UserEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<UserEntity>(
      `
      UPDATE users
      SET email = LOWER(pending_email),
          pending_email = NULL,
          email_verified = TRUE,
          email_verified_at = COALESCE(email_verified_at, NOW())
      WHERE id = $1 AND pending_email IS NOT NULL
      RETURNING ${USER_COLUMNS}
      `,
      [userId],
    );
    return rows[0] ?? null;
  }

  async deleteById(userId: string, tx?: Queryable): Promise<boolean> {
    const runner = tx ?? this.db;
    const { rowCount } = await runner.query(`DELETE FROM users WHERE id = $1`, [userId]);
    return (rowCount ?? 0) > 0;
  }

  async adminListUsers(
    params: AdminListUsersParams,
  ): Promise<{ items: UserEntity[]; total: number; page: number; limit: number }> {
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (params.search && params.search.trim()) {
      const escaped = params.search.trim().toLowerCase().replace(/[\\%_]/g, "\\$&");
      values.push(`%${escaped}%`);
      conditions.push(
        `(LOWER(email) LIKE $${values.length} ESCAPE '\\' OR LOWER(COALESCE(name, '')) LIKE $${values.length} ESCAPE '\\')`,
      );
    }
    if (params.role) {
      values.push(params.role);
      conditions.push(`role = $${values.length}`);
    }
    if (params.status) {
      values.push(params.status);
      conditions.push(`status = $${values.length}`);
    }
    if (params.verified !== undefined) {
      values.push(params.verified);
      conditions.push(`email_verified = $${values.length}`);
    }
    if (params.mfa !== undefined) {
      values.push(params.mfa);
      conditions.push(`mfa_enabled = $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const orderBy =
      params.sort === "oldest"
        ? "created_at ASC"
        : params.sort === "email"
          ? "LOWER(email) ASC"
          : "created_at DESC";

    const countResult = await this.db.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM users ${whereClause}`,
      values,
    );
    const total = Number(countResult.rows[0]?.total ?? 0);

    const offset = (params.page - 1) * params.limit;
    const listValues = [...values, params.limit, offset];
    const { rows } = await this.db.query<UserEntity>(
      `
      SELECT ${USER_COLUMNS}
      FROM users
      ${whereClause}
      ORDER BY ${orderBy}
      LIMIT $${listValues.length - 1} OFFSET $${listValues.length}
      `,
      listValues,
    );

    return {
      items: rows,
      total,
      page: params.page,
      limit: params.limit,
    };
  }

  async adminGetStats(): Promise<AdminUsersStats> {
    const { rows } = await this.db.query<{
      total_users: string;
      active_users: string;
      suspended_users: string;
      admin_users: string;
      mfa_enabled_users: string;
    }>(`
      SELECT
        COUNT(*)::text AS total_users,
        COUNT(*) FILTER (WHERE status = 'active')::text AS active_users,
        COUNT(*) FILTER (WHERE status = 'suspended')::text AS suspended_users,
        COUNT(*) FILTER (WHERE role = 'admin')::text AS admin_users,
        COUNT(*) FILTER (WHERE mfa_enabled = TRUE)::text AS mfa_enabled_users
      FROM users
    `);

    const r = rows[0];
    return {
      totalUsers: Number(r?.total_users ?? 0),
      activeUsers: Number(r?.active_users ?? 0),
      suspendedUsers: Number(r?.suspended_users ?? 0),
      adminUsers: Number(r?.admin_users ?? 0),
      mfaEnabledUsers: Number(r?.mfa_enabled_users ?? 0),
    };
  }

  async adminUpdateUser(
    userId: string,
    params: AdminUpdateUserParams,
    tx?: Queryable,
  ): Promise<UserEntity | null> {
    const runner = tx ?? this.db;
    const sets: string[] = [];
    const values: unknown[] = [userId];

    if (params.name !== undefined) {
      values.push(params.name);
      sets.push(`name = $${values.length}`);
    }
    if (params.role !== undefined) {
      values.push(params.role);
      sets.push(`role = $${values.length}`);
    }
    if (params.publicMetadata !== undefined) {
      values.push(JSON.stringify(params.publicMetadata));
      sets.push(`public_metadata = $${values.length}::jsonb`);
    }
    if (params.privateMetadata !== undefined) {
      values.push(JSON.stringify(params.privateMetadata));
      sets.push(`private_metadata = $${values.length}::jsonb`);
    }

    if (sets.length === 0) {
      return this.findById(userId, tx);
    }

    const { rows } = await runner.query<UserEntity>(
      `
      UPDATE users
      SET ${sets.join(", ")}
      WHERE id = $1
      RETURNING ${USER_COLUMNS}
      `,
      values,
    );
    return rows[0] ?? null;
  }

  async adminSuspendUser(
    userId: string,
    reason: string,
    tx?: Queryable,
  ): Promise<UserEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<UserEntity>(
      `
      UPDATE users
      SET status = 'suspended',
          suspended_at = NOW(),
          suspended_reason = $2
      WHERE id = $1
      RETURNING ${USER_COLUMNS}
      `,
      [userId, reason],
    );
    return rows[0] ?? null;
  }

  async adminUnsuspendUser(userId: string, tx?: Queryable): Promise<UserEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<UserEntity>(
      `
      UPDATE users
      SET status = 'active',
          suspended_at = NULL,
          suspended_reason = NULL
      WHERE id = $1
      RETURNING ${USER_COLUMNS}
      `,
      [userId],
    );
    return rows[0] ?? null;
  }

  async setDeveloperStatus(
    userId: string,
    isDeveloper: boolean,
    companyName?: string | null,
    tx?: Queryable,
  ): Promise<UserEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<UserEntity>(
      `
      UPDATE users
      SET is_developer = $2,
          developer_company = COALESCE($3, developer_company),
          developer_onboarded_at = CASE WHEN $2 THEN COALESCE(developer_onboarded_at, NOW()) ELSE NULL END
      WHERE id = $1
      RETURNING ${USER_COLUMNS}
      `,
      [userId, isDeveloper, companyName ?? null],
    );
    return rows[0] ?? null;
  }
}
