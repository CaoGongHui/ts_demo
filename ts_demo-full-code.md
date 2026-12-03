# ts_demo 完整代码

Node.js + TypeScript 的用户服务示例，基于原生 `node:http`，使用 zod 做参数和环境变量校验，内存仓储存储用户。开发模式用 `tsx watch src/server.ts` 运行。

## 目录结构

```
.env  (仅列出变量名，见下文)
package.json
tsconfig.json
pnpm-workspace.yaml
.gitignore
src/config.ts
src/errors.ts
src/types/common.ts
src/schemas/user.ts
src/repositories/user.repository.ts
src/services/user.service.ts
src/server.ts
```

## .env

```dotenv
NODE_ENV=<已省略>
PORT=<已省略>
SHUTDOWN_TIMEOUT_MS=<已省略>
```

## package.json

```json
{
  "name": "ts_demo",
  "version": "1.0.0",
  "description": "",
  "main": "index.js",
  "scripts": {
    "dev": "tsx watch src/server.ts",
    "typecheck": "tsc --noEmit",
    "test": "echo \"Error: no test specified\" && exit 1"
  },
  "keywords": [],
  "author": "",
  "license": "ISC",
  "devEngines": {
    "packageManager": {
      "name": "pnpm",
      "version": "12.25.1",
      "onFail": "download"
    }
  },
  "packageManager": "pnpm@12.25.1",
  "type": "module",
  "devDependencies": {
    "@types/node": "^26.6.11",
    "tsx": "^4.23.15",
    "typescript": "^7.0.2"
  },
  "dependencies": {
    "zod": "^4.6.7"
  }
}
```

## tsconfig.json

```json
{
    "compilerOptions": {
        "target": "ES2022",
        "module": "NodeNext",
        "moduleResolution": "NodeNext",
        "types": [
            "node"
        ],
        "rootDir": "./src",
        "outDir": "./dist",
        "strict": true,
        "skipLibCheck": true,
        "forceConsistentCasingInFileNames": true
    },
    "include": [
        "src/**/*"
    ]
}
```

## pnpm-workspace.yaml

```yaml
allowBuilds:
  esbuild: false
```

## .gitignore

```
# 依赖
node_modules/
.vscode

# 构建产物
dist/
*.tsbuildinfo

# 日志
logs/
*.log
npm-debug.log*
pnpm-debug.log*
yarn-debug.log*
yarn-error.log*

# 环境变量（保留示例文件）
.env
.env.*
!.env.example

# 编辑器与系统
.vscode/*
!.vscode/settings.json
!.vscode/extensions.json
.idea/
.DS_Store
Thumbs.db

# 测试与覆盖率
coverage/
.nyc_output/

# 临时文件
*.tmp
*.temp
.eslintcache
.cache/
```

## src/config.ts

```ts
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';

function loadEnvFileIfExists(filename = '.env'): void {
    const envPath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(envPath)) {
        return;
    }

    // Node.js 20.12+ / 22+ 原生支持 process.loadEnvFile，默认不会覆盖已有环境变量
    if (typeof process.loadEnvFile === 'function') {
        process.loadEnvFile(envPath);
    }
}

loadEnvFileIfExists();


const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().min(1).max(65535).default(3000),
    SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(10000),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
    console.error('环境变量验证失败:', z.flattenError(parsedEnv.error).fieldErrors);
    process.exit(1);
}

export const config = {
    env: parsedEnv.data.NODE_ENV,
    port: parsedEnv.data.PORT,
    shutdownTimeoutMs: parsedEnv.data.SHUTDOWN_TIMEOUT_MS,
} as const; //添加as const 表示这是一个只读的常量对象，防止在代码中被修改。
```

## src/errors.ts

```ts
export class HttpError extends Error {
    public readonly statusCode: number;

    constructor(statusCode: number, message: string) {
        super(message);
        this.statusCode = statusCode;
        this.name = 'HttpError';
    }
}

export class AppError extends Error {
    public readonly statusCode: number;
    public readonly code: string;

    constructor(statusCode: number, code: string, message: string) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.name = 'AppError';
    }
}

export class ConflictError extends AppError {
    constructor(message: string) {
        super(409, 'CONFLICT', message);
    }
}

export class NotFoundError extends AppError {
    constructor(message: string) {
        super(404, 'NOT_FOUND', message);
    }
}
```

## src/types/common.ts

```ts
export interface ApiResponse<T> {
    data: T;
}

export type CreateInput<T, SystemKeys extends keyof T> = Omit<T, SystemKeys>;

export type PatchInput<T, LockedKeys extends keyof T> = Partial<Omit<T, LockedKeys>>;

export type DirtyFlags<T extends Record<string, unknown>> = {
    [K in keyof T]?: boolean;
};

export type AwaitedResult<T> = T extends PromiseLike<infer U> ? AwaitedResult<U> : T;
```

## src/schemas/user.ts

