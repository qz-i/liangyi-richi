import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildWorker } from '../tools/build-worker.mjs';

const source = fileURLToPath(new URL('../', import.meta.url));
const origin = 'https://table.test.invalid';
const roomPath = '/api/room?client=worker-test';
const hostingPath = '.openai/hosting.json';
const hosting = '{"project_id":"fixture","d1":"fixture-db","r2":null}\n';
const migrations = ['drizzle/0000_rooms.sql', 'drizzle/meta/0000_snapshot.json', 'drizzle/meta/_journal.json'];
const workerPath = 'dist/server/index.js';
const dependencies = ['dist', 'drizzle', 'server'];
let fixture;
let directory;
let worker;

before(async () => {
  fixture = await mkdtemp(join(tmpdir(), 'liangyi-worker-'));
  await Promise.all(dependencies.map(path => cp(join(source, path), join(fixture, path), { recursive: true })));
  const pdf = join(fixture, 'dist/liangyi-rules.pdf');
  try {
    const binary = Buffer.from(Array.from({ length: 100_023 }, (_, index) => index % 256));
    binary.write('%PDF-1.7\n');
    await writeFile(pdf, binary, { flag: 'wx' });
  } catch (failure) {
    if (failure.code !== 'EEXIST') throw failure;
  }

  await mkdir(join(fixture, '.openai'));
  await writeFile(join(fixture, hostingPath), hosting);
  await writeFile(join(fixture, 'package.json'), '{"type":"module"}');
  for (const path of ['.openai', 'server', 'drizzle', 'api', 'art/.private']) {
    await mkdir(join(fixture, 'dist', path), { recursive: true });
    await writeFile(join(fixture, 'dist', path, 'internal.txt'), 'Private packaging file');
  }
  await writeFile(join(fixture, 'dist/.hidden.txt'), 'Hidden file');
  await symlink(join(fixture, hostingPath), join(fixture, 'dist/public-link.json'));

  const build = await buildWorker(fixture);
  directory = build.directory;
  ({ default: worker } = await import(pathToFileURL(join(directory, workerPath))));
});

after(async () => {
  if (fixture) await rm(fixture, { recursive: true, force: true });
});

const fetchWorker = (path, init, env) => worker.fetch(new Request(origin + path, init), env, {});

