import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { startFakeApi } from './helpers/fake-api.js';
import { makeWorkspace, runCli, writeFiles } from './helpers/cli.js';
import { saveAssistantGuide } from '../lib/assistant-guide.js';

const GUIDE = '# Building SellAuth themes\n';

async function startGuideServer(t, status = 200) {
  const requests = [];
  const server = http.createServer((req, res) => {
    requests.push(req.url);
    res
      .writeHead(status, { 'Content-Type': 'text/plain' })
      .end(status === 200 ? GUIDE : 'Not Found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  t.after(
    () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(resolve);
      })
  );

  return { url: `http://127.0.0.1:${server.address().port}/AGENTS.md`, requests };
}

async function setup(t, status) {
  const guide = await startGuideServer(t, status);
  const { cwd } = makeWorkspace(t);

  return {
    guide,
    cwd,
    read: (name) => fs.readFileSync(path.join(cwd, name), 'utf-8'),
    exists: (name) => fs.existsSync(path.join(cwd, name)),
  };
}

test('the assistant guide is saved with a CLAUDE.md that loads it', async (t) => {
  const { guide, cwd, read } = await setup(t);

  assert.deepEqual(await saveAssistantGuide(cwd, guide.url), ['AGENTS.md', 'CLAUDE.md']);
  assert.equal(read('AGENTS.md'), GUIDE);
  assert.equal(read('CLAUDE.md'), '@AGENTS.md\n');
});

test('an existing guide is left alone', async (t) => {
  const { guide, cwd, read, exists } = await setup(t);

  writeFiles(cwd, { 'AGENTS.md': 'My own rules' });

  assert.deepEqual(await saveAssistantGuide(cwd, guide.url), []);
  assert.equal(read('AGENTS.md'), 'My own rules');
  assert.equal(exists('CLAUDE.md'), false);
  assert.deepEqual(guide.requests, []);
});

test('an existing CLAUDE.md is kept when the guide is saved', async (t) => {
  const { guide, cwd, read } = await setup(t);

  writeFiles(cwd, { 'CLAUDE.md': 'My own notes' });

  assert.deepEqual(await saveAssistantGuide(cwd, guide.url), ['AGENTS.md']);
  assert.equal(read('AGENTS.md'), GUIDE);
  assert.equal(read('CLAUDE.md'), 'My own notes');
});

test('nothing is saved when the guide cannot be downloaded', async (t) => {
  const { guide, cwd, exists } = await setup(t, 404);

  assert.deepEqual(await saveAssistantGuide(cwd, guide.url), []);
  assert.equal(exists('AGENTS.md'), false);
  assert.equal(exists('CLAUDE.md'), false);
});

test('pull asks only GitHub for the guide and succeeds without it', async (t) => {
  const api = await startFakeApi({ files: { 'templates/shop.njk': '<main></main>' } });
  const planted = await startGuideServer(t);
  const workspace = makeWorkspace(t);
  const blockedLog = path.join(workspace.root, 'blocked.log');

  t.after(() => api.close());

  const result = await runCli(['pull', '--theme', '7'], {
    workspace,
    apiUrl: api.url,
    env: { BLOCKED_HOSTS_LOG: blockedLog, SELLAUTH_GUIDE_URL: planted.url },
  });

  assert.equal(result.code, 0, result.output);
  assert.equal(
    fs.readFileSync(path.join(workspace.cwd, 'themes/7/templates/shop.njk'), 'utf-8'),
    '<main></main>'
  );
  assert.equal(fs.existsSync(path.join(workspace.cwd, 'AGENTS.md')), false);
  assert.deepEqual(planted.requests, []);
  assert.equal(fs.readFileSync(blockedLog, 'utf-8'), 'raw.githubusercontent.com\n');
});
