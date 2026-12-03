import { env } from "../config/env.js";
import { OAuthProvider } from "../types/auth.types.js";
import { AppError, UnauthorizedError } from "../utils/errors.js";

export interface OAuthUserProfile {
  provider: OAuthProvider;
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
}

export interface IOAuthProviderClient {
  isConfigured(provider: OAuthProvider): boolean;
  buildAuthorizationUrl(params: {
    provider: OAuthProvider;
    state: string;
    codeChallenge: string;
    nonce?: string;
  }): string;
  exchangeCodeAndFetchProfile(params: {
    provider: OAuthProvider;
    code: string;
    codeVerifier: string;
    expectedNonce?: string | null;
  }): Promise<OAuthUserProfile>;
}

export class HttpOAuthProviderClient implements IOAuthProviderClient {
  isConfigured(provider: OAuthProvider): boolean {
    if (provider === "google") {
      return Boolean(
        env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REDIRECT_URI,
      );
    }
    return Boolean(
      env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET && env.GITHUB_REDIRECT_URI,
    );
  }

  private assertConfigured(provider: OAuthProvider): void {
    if (!this.isConfigured(provider)) {
      throw new AppError(
        `${provider === "google" ? "Google" : "GitHub"} OAuth is not configured on this server`,
        503,
        "OAUTH_PROVIDER_UNCONFIGURED",
      );
    }
  }

  buildAuthorizationUrl(params: {
    provider: OAuthProvider;
    state: string;
    codeChallenge: string;
    nonce?: string;
  }): string {
    this.assertConfigured(params.provider);

    if (params.provider === "google") {
      const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      url.searchParams.set("client_id", env.GOOGLE_CLIENT_ID!);
      url.searchParams.set("redirect_uri", env.GOOGLE_REDIRECT_URI!);
      url.searchParams.set("response_type", "code");
      url.searchParams.set("scope", "openid email profile");
      url.searchParams.set("state", params.state);
      url.searchParams.set("code_challenge", params.codeChallenge);
      url.searchParams.set("code_challenge_method", "S256");
      url.searchParams.set("access_type", "online");
      url.searchParams.set("prompt", "select_account");
      if (params.nonce) {
        url.searchParams.set("nonce", params.nonce);
      }
      return url.toString();
    }

    const url = new URL("https://github.com/login/oauth/authorize");
    url.searchParams.set("client_id", env.GITHUB_CLIENT_ID!);
    url.searchParams.set("redirect_uri", env.GITHUB_REDIRECT_URI!);
    url.searchParams.set("scope", "read:user user:email");
    url.searchParams.set("state", params.state);
    url.searchParams.set("code_challenge", params.codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
    return url.toString();
  }

  async exchangeCodeAndFetchProfile(params: {
    provider: OAuthProvider;
    code: string;
    codeVerifier: string;
    expectedNonce?: string | null;
  }): Promise<OAuthUserProfile> {
    this.assertConfigured(params.provider);

    if (params.provider === "google") {
      return this.exchangeGoogle(params.code, params.codeVerifier, params.expectedNonce);
    }
    return this.exchangeGithub(params.code, params.codeVerifier);
  }

  private async exchangeGoogle(
    code: string,
    codeVerifier: string,
    expectedNonce?: string | null,
  ): Promise<OAuthUserProfile> {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID!,
        client_secret: env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: env.GOOGLE_REDIRECT_URI!,
        grant_type: "authorization_code",
        code_verifier: codeVerifier,
      }),
    });

    if (!tokenRes.ok) {
      throw new UnauthorizedError("Google OAuth token exchange failed", "OAUTH_FAILED");
    }

    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      id_token?: string;
    };

    if (!tokenJson.access_token) {
      throw new UnauthorizedError("Google OAuth missing access token", "OAUTH_FAILED");
    }

    // Verify nonce claim from ID token if returned
    if (expectedNonce && tokenJson.id_token) {
      const parts = tokenJson.id_token.split(".");
      if (parts.length === 3) {
        const claims = JSON.parse(
          Buffer.from(parts[1]!, "base64url").toString("utf8"),
        ) as { nonce?: string; aud?: string };
        if (claims.nonce !== expectedNonce || claims.aud !== env.GOOGLE_CLIENT_ID) {
          throw new UnauthorizedError("Google OIDC token verification failed", "OAUTH_FAILED");
        }
      }
    }

    const userRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    if (!userRes.ok) {
      throw new UnauthorizedError("Failed to fetch Google user profile", "OAUTH_FAILED");
    }

    const profile = (await userRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (!profile.sub || !profile.email) {
      throw new UnauthorizedError("Google profile missing email or subject", "OAUTH_FAILED");
    }

    return {
      provider: "google",
      providerAccountId: profile.sub,
      email: profile.email.trim().toLowerCase(),
      emailVerified: Boolean(profile.email_verified),
      name: profile.name?.trim() || null,
    };
  }

  private async exchangeGithub(
    code: string,
    codeVerifier: string,
  ): Promise<OAuthUserProfile> {
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: env.GITHUB_CLIENT_ID!,
        client_secret: env.GITHUB_CLIENT_SECRET!,
        redirect_uri: env.GITHUB_REDIRECT_URI!,
        code,
        code_verifier: codeVerifier,
      }),
    });

    if (!tokenRes.ok) {
      throw new UnauthorizedError("GitHub OAuth token exchange failed", "OAUTH_FAILED");
    }

    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      throw new UnauthorizedError("GitHub OAuth missing access token", "OAUTH_FAILED");
    }

    const headers = {
      Authorization: `Bearer ${tokenJson.access_token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "GoNaBase-Auth",
    };

    const [userRes, emailsRes] = await Promise.all([
      fetch("https://api.github.com/user", { headers }),
      fetch("https://api.github.com/user/emails", { headers }),
    ]);

    if (!userRes.ok || !emailsRes.ok) {
      throw new UnauthorizedError("Failed to fetch GitHub user profile", "OAUTH_FAILED");
    }

    const ghUser = (await userRes.json()) as {
      id?: number;
      name?: string | null;
      login?: string;
    };
    const ghEmails = (await emailsRes.json()) as Array<{
      email: string;
      primary: boolean;
      verified: boolean;
    }>;

    const primaryVerified =
      ghEmails.find((e) => e.primary && e.verified) ??
      ghEmails.find((e) => e.verified) ??
      ghEmails[0];

    if (!ghUser.id || !primaryVerified?.email) {
      throw new UnauthorizedError(
        "GitHub account does not expose an email address",
        "OAUTH_FAILED",
      );
    }

    return {
      provider: "github",
      providerAccountId: String(ghUser.id),
      email: primaryVerified.email.trim().toLowerCase(),
      emailVerified: Boolean(primaryVerified.verified),
      name: ghUser.name?.trim() || ghUser.login || null,
    };
  }
}
