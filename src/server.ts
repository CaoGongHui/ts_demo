import http from 'node:http';
import { HttpError } from './errors.js';
import { config } from './config.js';

function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
    return new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => {
            chunks.push(chunk);
        });
        req.on('end', () => {
            const raw = Buffer.concat(chunks).toString('utf-8').trim();
            if (!raw) {
                resolve({});
                return;
            }
            try {
                resolve(JSON.parse(raw));
            } catch {
                reject(new HttpError(400, '请求体不是合法的 JSON'));
            }
        });
        req.on('error', (err) => {
            reject(err);
        });
    })
}

const server = http.createServer((req, res) => {
    if (req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ status: 'ok' }));
        return;
    }

    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Hello TypeScript Backend!\n');
});

server.listen(config.port, () => {
    console.log(`Server running at http://localhost:${config.port} (${config.env})`);
});