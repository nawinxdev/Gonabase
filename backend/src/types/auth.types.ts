export interface UserEntity {
  id: string;
  email: string;
  name: string | null;
  password_hash: string;
  email_verified: boolean;
  email_verified_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string | null;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export function toPublicUser(user: UserEntity): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    emailVerified: user.email_verified,
    emailVerifiedAt: user.email_verified_at ? user.email_verified_at.toISOString() : null,
    createdAt: user.created_at.toISOString(),
    updatedAt: user.updated_at.toISOString(),
  };
}

export interface SessionEntity {
  id: string;
  user_id: string;
  ip_address: string | null;
  user_agent: string | null;
  expires_at: Date;
  revoked_at: Date | null;
  last_used_at: Date;
  created_at: Date;
}

export interface PublicSession {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  expiresAt: string;
  lastUsedAt: string;
  createdAt: string;
  isCurrent: boolean;
}

export interface RefreshTokenEntity {
  id: string;
  session_id: string;
  user_id: string;
  token_hash: string;
  replaced_by_token_id: string | null;
  expires_at: Date;
  revoked_at: Date | null;
  created_at: Date;
}

export type VerificationTokenType = "email_verification" | "password_reset";

export interface VerificationTokenEntity {
  id: string;
  user_id: string;
  token_type: VerificationTokenType;
  token_hash: string;
  expires_at: Date;
  used_at: Date | null;
  created_at: Date;
}

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  email: string;
  emailVerified: boolean;
  type: "access";
}

export interface AuthContext {
  userId: string;
  sessionId: string;
  email: string;
  emailVerified: boolean;
}

export interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}
