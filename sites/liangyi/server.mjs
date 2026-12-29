import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { extname, sep, resolve } from 'node:path';
import { Readable, pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { handleRoom } from './server/rooms.js';
import { createMemoryRoomStore } from './server/store.js';

const publicRoot = await realpath(fileURLToPath(new URL('./dist/', import.meta.url)));
const types = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.wasm', 'application/wasm'],
  ['.zip', 'application/zip'],
  ['.svg', 'image/svg+xml'],
  ['.webp', 'image/webp'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.ico', 'image/x-icon'],
  ['.pdf', 'application/pdf'],
  ['.mp3', 'audio/mpeg'],
  ['.wav', 'audio/wav'],
  ['.woff2', 'font/woff2'],
]);

function missing(response) {
  response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  response.end('页面不存在');
}

async function serveAsset(url, method, response) {
  const pathname = decodeURIComponent(url.pathname);
  if (pathname.split('/').some(segment => segment.startsWith('.')) || pathname.includes('\\')) {
    return missing(response);
  }
  const requested = resolve(publicRoot, pathname === '/' ? './index.html' : '.' + pathname);
  try {
    const path = await realpath(requested);
    if (!path.startsWith(publicRoot + sep)) return missing(response);
    const info = await stat(path);
    if (!info.isFile()) return missing(response);
    const extension = extname(path);
    response.writeHead(200, {
      'Content-Type': types.get(extension) ?? 'application/octet-stream',
      'Content-Length': info.size,
      'Cache-Control': extension === '.html' ? 'no-cache' : 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    });
    if (method === 'HEAD') return response.end();
    pipeline(createReadStream(path), response, () => {});
  } catch (failure) {
    if (failure.code === 'ENOENT' || failure.code === 'ENOTDIR') return missing(response);
    throw failure;
  }
}

const store = createMemoryRoomStore();
const server = createServer(async (incoming, outgoing) => {
  try {
    const protocol = incoming.headers['x-forwarded-proto'] === 'https' ? 'https://' : 'http://';
    const base = new URL(protocol + incoming.headers.host);
    const url = new URL(incoming.url, base);
    if (url.origin !== base.origin) return missing(outgoing);
    if (url.pathname === '/api/room') {
      const method = incoming.method;
      const request = new Request(url, {
        method,
        headers: incoming.headers,
        ...(method !== 'GET' && method !== 'HEAD' && {
          body: Readable.toWeb(incoming),
          duplex: 'half',
        }),
      });
      const result = await handleRoom(request, store);
      outgoing.writeHead(result.status, Object.fromEntries(result.headers));
      outgoing.end(await result.text());
      return;
    }
    if (!['GET', 'HEAD'].includes(incoming.method)) {
      outgoing.writeHead(405, { Allow: 'GET, HEAD' });
      return outgoing.end();
    }
    await serveAsset(url, incoming.method, outgoing);
  } catch (failure) {
    if (outgoing.headersSent) return outgoing.destroy();
    const malformed = failure instanceof URIError ||
      (failure instanceof TypeError && failure.code === 'ERR_INVALID_URL');
    outgoing.writeHead(malformed ? 400 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
    outgoing.end(malformed ? '地址有误' : '服务器暂时不可用');
  }
});

const { values } = parseArgs({
  options: { host: { type: 'string' }, port: { type: 'string' }, strictPort: { type: 'boolean' } },
});
const host = values.host ?? process.env.HOST ?? '0.0.0.0';
const port = Number(values.port ?? process.env.PORT ?? '8080');
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new RangeError('端口必须在 0 到 65535 之间。');
server.listen(port, host, () => {
  const address = server.address();
  const label = address.address.includes(':') ? '[' + address.address + ']' : address.address;
  console.log('两仪立直 · http://' + label + ':' + address.port);
});
