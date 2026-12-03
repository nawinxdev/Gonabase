import { Queryable } from "../config/database.js";
import {
  OAuthAccountEntity,
  OAuthExchangeCodeEntity,
  OAuthProvider,
  OAuthStateEntity,
} from "../types/auth.types.js";

export interface CreateOAuthAccountParams {
  userId: string;
  provider: OAuthProvider;
  providerAccountId: string;
  providerEmail: string | null;
}

export interface CreateOAuthStateParams {
  provider: OAuthProvider;
  stateHash: string;
  codeVerifier: string;
  nonce: string | null;
  intent: "login" | "link";
  linkingUserId: string | null;
  expiresAt: Date;
}

export interface CreateOAuthExchangeCodeParams {
  codeHash: string;
  userId: string;
  provider: OAuthProvider;
  intent: "login" | "link";
  expiresAt: Date;
}

export interface IOAuthRepository {
  findAccountByProviderId(
    provider: OAuthProvider,
    providerAccountId: string,
    tx?: Queryable,
  ): Promise<OAuthAccountEntity | null>;
  findAccountsByUserId(userId: string, tx?: Queryable): Promise<OAuthAccountEntity[]>;
  linkAccount(params: CreateOAuthAccountParams, tx?: Queryable): Promise<OAuthAccountEntity>;
  unlinkAccount(userId: string, provider: OAuthProvider, tx?: Queryable): Promise<boolean>;

  createState(params: CreateOAuthStateParams, tx?: Queryable): Promise<OAuthStateEntity>;
  consumeStateForUpdate(
    stateHash: string,
    provider: OAuthProvider,
    tx?: Queryable,
  ): Promise<OAuthStateEntity | null>;

  createExchangeCode(
    params: CreateOAuthExchangeCodeParams,
    tx?: Queryable,
  ): Promise<OAuthExchangeCodeEntity>;
  consumeExchangeCodeForUpdate(
    codeHash: string,
    tx?: Queryable,
  ): Promise<OAuthExchangeCodeEntity | null>;
}

export class OAuthRepository implements IOAuthRepository {
  constructor(private readonly db: Queryable) {}

  async findAccountByProviderId(
    provider: OAuthProvider,
    providerAccountId: string,
    tx?: Queryable,
  ): Promise<OAuthAccountEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OAuthAccountEntity>(
      `
      SELECT id, user_id, provider, provider_account_id, provider_email, created_at, updated_at
      FROM oauth_accounts
      WHERE provider = $1 AND provider_account_id = $2
      `,
      [provider, providerAccountId],
    );
    return rows[0] ?? null;
  }

  async findAccountsByUserId(
    userId: string,
    tx?: Queryable,
  ): Promise<OAuthAccountEntity[]> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OAuthAccountEntity>(
      `
      SELECT id, user_id, provider, provider_account_id, provider_email, created_at, updated_at
      FROM oauth_accounts
      WHERE user_id = $1
      ORDER BY created_at ASC
      `,
      [userId],
    );
    return rows;
  }

  async linkAccount(
    params: CreateOAuthAccountParams,
    tx?: Queryable,
  ): Promise<OAuthAccountEntity> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OAuthAccountEntity>(
      `
      INSERT INTO oauth_accounts (user_id, provider, provider_account_id, provider_email)
      VALUES ($1, $2, $3, $4)
      RETURNING id, user_id, provider, provider_account_id, provider_email, created_at, updated_at
      `,
      [params.userId, params.provider, params.providerAccountId, params.providerEmail],
    );
    return rows[0]!;
  }

  async unlinkAccount(
    userId: string,
    provider: OAuthProvider,
    tx?: Queryable,
  ): Promise<boolean> {
    const runner = tx ?? this.db;
    const { rowCount } = await runner.query(
      `DELETE FROM oauth_accounts WHERE user_id = $1 AND provider = $2`,
      [userId, provider],
    );
    return (rowCount ?? 0) > 0;
  }

  async createState(
    params: CreateOAuthStateParams,
    tx?: Queryable,
  ): Promise<OAuthStateEntity> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OAuthStateEntity>(
      `
      INSERT INTO oauth_states (provider, state_hash, code_verifier, nonce, intent, linking_user_id, expires_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id, provider, state_hash, code_verifier, nonce, intent, linking_user_id, expires_at, used_at, created_at
      `,
      [
        params.provider,
        params.stateHash,
        params.codeVerifier,
        params.nonce,
        params.intent,
        params.linkingUserId,
        params.expiresAt,
      ],
    );
    return rows[0]!;
  }

  async consumeStateForUpdate(
    stateHash: string,
    provider: OAuthProvider,
    tx?: Queryable,
  ): Promise<OAuthStateEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OAuthStateEntity>(
      `
      SELECT id, provider, state_hash, code_verifier, nonce, intent, linking_user_id, expires_at, used_at, created_at
      FROM oauth_states
      WHERE state_hash = $1
        AND provider = $2
        AND used_at IS NULL
        AND expires_at > NOW()
      FOR UPDATE
      `,
      [stateHash, provider],
    );
    const state = rows[0];
    if (!state) return null;

    await runner.query(`UPDATE oauth_states SET used_at = NOW() WHERE id = $1`, [
      state.id,
    ]);
    return state;
  }

  async createExchangeCode(
    params: CreateOAuthExchangeCodeParams,
    tx?: Queryable,
  ): Promise<OAuthExchangeCodeEntity> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OAuthExchangeCodeEntity>(
      `
      INSERT INTO oauth_exchange_codes (code_hash, user_id, provider, intent, expires_at)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, code_hash, user_id, provider, intent, expires_at, used_at, created_at
      `,
      [params.codeHash, params.userId, params.provider, params.intent, params.expiresAt],
    );
    return rows[0]!;
  }

  async consumeExchangeCodeForUpdate(
    codeHash: string,
    tx?: Queryable,
  ): Promise<OAuthExchangeCodeEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OAuthExchangeCodeEntity>(
      `
      SELECT id, code_hash, user_id, provider, intent, expires_at, used_at, created_at
      FROM oauth_exchange_codes
      WHERE code_hash = $1
        AND used_at IS NULL
        AND expires_at > NOW()
      FOR UPDATE
      `,
      [codeHash],
    );
    const record = rows[0];
    if (!record) return null;

    await runner.query(`UPDATE oauth_exchange_codes SET used_at = NOW() WHERE id = $1`, [
      record.id,
    ]);
    return record;
  }
}
