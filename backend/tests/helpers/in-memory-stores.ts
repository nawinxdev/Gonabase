import crypto from "node:crypto";
import {
  CreateUserParams,
  IUserRepository,
} from "../../src/repositories/user.repository.js";
import {
  CreateSessionParams,
  ISessionRepository,
} from "../../src/repositories/session.repository.js";
import {
  CreateRefreshTokenParams,
  IRefreshTokenRepository,
} from "../../src/repositories/refresh-token.repository.js";
import {
  CreateVerificationTokenParams,
  IVerificationTokenRepository,
} from "../../src/repositories/verification-token.repository.js";
import { IEmailService } from "../../src/services/email.service.js";
import {
  RefreshTokenEntity,
  SessionEntity,
  UserEntity,
  VerificationTokenEntity,
  VerificationTokenType,
} from "../../src/types/auth.types.js";

export class InMemoryUserRepository implements IUserRepository {
  private users = new Map<string, UserEntity>();

  async create(params: CreateUserParams): Promise<UserEntity> {
    const lower = params.email.toLowerCase();
    for (const existing of this.users.values()) {
      if (existing.email.toLowerCase() === lower) {
        const err = new Error("duplicate key value violates unique constraint") as Error & {
          code: string;
          constraint: string;
        };
        err.code = "23505";
        err.constraint = "users_email_lower_uidx";
        throw err;
      }
    }

    const now = new Date();
    const user: UserEntity = {
      id: crypto.randomUUID(),
      email: lower,
      name: params.name ?? null,
      password_hash: params.passwordHash,
      email_verified: false,
      email_verified_at: null,
      created_at: now,
      updated_at: now,
    };
    this.users.set(user.id, user);
    return { ...user };
  }

  async findById(id: string): Promise<UserEntity | null> {
    const user = this.users.get(id);
    return user ? { ...user } : null;
  }

  async findByEmail(email: string): Promise<UserEntity | null> {
    const lower = email.toLowerCase();
    for (const user of this.users.values()) {
      if (user.email.toLowerCase() === lower) {
        return { ...user };
      }
    }
    return null;
  }

  async markEmailVerified(userId: string): Promise<UserEntity | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.email_verified = true;
    user.email_verified_at = user.email_verified_at ?? new Date();
    user.updated_at = new Date();
    return { ...user };
  }

  async updatePasswordHash(
    userId: string,
    passwordHash: string,
  ): Promise<UserEntity | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.password_hash = passwordHash;
    user.updated_at = new Date();
    return { ...user };
  }
}

export class InMemorySessionRepository implements ISessionRepository {
  private sessions = new Map<string, SessionEntity>();

  async create(params: CreateSessionParams): Promise<SessionEntity> {
    const now = new Date();
    const session: SessionEntity = {
      id: crypto.randomUUID(),
      user_id: params.userId,
      ip_address: params.ipAddress,
      user_agent: params.userAgent,
      expires_at: params.expiresAt,
      revoked_at: null,
      last_used_at: now,
      created_at: now,
    };
    this.sessions.set(session.id, session);
    return { ...session };
  }

  async findById(id: string): Promise<SessionEntity | null> {
    const session = this.sessions.get(id);
    return session ? { ...session } : null;
  }

  async findActiveById(id: string): Promise<SessionEntity | null> {
    const session = this.sessions.get(id);
    if (!session || session.revoked_at !== null || session.expires_at.getTime() <= Date.now()) {
      return null;
    }
    return { ...session };
  }

  async findActiveByUserId(userId: string): Promise<SessionEntity[]> {
    const now = Date.now();
    return Array.from(this.sessions.values())
      .filter(
        (s) => s.user_id === userId && s.revoked_at === null && s.expires_at.getTime() > now,
      )
      .sort((a, b) => b.last_used_at.getTime() - a.last_used_at.getTime())
      .map((s) => ({ ...s }));
  }

  async touchLastUsed(id: string, expiresAt?: Date): Promise<void> {
    const session = this.sessions.get(id);
    if (!session) return;
    session.last_used_at = new Date();
    if (expiresAt) {
      session.expires_at = expiresAt;
    }
  }

  async revokeById(id: string): Promise<boolean> {
    const session = this.sessions.get(id);
    if (!session || session.revoked_at !== null) return false;
    session.revoked_at = new Date();
    return true;
  }

