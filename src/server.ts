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