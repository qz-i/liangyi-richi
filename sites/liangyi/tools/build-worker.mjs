import { createHash } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const reservedRoutes = new Set(['api', 'drizzle', 'server']);
const chunkSize = 48 * 1024;
const hostingPath = '.openai/hosting.json';
const workerPath = 'dist/server/index.js';
const migrationPaths = [
  'drizzle/0000_rooms.sql',
  'drizzle/meta/_journal.json',
  'drizzle/meta/0000_snapshot.json',
];

async function readAssets(root) {
  const files = [];
  async function visit(prefix = '') {
    const entries = await readdir(join(root, prefix), { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.') || (!prefix && reservedRoutes.has(entry.name))) continue;
      const path = prefix + '/' + entry.name;
      if (entry.isDirectory()) await visit(path);
      if (entry.isFile()) files.push(path);
    }
  }
  await visit();
  if (!files.includes('/index.html')) throw new Error('dist/index.html is required to build the Worker.');

  const assets = {};
  for (const path of files.sort()) {
    const bytes = await readFile(join(root, path));
    const chunks = [];
    for (let start = 0; start < bytes.length; start += chunkSize) {
      chunks.push(bytes.toString('base64', start, start + chunkSize));
    }
    assets[path] = {
      chunks,
      extension: extname(path).toLowerCase(),
      length: bytes.length,
      etag: '"' + createHash('sha256').update(bytes).digest('hex') + '"',
    };
  }
  return assets;
}

async function readHosting(root) {
  try {
    return await readFile(join(root, hostingPath));
  } catch (failure) {
    if (failure.code !== 'ENOENT') throw failure;
    return '{\n  "project_id": "",\n  "d1": "DB",\n  "r2": null\n}\n';
  }
}

async function assertOnlyStagingFiles(destination, expectedFiles) {
  const expectedDirectories = new Set();
  for (const path of expectedFiles) {
    for (let directory = dirname(path); directory !== '.'; directory = dirname(directory)) {
      expectedDirectories.add(directory);
    }
  }

  let stats;
  try {
    stats = await lstat(destination);
  } catch (failure) {
    if (failure.code === 'ENOENT') return;
    throw failure;
  }
  if (!stats.isDirectory()) throw new Error('Worker staging path is not a directory: ' + destination);

  async function visit(prefix = '') {
    for (const entry of await readdir(join(destination, prefix), { withFileTypes: true })) {
      const path = join(prefix, entry.name);
      if (entry.isDirectory() && expectedDirectories.has(path)) {
        await visit(path);
      } else if (!entry.isFile() || !expectedFiles.has(path)) {
        throw new Error('Unexpected path in Worker staging directory: ' + join(destination, path));
      }
    }
  }
  await visit();
}

async function writeStagingFiles(outputRoot, files) {
  await mkdir(outputRoot, { recursive: true });
  if (!(await lstat(outputRoot)).isDirectory()) throw new Error('Invalid Worker output directory: ' + outputRoot);
  const destination = join(outputRoot, 'site');
  await assertOnlyStagingFiles(destination, new Set(files.keys()));
  const temporary = await mkdtemp(join(outputRoot, '.site-'));
  try {
    for (const [path, contents] of files) {
      const target = join(temporary, path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, contents);
    }

    for (const path of files.keys()) {
      const target = join(destination, path);
      await mkdir(dirname(target), { recursive: true });
      await rename(join(temporary, path), target);
    }
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
  return destination;
}

export async function buildWorker(root = projectRoot) {
  const [assets, hosting, ...migrations] = await Promise.all([
    readAssets(join(root, 'dist')),
    readHosting(root),
    ...migrationPaths.map(path => readFile(join(root, path))),
  ]);
  const result = await build({
    absWorkingDir: resolve(root),
    entryPoints: ['server/worker.js'],
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    legalComments: 'none',
    minify: true,
    write: false,
    plugins: [{
      name: 'liangyi-assets',
      setup(builder) {
        builder.onResolve({ filter: /^liangyi:assets$/ }, args => ({ path: args.path, namespace: 'liangyi-assets' }));
        builder.onLoad({ filter: /.*/, namespace: 'liangyi-assets' }, () => ({
          contents: 'export const assets = ' + JSON.stringify(assets) + ';',
          loader: 'js',
        }));
      },
    }],
  });
  const worker = result.outputFiles[0].contents;
  const files = new Map([[hostingPath, hosting], ['dist/' + hostingPath, hosting]]);
  for (const [index, path] of migrationPaths.entries()) {
    files.set(path, migrations[index]);
    files.set('dist/' + path, migrations[index]);
  }
  files.set(workerPath, worker);
  const directory = await writeStagingFiles(join(root, 'outputs'), files);
  return { directory, assets: Object.keys(assets).length, bytes: worker.length, gzipBytes: gzipSync(worker).length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { directory, assets, bytes, gzipBytes } = await buildWorker();
  console.log(`Built ${assets} assets into ${directory}/dist/server/index.js (${bytes} bytes, ${gzipBytes} gzip bytes).`);
}
