import { IUserRepository } from "../repositories/user.repository.js";
import { PublicUser, toPublicUser } from "../types/auth.types.js";
import { NotFoundError } from "../utils/errors.js";

export class UserService {
  constructor(private readonly userRepository: IUserRepository) {}

  async getProfile(userId: string): Promise<PublicUser> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }
    return toPublicUser(user);
  }
}
