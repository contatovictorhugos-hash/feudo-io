import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 5173;
const LOGS_DIR = path.join(__dirname, 'logs');
const MAX_LOG_BYTES = 2 * 1024 * 1024; // 2 MB

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function sanitizeMatchId(id) {
  const clean = String(id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return clean || `match-${Date.now()}`;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_LOG_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function handleApi(req, res, rawUrl) {
  if (rawUrl === '/api/match-logs' && req.method === 'POST') {
    try {
      const bodyStr = await readBody(req);
      const parsed = JSON.parse(bodyStr);
      const matchId = sanitizeMatchId(parsed.matchId);
      await fs.mkdir(LOGS_DIR, { recursive: true });
      const filePath = path.join(LOGS_DIR, `${matchId}.json`);
      await fs.writeFile(filePath, JSON.stringify(parsed, null, 2), 'utf8');

      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, file: `logs/${matchId}.json`, matchId }));
      return true;
    } catch (err) {
      const status = err && err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: status === 413 ? 'Log muito grande' : 'JSON inválido' }));
      return true;
    }
  }

  if (rawUrl === '/api/match-logs' && req.method === 'GET') {
    try {
      await fs.mkdir(LOGS_DIR, { recursive: true });
      const entries = await fs.readdir(LOGS_DIR);
      const logs = entries.filter((name) => name.endsWith('.json')).sort().reverse();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, logs }));
      return true;
    } catch {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Falha ao listar logs' }));
      return true;
    }
  }

  return false;
}

const server = http.createServer(async (req, res) => {
  try {
    const rawUrl = (req.url || '/').split('?')[0];
    if (rawUrl.startsWith('/api/')) {
      const handled = await handleApi(req, res, rawUrl);
      if (handled) return;
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Rota não encontrada' }));
      return;
    }

    const requestedPath = rawUrl === '/' ? '/index.html' : decodeURIComponent(rawUrl);
    const resolvedPath = path.resolve(__dirname, '.' + requestedPath);

    if (!resolvedPath.startsWith(__dirname + path.sep) && resolvedPath !== path.join(__dirname, 'index.html')) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Acesso negado');
      return;
    }

    const data = await fs.readFile(resolvedPath);
    const ext = path.extname(resolvedPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
    });
    res.end(data);
  } catch (err) {
    if (err && (err.code === 'ENOENT' || err.code === 'EISDIR')) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Arquivo não encontrado');
      return;
    }
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Erro interno do servidor');
  }
});

server.listen(PORT, () => {
  console.log(`Feudo.io rodando em http://localhost:${PORT}`);
});
