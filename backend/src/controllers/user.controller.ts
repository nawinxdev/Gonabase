import { Request, Response, NextFunction } from "express";
import { UserService } from "../services/user.service.js";
import { LoginHistoryService } from "../services/login-history.service.js";
import { ApiResponse } from "../utils/response.js";
import { clearTrustedDeviceCookie } from "../utils/cookies.js";
import { LoginHistoryQuery } from "../schemas/advanced-auth.schemas.js";

export class UserController {
  constructor(
    private readonly userService: UserService,
    private readonly loginHistoryService: LoginHistoryService,
  ) {}

  getMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = await this.userService.getProfile(req.auth!.userId);
      ApiResponse.success(res, { user });
    } catch (error) {
      next(error);
    }
  };

  updatePassword = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      await this.userService.updatePassword(
        req.auth!.userId,
        req.auth!.sessionId,
        req.body,
      );
      clearTrustedDeviceCookie(res);
      ApiResponse.success(res, null, "Password updated successfully");
    } catch (error) {
      next(error);
    }
  };

  getLoginHistory = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const query = req.query as unknown as LoginHistoryQuery;
      const history = await this.loginHistoryService.listUserHistory(req.auth!.userId, {
        page: Number(query.page ?? 1),
        limit: Number(query.limit ?? 15),
        status: query.status,
        authMethod: query.authMethod,
      });
      ApiResponse.success(res, history);
    } catch (error) {
      next(error);
    }
  };
}
