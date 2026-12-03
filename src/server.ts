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
        if (err instanceof ZodError) {
            sendJson(res, 400, {
                error: {
                    code: 'VALIDATION_ERROR',
                    message: '参数校验失败',
                    details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
                },
            });
            return;
        }
        if (err instanceof AppError) {
            sendJson(res, err.statusCode, { error: err.code, message: err.message });
            return;
        }

        console.error('Unhandled error:', err);
        sendJson(res, 500, {
            error: { code: 'INTERNAL_SERVER_ERROR', message: '服务器内部错误' },
        });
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