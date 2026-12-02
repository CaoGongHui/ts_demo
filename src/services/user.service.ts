import { ConflictError, NotFoundError } from "../errors.js";
import type { UserRecord, UserRepository } from "../repositories/user.repository.js";
import type { CreateUserInput } from '../schemas/user.js';

export class UserService {
    constructor(private readonly userRepository: UserRepository) { }

    async registerUser(input: CreateUserInput): Promise<UserRecord> {
        const normalizedEmail = input.email.toLowerCase();
        const existing = await this.userRepository.findByEmail(normalizedEmail);
        if (existing) {
            throw new ConflictError(`Email ${normalizedEmail} 已被注册`);
        }

        return this.userRepository.create({
            name: input.name,
            email: normalizedEmail,
            role: input.role,
        });
    }

    async getUserById(id: string): Promise<UserRecord> {
        const user = await this.userRepository.findById(id);
        if (!user) {
            throw new NotFoundError(`用户 ${id} 不存在`);
        }
        return user;
    }
}