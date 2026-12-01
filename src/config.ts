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