  async revokeAllForUser(userId: string): Promise<number> {
    let count = 0;
    const now = new Date();
    for (const session of this.sessions.values()) {
      if (session.user_id === userId && session.revoked_at === null) {
        session.revoked_at = now;
        count++;
      }
    }
    return count;
  }
}

export class InMemoryRefreshTokenRepository implements IRefreshTokenRepository {
  private tokens = new Map<string, RefreshTokenEntity>();

  async create(params: CreateRefreshTokenParams): Promise<RefreshTokenEntity> {
    const record: RefreshTokenEntity = {
      id: crypto.randomUUID(),
      session_id: params.sessionId,
      user_id: params.userId,
      token_hash: params.tokenHash,
      replaced_by_token_id: null,
      expires_at: params.expiresAt,
      revoked_at: null,
      created_at: new Date(),
    };
    this.tokens.set(record.id, record);
    return { ...record };
  }

  async findByTokenHash(tokenHash: string): Promise<RefreshTokenEntity | null> {
    for (const token of this.tokens.values()) {
      if (token.token_hash === tokenHash) {
        return { ...token };
      }
    }
    return null;
  }

  async findByTokenHashForUpdate(tokenHash: string): Promise<RefreshTokenEntity | null> {
    return this.findByTokenHash(tokenHash);
  }

  async markRotated(tokenId: string, replacedByTokenId: string): Promise<void> {
    const token = this.tokens.get(tokenId);
    if (!token) return;
    token.revoked_at = new Date();
    token.replaced_by_token_id = replacedByTokenId;
  }

  async revokeAllForSession(sessionId: string): Promise<number> {
    let count = 0;
    const now = new Date();
    for (const token of this.tokens.values()) {
      if (token.session_id === sessionId && token.revoked_at === null) {
        token.revoked_at = now;
        count++;
      }
    }
    return count;
  }

  async revokeAllForUser(userId: string): Promise<number> {
    let count = 0;
    const now = new Date();
    for (const token of this.tokens.values()) {
      if (token.user_id === userId && token.revoked_at === null) {
        token.revoked_at = now;
        count++;
      }
    }
    return count;
  }
}

export class InMemoryVerificationTokenRepository
  implements IVerificationTokenRepository
{
  private tokens = new Map<string, VerificationTokenEntity>();

  async create(
    params: CreateVerificationTokenParams,
  ): Promise<VerificationTokenEntity> {
    const record: VerificationTokenEntity = {
      id: crypto.randomUUID(),
      user_id: params.userId,
      token_type: params.tokenType,
      token_hash: params.tokenHash,
      expires_at: params.expiresAt,
      used_at: null,
      created_at: new Date(),
    };
    this.tokens.set(record.id, record);
    return { ...record };
  }

  async findValidByHash(
    tokenHash: string,
    tokenType: VerificationTokenType,
  ): Promise<VerificationTokenEntity | null> {
    const now = Date.now();
    for (const token of this.tokens.values()) {
      if (
        token.token_hash === tokenHash &&
        token.token_type === tokenType &&
        token.used_at === null &&
        token.expires_at.getTime() > now
      ) {
        return { ...token };
      }
    }
    return null;
  }

  async markUsed(id: string): Promise<void> {
    const token = this.tokens.get(id);
    if (token) {
      token.used_at = new Date();
    }
  }

  async invalidateAllForUser(
    userId: string,
    tokenType: VerificationTokenType,
  ): Promise<void> {
    const now = new Date();
    for (const token of this.tokens.values()) {
      if (
        token.user_id === userId &&
        token.token_type === tokenType &&
        token.used_at === null
      ) {
        token.used_at = now;
      }
    }
  }
}

export class MockEmailService implements IEmailService {
  public verificationEmails: Array<{ email: string; token: string }> = [];
  public passwordResetEmails: Array<{ email: string; token: string }> = [];

  async sendVerificationEmail(email: string, rawToken: string): Promise<void> {
    this.verificationEmails.push({ email, token: rawToken });
  }

  async sendPasswordResetEmail(email: string, rawToken: string): Promise<void> {
    this.passwordResetEmails.push({ email, token: rawToken });
  }
}
