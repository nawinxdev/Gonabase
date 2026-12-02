import { Request, Response, NextFunction } from "express";
import { UserService } from "../services/user.service.js";
import { ApiResponse } from "../utils/response.js";

export class UserController {
  constructor(private readonly userService: UserService) {}

  getMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = await this.userService.getProfile(req.auth!.userId);
      ApiResponse.success(res, { user });
    } catch (error) {
      next(error);
    }
  };
}
