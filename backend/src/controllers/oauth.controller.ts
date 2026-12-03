import { Request, Response, NextFunction } from "express";
import { OAuthService } from "../services/oauth.service.js";
import { ApiResponse } from "../utils/response.js";
import { OAuthProvider } from "../types/auth.types.js";
import { extractRequestMeta, respondWithLoginResult } from "./auth.controller.js";
import { env } from "../config/env.js";
import { AppError } from "../utils/errors.js";

export class OAuthController {
  constructor(private readonly oauthService: OAuthService) {}

  getProviders = async (
    _req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const providers = this.oauthService.getConfiguredProviders();
      ApiResponse.success(res, { providers });
    } catch (error) {
      next(error);
    }
  };

  startLogin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const provider = req.params.provider as OAuthProvider;
      const url = await this.oauthService.startAuthorization(provider, "login", null);
      res.redirect(302, url);
    } catch (error) {
      next(error);
    }
  };

  startLink = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const provider = req.params.provider as OAuthProvider;
      const authorizationUrl = await this.oauthService.startAuthorization(
        provider,
        "link",
        req.auth!.userId,
      );
      ApiResponse.success(res, { authorizationUrl });
    } catch (error) {
      next(error);
    }
  };

  callback = async (req: Request, res: Response): Promise<void> => {
    const provider = req.params.provider as OAuthProvider;
    const errorParam = req.query.error as string | undefined;
    const code = req.query.code as string | undefined;
    const state = req.query.state as string | undefined;

    if (errorParam || !code || !state) {
      const reason = errorParam || "OAuth authorization cancelled or incomplete";
      res.redirect(
        302,
        `${env.CLIENT_URL}/oauth/callback?error=${encodeURIComponent(reason)}`,
      );
      return;
    }

    try {
      const { redirectUrl } = await this.oauthService.handleCallback(
        provider,
        code,
        state,
        extractRequestMeta(req),
      );
      res.redirect(302, redirectUrl);
    } catch (error) {
      const message =
        error instanceof AppError
          ? error.message
          : "OAuth authentication failed. Please try again.";
      res.redirect(
        302,
        `${env.CLIENT_URL}/oauth/callback?error=${encodeURIComponent(message)}`,
      );
    }
  };

  exchange = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.oauthService.exchangeCode(
        req.body.code,
        extractRequestMeta(req),
      );
      respondWithLoginResult(res, result, "OAuth sign-in successful");
    } catch (error) {
      next(error);
    }
  };

  unlink = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const provider = req.params.provider as OAuthProvider;
      await this.oauthService.unlinkProvider(
        req.auth!.userId,
        provider,
        extractRequestMeta(req),
      );
      ApiResponse.success(res, null, `${provider} account unlinked`);
    } catch (error) {
      next(error);
    }
  };
}
