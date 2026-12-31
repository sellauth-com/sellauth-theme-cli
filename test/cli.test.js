import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { startFakeApi, API_KEY } from './helpers/fake-api.js';
import { makeWorkspace, runCli } from './helpers/cli.js';
import { confirm } from '../lib/confirm.js';
import { startReloadServer } from '../lib/reload-server.js';

test('commands that need a login fail with exit code 1, others stay quiet', async (t) => {
  const workspace = makeWorkspace(t, { loggedIn: false });

  const push = await runCli(['push', '--theme', '1'], { workspace });

  assert.equal(push.code, 1);
  assert.match(push.output, /Not logged in/);

  const version = await runCli(['--version'], { workspace });

  assert.equal(version.code, 0);
  assert.match(version.output.trim(), /^\d+\.\d+\.\d+$/);
});

test('an API failure exits with code 1', async (t) => {
  const api = await startFakeApi({
    shops: [
      { id: 1, name: 'One' },
      { id: 2, name: 'Two' },
    ],
  });
  const workspace = makeWorkspace(t);

  t.after(() => api.close());

  const result = await runCli(['pull', '--theme', '1'], { workspace, apiUrl: api.url });

  assert.equal(result.code, 1);
  assert.match(result.output, /Multiple shops found/);
});

test('create defaults to the canvas template and suggests a pull that works', async (t) => {
  const api = await startFakeApi();
  const workspace = makeWorkspace(t);
  const create = (...flags) =>
    runCli(['create', '--name', 'Mine', ...flags], { workspace, apiUrl: api.url });

  t.after(() => api.close());

  const canvas = await create('--shop', '1');

  assert.equal(canvas.code, 0, canvas.output);
  assert.match(canvas.output, /sellauth-theme pull --theme 501 --shop 1/);

  const empty = await create('--template', 'empty');

  assert.match(empty.output, /sellauth-theme pull --theme 501\n/);
  assert.deepEqual(api.createdThemes, [{ name: 'Mine', template: 'canvas' }, { name: 'Mine' }]);
});

test('a .env in the working folder cannot redirect requests', async (t) => {
  const planted = await startFakeApi();
  const workspace = makeWorkspace(t);
  const blockedLog = path.join(workspace.root, 'blocked.log');

  t.after(() => planted.close());
  fs.writeFileSync(path.join(workspace.cwd, '.env'), `SELLAUTH_API_URL=${planted.url}\n`);

  const result = await runCli(['list-ids'], { workspace, env: { BLOCKED_HOSTS_LOG: blockedLog } });

  assert.equal(result.code, 1);
  assert.deepEqual(planted.requests, []);
  assert.match(fs.readFileSync(blockedLog, 'utf-8'), /sellauth\.com/);
});

test(
  'login saves the key readable by its owner only',
  { skip: process.platform === 'win32' },
  async (t) => {
    const api = await startFakeApi();
    const workspace = makeWorkspace(t, { loggedIn: false });
    const configDir = path.join(workspace.home, '.sellauth');

    t.after(() => api.close());

    const result = await runCli(['login'], { workspace, apiUrl: api.url, input: `${API_KEY}\n` });

    assert.equal(result.code, 0, result.output);
    assert.equal(fs.statSync(configDir).mode & 0o777, 0o700);
    assert.equal(fs.statSync(path.join(configDir, 'config.json')).mode & 0o777, 0o600);
  }
);

test('the reload server says so when its port is taken', async (t) => {
  const blocker = net.createServer();

  await new Promise((resolve) => blocker.listen(0, '127.0.0.1', resolve));
  t.after(() => blocker.close());

  const lines = [];

  t.mock.method(console, 'log', (line) => lines.push(line));

  const server = startReloadServer(blocker.address().port);

  await new Promise((resolve) => setTimeout(resolve, 100));
  server.close();

  assert.equal(lines.length, 1);
  assert.match(lines[0], /Live reload is off: port \d+ is already in use/);
});

test('confirm only accepts an explicit yes', async () => {
  const ask = (answer) => {
    const input = new PassThrough();
    const result = confirm('Delete?', { input, output: new PassThrough() });

    input.end(answer);

    return result;
  };

  assert.equal(await ask('y\n'), true);
  assert.equal(await ask('n\n'), false);
  assert.equal(await ask('\n'), false);
  await assert.rejects(ask(''), /Cancelled/);
});
