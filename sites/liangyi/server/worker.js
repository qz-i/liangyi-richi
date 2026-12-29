import { assets } from 'liangyi:assets';
import { handleRoom } from './rooms.js';
import { createD1RoomStore } from './store.js';

const mimeTypes = {
  '.avif': 'image/avif',
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.zip': 'application/zip',
  '.mjs': 'text/javascript; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.wav': 'audio/wav',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

function plainResponse(request, status, message, headers) {
  return new Response(request.method === 'HEAD' ? null : message, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  });
}

function pathForAsset(pathname) {
  if (pathname === '/') return '/index.html';
  const segments = pathname.slice(1).split('/').map(decodeURIComponent);
  if (segments.some(segment => segment.startsWith('.') || /[\/\\\0]/.test(segment))) return null;
  return '/' + segments.join('/');
}

function bytesFromChunks(chunks, size) {
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    const decoded = atob(chunk);
    for (let index = 0; index < decoded.length; index++) bytes[offset++] = decoded.charCodeAt(index);
  }
  return bytes;
}

function serveAsset(request, pathname) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return plainResponse(request, 405, '此地址只支持读取。', { Allow: 'GET, HEAD' });
  }

  let path;
  try {
    path = pathForAsset(pathname);
  } catch (failure) {
    if (!(failure instanceof URIError)) throw failure;
    return plainResponse(request, 400, '地址有误');
  }
  const asset = path && assets[path];
  if (!asset) return plainResponse(request, 404, '页面不存在');

  const { chunks, extension, length, etag } = asset;
  const headers = {
    'Content-Type': mimeTypes[extension] ?? 'application/octet-stream',
    'Cache-Control': 'public, no-cache',
    'X-Content-Type-Options': 'nosniff',
    ETag: etag,
  };
  const validators = request.headers.get('If-None-Match')?.split(',');
  if (validators?.some(value => ['*', etag, 'W/' + etag].includes(value.trim()))) {
    return new Response(null, { status: 304, headers });
  }
  headers['Content-Length'] = String(length);
  const body = request.method === 'HEAD' ? null : bytesFromChunks(chunks, length);
  return new Response(body, { headers });
}

export default {
  async fetch(request, env, _ctx) {
    const { pathname } = new URL(request.url);
    if (pathname !== '/api/room') return serveAsset(request, pathname);

    const response = await handleRoom(request, createD1RoomStore(env?.DB));
    if (response.status !== 405) return response;

    const headers = new Headers(response.headers);
    headers.set('Allow', 'POST');
    return new Response(request.method === 'HEAD' ? null : response.body, { status: 405, headers });
  },
};
