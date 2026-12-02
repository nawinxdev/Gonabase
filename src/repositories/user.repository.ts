import { Queryable } from "../config/database.js";
import { UserEntity } from "../types/auth.types.js";

export interface CreateUserParams {
  email: string;
  name?: string | null;
  passwordHash: string;
}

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
}

export class UserRepository implements IUserRepository {
  constructor(private readonly db: Queryable) {}

  async create(params: CreateUserParams, tx?: Queryable): Promise<UserEntity> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<UserEntity>(
      `
      INSERT INTO users (email, name, password_hash)
      VALUES ($1, $2, $3)
      RETURNING id, email, name, password_hash, email_verified, email_verified_at, created_at, updated_at
      `,
      [params.email.toLowerCase(), params.name ?? null, params.passwordHash],
    );
    return rows[0]!;
  }

  async findById(id: string, tx?: Queryable): Promise<UserEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<UserEntity>(
      `
      SELECT id, email, name, password_hash, email_verified, email_verified_at, created_at, updated_at
      FROM users
      WHERE id = $1
      `,
      [id],
    );
    return rows[0] ?? null;
  }

  async findByEmail(email: string, tx?: Queryable): Promise<UserEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<UserEntity>(
      `
      SELECT id, email, name, password_hash, email_verified, email_verified_at, created_at, updated_at
      FROM users
      WHERE LOWER(email) = LOWER($1)
      `,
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
      RETURNING id, email, name, password_hash, email_verified, email_verified_at, created_at, updated_at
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
      RETURNING id, email, name, password_hash, email_verified, email_verified_at, created_at, updated_at
      `,
      [userId, passwordHash],
    );
    return rows[0] ?? null;
  }
}