```ts
import { z } from 'zod';

export const createUserSchema = z.object({
    name: z.string().trim().min(1, 'name 不能为空').max(50),
    email: z.string().trim().pipe(z.email('email 格式无效')),
    role: z.enum(['member', 'admin']).default('member'),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
```

## src/repositories/user.repository.ts

```ts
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
```

## src/services/user.service.ts

```ts
import { ConflictError, NotFoundError } from "../errors.js";
import type { UpdateUserData, UserRecord, UserRepository } from "../repositories/user.repository.js";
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

    async updateUser(id: string, patch: UpdateUserData): Promise<UserRecord> {
        const updated = await this.userRepository.updateById(id, patch);
        if (!updated) {
            throw new NotFoundError(`用户 ${id} 不存在`);
        }
        return updated;
    }
}
```

## src/server.ts

```ts
import http from 'node:http';
import { ZodError } from 'zod';
import { config } from './config.js';
import { AppError } from './errors.js';
import { InMemoryUserRepository } from './repositories/user.repository.js';
import { createUserSchema } from './schemas/user.js';
import { UserService } from './services/user.service.js';

const userRepo = new InMemoryUserRepository();
const userService = new UserService(userRepo);

function sendJson(res: http.ServerResponse, statusCode: number, data: unknown): void {
    res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
}

interface ErrorBody {
    error: {
        code: string;
        message: string;
        details?: unknown;
    };
}

// 统一的错误响应格式：{ error: { code, message, details? } }
function sendError(
    res: http.ServerResponse,
    statusCode: number,
    code: string,
    message: string,
    details?: unknown,
): void {
    const body: ErrorBody = { error: { code, message } };
    if (details !== undefined) {
        body.error.details = details;
    }
    sendJson(res, statusCode, body);
}

function handleError(res: http.ServerResponse, err: unknown): void {
    // 响应已经开始发送，无法再改状态码，只能记录日志并断开连接
    if (res.headersSent) {
        console.error('Error after headers were sent:', err);
        res.destroy();
        return;
    }

    if (err instanceof ZodError) {
        const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
        sendError(res, 400, 'VALIDATION_ERROR', '参数校验失败', details);
        return;
    }

    if (err instanceof AppError) {
        sendError(res, err.statusCode, err.code, err.message);
        return;
    }

    console.error('Unhandled error:', err);
    sendError(res, 500, 'INTERNAL_SERVER_ERROR', '服务器内部错误');
}

function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
    return new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
            const raw = Buffer.concat(chunks).toString('utf-8').trim();
            if (!raw) {
                resolve({});
                return;
            }
            try {
                resolve(JSON.parse(raw));
            } catch {
                reject(new AppError(400, 'INVALID_JSON', '请求体不是合法的 JSON'));
            }
        });
        req.on('error', (err) => reject(err));
    });
}

const server = http.createServer(async (req, res) => {
    try {
        const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);


        if (req.method === 'GET' && url.pathname === '/health') {
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ status: 'ok', env: config.env }));
            return;
        }

        if (req.method === 'POST' && url.pathname === '/users') {
            const rawBody = await readJsonBody(req);
            const input = createUserSchema.parse(rawBody);
            const user = await userService.registerUser(input);
            sendJson(res, 201, { data: user });
            return;
        }

        const userIdMatch = url.pathname.match(/^\/users\/([a-f0-9-]+)$/);
        if (req.method === 'GET' && userIdMatch) {
            const userId = userIdMatch[1];
            const user = await userService.getUserById(userId);
            sendJson(res, 200, { data: user });
            return;
        }

        throw new AppError(404, 'NOT_FOUND', '资源不存在');
    } catch (err) {
        // 错误处理本身再出错时兜底，避免变成 unhandledRejection 导致整个进程退出
        try {
            handleError(res, err);
        } catch (fatal) {
            console.error('Failed to send error response:', fatal);
            res.destroy();
        }
    }
});
let isShuttingDown = false;

async function shutdown(signal: string, exitCode = 0): Promise<void> {
    if (isShuttingDown) {
        return;
    }

    isShuttingDown = true;

    console.log(`Received ${signal}. Shutting down gracefully...`);

    const forceTimer = setTimeout(() => {
        console.error('Graceful shutdown timed out. Forcing exit.');
        process.exit(1);
    }, config.shutdownTimeoutMs);

    forceTimer.unref();

    server.close((err) => {
        if (err) {
            console.error('Error during server close:', err);
            process.exit(1);
        }
        console.log('Server closed. Exiting process.');
        clearTimeout(forceTimer);
        process.exit(exitCode);
    });
}

process.on('SIGINT', () => shutdown('SIGINT', 0));
process.on('SIGTERM', () => shutdown('SIGTERM', 0));

process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception:', err);
    shutdown('uncaughtException', 1);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
    shutdown('unhandledRejection', 1);
});

server.listen(config.port, () => {
    console.log(`Server running at http://localhost:${config.port} (${config.env})`);
});
```

