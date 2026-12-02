export interface UserRecord {
    id: string;
    name: string;
    email: string;
    role: 'member' | 'admin';
    createdAt: string;
}

export interface CreateUserData {
    name: string;
    email: string;
    role: 'member' | 'admin';
}

export interface UserRepository {
    findById(id: string): Promise<UserRecord | null>;
    findByEmail(email: string): Promise<UserRecord | null>;
    create(data: CreateUserData): Promise<UserRecord>;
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
}