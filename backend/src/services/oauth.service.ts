import { env } from "../config/env.js";
import { IUserRepository } from "../repositories/user.repository.js";
import { IOAuthRepository } from "../repositories/oauth.repository.js";
import { TokenService } from "./token.service.js";
import { AuthService, TransactionRunner } from "./auth.service.js";
import { LoginHistoryService } from "./login-history.service.js";
import { IOAuthProviderClient } from "./oauth-client.service.js";
import {
  LoginFlowResult,
  OAuthProvider,
  RequestMeta,
} from "../types/auth.types.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "../utils/errors.js";
import { generatePkcePair } from "../utils/crypto.js";

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const OAUTH_EXCHANGE_TTL_MS = 60 * 1000;

export class OAuthService {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly oauthRepository: IOAuthRepository,
    private readonly tokenService: TokenService,
    private readonly authService: AuthService,
    private readonly loginHistoryService: LoginHistoryService,
    private readonly oauthClient: IOAuthProviderClient,
    private readonly withTransaction: TransactionRunner,
  ) {}

  getConfiguredProviders(): { google: boolean; github: boolean } {
    return {
      google: this.oauthClient.isConfigured("google"),
      github: this.oauthClient.isConfigured("github"),
    };
  }

  async startAuthorization(
    provider: OAuthProvider,
    intent: "login" | "link" = "login",
    linkingUserId: string | null = null,
  ): Promise<string> {
    const { rawToken: state, tokenHash: stateHash } =
      this.tokenService.generateOpaqueToken();
    const { codeVerifier, codeChallenge } = generatePkcePair();
    const nonce =
      provider === "google" ? this.tokenService.generateOpaqueToken(16).rawToken : null;

    await this.oauthRepository.createState({
      provider,
      stateHash,
      codeVerifier,
      nonce,
      intent,
      linkingUserId,
      expiresAt: new Date(Date.now() + OAUTH_STATE_TTL_MS),
    });

    return this.oauthClient.buildAuthorizationUrl({
      provider,
      state,
      codeChallenge,
      nonce: nonce ?? undefined,
    });
  }

  async handleCallback(
    provider: OAuthProvider,
    code: string,
    state: string,
    meta: RequestMeta,
  ): Promise<{ redirectUrl: string }> {
    const stateHash = this.tokenService.hashOpaqueToken(state);

    const stateRecord = await this.withTransaction((tx) =>
      this.oauthRepository.consumeStateForUpdate(stateHash, provider, tx),
    );

    if (!stateRecord) {
      throw new UnauthorizedError("Invalid or expired OAuth state", "INVALID_OAUTH_STATE");
    }

    const profile = await this.oauthClient.exchangeCodeAndFetchProfile({
      provider,
      code,
      codeVerifier: stateRecord.code_verifier,
      expectedNonce: stateRecord.nonce,
    });

    if (!profile.emailVerified) {
      throw new ForbiddenError(
        `Your ${provider} email address must be verified before signing in.`,
        "OAUTH_EMAIL_UNVERIFIED",
      );
    }

    if (stateRecord.intent === "link") {
      if (!stateRecord.linking_user_id) {
        throw new UnauthorizedError("Missing user context for account linking");
      }

      const existingLink = await this.oauthRepository.findAccountByProviderId(
        provider,
        profile.providerAccountId,
      );
      if (existingLink && existingLink.user_id !== stateRecord.linking_user_id) {
        throw new ConflictError(
          `This ${provider} account is already linked to another GoNaBase user.`,
          "OAUTH_ALREADY_LINKED",
        );
      }

      if (!existingLink) {
        await this.withTransaction(async (tx) => {
          await this.oauthRepository.linkAccount(
            {
              userId: stateRecord.linking_user_id!,
              provider,
              providerAccountId: profile.providerAccountId,
              providerEmail: profile.email,
            },
            tx,
          );
          await this.loginHistoryService.recordEvent(
            {
              userId: stateRecord.linking_user_id!,
              emailAttempted: profile.email,
              eventType: "oauth_linked",
              authMethod: provider,
              status: "success",
              meta,
            },
            tx,
          );
        });
      }

      return {
        redirectUrl: `${env.CLIENT_URL}/oauth/callback?linked=${encodeURIComponent(provider)}`,
      };
    }

    // Login / Auto-link flow
    const userId = await this.withTransaction(async (tx) => {
      const existingOAuth = await this.oauthRepository.findAccountByProviderId(
        provider,
        profile.providerAccountId,
        tx,
      );
      if (existingOAuth) {
        return existingOAuth.user_id;
      }

      let user = await this.userRepository.findByEmail(profile.email, tx);
      if (!user) {
        user = await this.userRepository.create(
          {
            email: profile.email,
            name: profile.name,
            passwordHash: null,
            emailVerified: true,
            role: env.ADMIN_EMAILS.includes(profile.email) ? "admin" : "user",
          },
          tx,
        );
      } else if (!user.email_verified) {
        user = (await this.userRepository.markEmailVerified(user.id, tx)) ?? user;
      }

      await this.oauthRepository.linkAccount(
        {
          userId: user.id,
          provider,
          providerAccountId: profile.providerAccountId,
          providerEmail: profile.email,
        },
        tx,
      );

      return user.id;
    });

    const { rawToken: exchangeCode, tokenHash: codeHash } =
      this.tokenService.generateOpaqueToken();

    await this.oauthRepository.createExchangeCode({
      codeHash,
      userId,
      provider,
      intent: "login",
      expiresAt: new Date(Date.now() + OAUTH_EXCHANGE_TTL_MS),
    });

    return {
      redirectUrl: `${env.CLIENT_URL}/oauth/callback?code=${encodeURIComponent(exchangeCode)}`,
    };
  }

  async exchangeCode(rawCode: string, meta: RequestMeta): Promise<LoginFlowResult> {
    const codeHash = this.tokenService.hashOpaqueToken(rawCode);

    const record = await this.withTransaction((tx) =>
      this.oauthRepository.consumeExchangeCodeForUpdate(codeHash, tx),
    );
    if (!record) {
      throw new UnauthorizedError(
        "Invalid or expired OAuth exchange code",
        "INVALID_OAUTH_CODE",
      );
    }

    const user = await this.userRepository.findById(record.user_id);
    if (!user) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }

    return this.authService.completePrimaryLogin(user, record.provider, meta);
  }

  async unlinkProvider(
    userId: string,
    provider: OAuthProvider,
    meta: RequestMeta,
  ): Promise<void> {
    const [user, accounts] = await Promise.all([
      this.userRepository.findById(userId),
      this.oauthRepository.findAccountsByUserId(userId),
    ]);

    if (!user) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }

    const target = accounts.find((a) => a.provider === provider);
    if (!target) {
      throw new NotFoundError(
        `${provider} account is not linked`,
        "OAUTH_NOT_LINKED",
      );
    }

    const otherAuthMethodsCount =
      (user.password_hash ? 1 : 0) + accounts.filter((a) => a.provider !== provider).length;
    if (otherAuthMethodsCount === 0) {
      throw new ValidationError(
        "Set a password or link another sign-in provider before removing your last login method.",
      );
    }

    await this.withTransaction(async (tx) => {
      await this.oauthRepository.unlinkAccount(userId, provider, tx);
      await this.loginHistoryService.recordEvent(
        {
          userId,
          emailAttempted: user.email,
          eventType: "oauth_unlinked",
          authMethod: provider,
          status: "success",
          meta,
        },
        tx,
      );
    });
  }
}
