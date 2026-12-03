import type { CreateInput, PatchInput } from '../types/common.js';

export interface UserRecord {
    id: string;
    name: string;
    email: string;
    role: 'member' | 'admin';
    createdAt: string;
}

export type CreateUserData = CreateInput<UserRecord, 'id' | 'createdAt'>;
export type UpdateUserData = PatchInput<UserRecord, 'id' | 'email' | 'createdAt'>;

export interface Repository<TEntity extends { id: string }, TCreate, TPatch> {
    findById(id: string): Promise<TEntity | null>;
    create(data: TCreate): Promise<TEntity>;
    updateById(id: string, patch: TPatch): Promise<TEntity | null>;
}

export interface UserRepository extends Repository<UserRecord, CreateUserData, UpdateUserData> {
    findByEmail(email: string): Promise<UserRecord | null>;
}

export class InMemoryUserRepository implements UserRepository {
    private readonly users: Map<string, UserRecord> = new Map();

    async findById(id: string): Promise<UserRecord | null> {
        return this.users.get(id) ?? null;
    }

    async findByEmail(email: string): Promise<UserRecord | null> {
        for (const user of this.users.values()) {
            if (user.email === email) {
                return user;
            }
        }
        return null;
    }

    async create(data: CreateUserData): Promise<UserRecord> {
        const record: UserRecord = {
            id: crypto.randomUUID(),
            ...data,
            createdAt: new Date().toISOString(),
        };
        this.users.set(record.id, record);
        return record;
    }

    async updateById(id: string, patch: UpdateUserData): Promise<UserRecord | null> {
        const user = this.users.get(id);
        if (!user) {
            return null;
        }
        const updatedUser = { ...user, ...patch };
        this.users.set(id, updatedUser);
        return updatedUser;
    }
}