test('Worker serves exact browser files and supports HEAD and revalidation', async () => {
  const samples = [
    ['/', 'index.html', 'text/html; charset=utf-8'],
    ['/rules.html', 'rules.html', 'text/html; charset=utf-8'],
    ['/app.css', 'app.css', 'text/css; charset=utf-8'],
    ['/core/game.js', 'core/game.js', 'text/javascript; charset=utf-8'],
    ['/art/cover.webp', 'art/cover.webp', 'image/webp'],
    ['/art/crest.svg', 'art/crest.svg', 'image/svg+xml'],
    ['/audio/tile1.mp3', 'audio/tile1.mp3', 'audio/mpeg'],
    ['/liangyi-rules.pdf', 'liangyi-rules.pdf', 'application/pdf'],
  ];
  for (const [path, file, mime] of samples) {
    const expected = await readFile(join(fixture, 'dist', file));
    const get = await fetchWorker(path + '?source=worker-test');
    assert.equal(get.status, 200);
    assert.equal(get.headers.get('Content-Type'), mime);
    assert.equal(get.headers.get('Content-Length'), String(expected.length));
    assert.equal(get.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(get.headers.get('Cache-Control'), 'public, no-cache');
    assert.deepEqual(Buffer.from(await get.arrayBuffer()), expected);
    const etag = get.headers.get('ETag');
    assert.match(etag, /^"[0-9a-f]{64}"$/);

    const head = await fetchWorker(path, { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.deepEqual([...head.headers], [...get.headers]);
    assert.equal(head.body, null);
    const conditional = await fetchWorker(path, { headers: { 'If-None-Match': '"old", W/' + etag } });
    assert.equal(conditional.status, 304);
    assert.equal(conditional.headers.get('ETag'), etag);
    assert.equal(conditional.body, null);
    assert.equal((await fetchWorker(path, { headers: { 'If-None-Match': '"old"' } })).status, 200);
  }
});

test('Worker returns explicit errors for missing files, reserved paths, and unsupported methods', async () => {
  for (const path of [
    '/absent.js', '/art/', '/app.js/', '/.hidden.txt', '/%2ehidden.txt', '/art/.private/internal.txt',
    '/.openai/internal.txt', '/.openai/hosting.json', '/server/internal.txt', '/server/index.js',
    '/drizzle/internal.txt', '/drizzle/0000_rooms.sql', '/api/internal.txt', '/public-link.json',
    '/art%2Fcover.webp',
  ]) {
    const response = await fetchWorker(path, { method: 'HEAD' });
    assert.equal(response.status, 404, path);
    assert.equal(response.body, null);
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
  }
  assert.equal((await fetchWorker('/%FF')).status, 400);
  const file = await fetchWorker('/', { method: 'POST' });
  assert.equal(file.status, 405);
  assert.equal(file.headers.get('Allow'), 'GET, HEAD');
  const api = await fetchWorker(roomPath, { method: 'HEAD' });
  assert.equal(api.status, 405);
  assert.equal(api.headers.get('Allow'), 'POST');
  assert.equal(api.body, null);
});

test('Worker runs four seats against the staged D1 migration and protects private hands', async t => {
  const database = new DatabaseSync(':memory:');
  t.after(() => database.close());
  const schema = await readFile(join(directory, migrations[0]), 'utf8');
  for (const statement of schema.split('--> statement-breakpoint')) database.exec(statement);
  const env = {
    DB: {
      prepare(sql) {
        const statement = database.prepare(sql);
        return {
          bind(...parameters) {
            return {
              async first() { return statement.get(...parameters); },
              async run() { return { meta: { changes: Number(statement.run(...parameters).changes) } }; },
            };
          },
        };
      },
    },
  };

  async function send(input, status = 200, sender = origin) {
    const response = await fetchWorker(roomPath, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: sender },
      body: JSON.stringify(input),
    }, env);
    assert.equal(response.status, status);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
    return response.json();
  }

  const profile = avatar => ({ name: ['行舟', '白鹤', '立秋', '清泉'][avatar], avatar });
  const { code, token } = await send({ op: 'create', profile: profile(0) });
  assert.match(code, /^[A-Z0-9]{7}$/);
  const seats = [{ code, token }];
  for (const index of [1, 2, 3]) {
    const guest = await send({ op: 'join', code, profile: profile(index) });
    assert.equal(guest.seat, index);
    seats.push({ code, token: guest.token });
  }
  assert.equal(new Set(seats.map(seat => seat.token)).size, 4);
  assert.equal((await send({ op: 'start', ...seats[1], length: 'single', tieBreak: false }, 403)).error.code, 'owner');
  await send({ op: 'start', ...seats[0], length: 'single', tieBreak: false });

  const packets = await Promise.all(seats.map(seat => send({ op: 'poll', ...seat })));
  for (const [index, packet] of packets.entries()) {
    assert.equal(packet.seat, index);
    assert.equal(packet.view.seat, index);
    assert.equal(packet.seats.filter(seat => seat.human).length, 4);
    assert.ok(Array.isArray(packet.view.players[index].hand));
    for (const key of ['wall', 'dead', 'random']) assert.ok(!Object.hasOwn(packet.view, key));
    const serialized = JSON.stringify(packet);
    for (const [seat, credentials] of seats.entries()) {
      assert.ok(!serialized.includes(credentials.token));
      if (seat === index) continue;
      assert.equal(packet.view.players[seat].hand, null);
      assert.equal(packet.view.players[seat].draw, null);
    }
  }
  const turn = packets[0].view.turn;
  const active = packets[turn];
  const action = active.view.actions.find(candidate => candidate.type === 'discard');
  assert.ok(action);
  const response = await send({ op: 'act', ...seats[turn], window: active.window, nonce: '0'.repeat(24), action });
  assert.equal(response.accepted, true);
  assert.ok(response.window > active.window);
  const rejected = await send({ op: 'poll', ...seats[0] }, 403, 'https://other.test.invalid');
  assert.equal(rejected.error.code, 'origin');
});

test('build stages only reproducible Worker, manifest, and migrations', async () => {
  const expected = [hostingPath, 'dist/' + hostingPath, workerPath, ...migrations,
    ...migrations.map(path => 'dist/' + path)].sort();
  const list = async () => (await readdir(directory, { recursive: true, withFileTypes: true }))
    .filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name).slice(directory.length + 1)).sort();
  assert.deepEqual(await list(), expected);
  for (const path of [hostingPath, 'dist/' + hostingPath]) {
    assert.equal(await readFile(join(directory, path), 'utf8'), hosting);
  }
  for (const path of migrations) {
    const input = await readFile(join(fixture, path));
    assert.deepEqual(await readFile(join(directory, path)), input);
    assert.deepEqual(await readFile(join(directory, 'dist', path)), input);
  }

  const before = await readFile(join(directory, workerPath));
  await rm(join(fixture, hostingPath));
  await buildWorker(fixture);
  assert.deepEqual(await readFile(join(directory, workerPath)), before);
  assert.deepEqual(await list(), expected);
  for (const path of [hostingPath, 'dist/' + hostingPath]) {
    assert.deepEqual(JSON.parse(await readFile(join(directory, path), 'utf8')), { project_id: '', d1: 'DB', r2: null });
  }
  assert.equal(await readFile(join(fixture, 'dist/.hidden.txt'), 'utf8'), 'Hidden file');

  const unknown = join(directory, 'untracked.txt');
  await writeFile(unknown, 'Keep this file');
  await assert.rejects(buildWorker(fixture), /Unexpected path in Worker staging directory/);
  assert.equal(await readFile(unknown, 'utf8'), 'Keep this file');
});
