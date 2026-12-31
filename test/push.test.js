import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { startFakeApi } from './helpers/fake-api.js';
import { makeWorkspace, writeFiles, runCli } from './helpers/cli.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xff, 0xd8, 0x00, 0x80]);

async function setup(t, { local = {}, remote = {} } = {}) {
  const api = await startFakeApi({ files: remote });
  const workspace = makeWorkspace(t);
  const themePath = path.join(workspace.cwd, 'themes', '1');

  t.after(() => api.close());
  writeFiles(themePath, local);

  const push = (...flags) =>
    runCli(['push', '--theme', '1', ...flags], { workspace, apiUrl: api.url });

  return { api, themePath, push };
}

test('push stores binary and text files byte for byte', async (t) => {
  const local = { 'assets/logo.png': PNG, 'templates/shop.njk': '<h1>Shop</h1>\n' };
  const { api, push } = await setup(t, { local });

  const first = await push();

  assert.equal(first.code, 0, first.output);
  assert.deepEqual(api.files.get('assets/logo.png'), PNG);
  assert.equal(api.files.get('templates/shop.njk').toString(), '<h1>Shop</h1>\n');

  const second = await push();

  assert.match(second.output, /Uploaded: 0, Deleted: 0/);
});

test('push keeps files missing locally unless --yes is given', async (t) => {
  const { api, push } = await setup(t, {
    local: { 'templates/shop.njk': 'new' },
    remote: { 'templates/shop.njk': 'old', 'components/hero.njk': 'hero' },
  });

  const kept = await push();

  assert.equal(kept.code, 0, kept.output);
  assert.match(kept.output, /components\/hero\.njk/);
  assert.match(kept.output, /Uploaded: 1, Deleted: 0/);
  assert.ok(api.files.has('components/hero.njk'));

  const deleted = await push('--yes');

  assert.match(deleted.output, /Uploaded: 0, Deleted: 1/);
  assert.ok(!api.files.has('components/hero.njk'));
});

test('push --dry-run lists the changes without making them', async (t) => {
  const { api, push } = await setup(t, {
    local: { 'templates/shop.njk': 'new' },
    remote: { 'templates/shop.njk': 'old', 'components/hero.njk': 'hero' },
  });

  const result = await push('--dry-run', '--yes');

  assert.equal(result.code, 0, result.output);
  assert.match(result.output, /To upload \(1\):\s+templates\/shop\.njk/);
  assert.match(result.output, /To delete from SellAuth \(1\):\s+components\/hero\.njk/);
  assert.equal(api.files.get('templates/shop.njk').toString(), 'old');
  assert.ok(api.files.has('components/hero.njk'));
});

test('push leaves out what SellAuth cannot store and syncs the rest', async (t) => {
  const { api, push } = await setup(t, {
    local: {
      '.DS_Store': Buffer.from([0, 0, 0, 1]),
      '.git/HEAD': 'ref: refs/heads/main',
      'node_modules/pkg/index.js': 'x',
      'assets/img/icon.svg': '<svg/>',
      'assets/favicon.ico': Buffer.from([0, 0, 1, 0, 0xff, 0xfe]),
      'components/empty.njk': '',
      'templates/shop.njk': 'shop',
    },
    remote: { '.DS_Store': 'left by an older push' },
  });

  const result = await push('--yes');

  assert.equal(result.code, 0, result.output);
  assert.match(result.output, /assets\/img\/ \(nested folders are not supported\)/);
  assert.match(result.output, /node_modules\/ \(not a theme folder\)/);
  assert.match(result.output, /assets\/favicon\.ico \(file type not supported\)/);
  assert.deepEqual([...api.files.keys()].sort(), [
    '.DS_Store',
    'components/empty.njk',
    'templates/shop.njk',
  ]);
  assert.equal(api.files.get('components/empty.njk').length, 0);
});

test('push carries on past a rejected file and exits with an error', async (t) => {
  const { api, push } = await setup(t, {
    local: { 'locales/de.json': '{"broken": ', 'templates/shop.njk': 'shop' },
  });

  const result = await push();

  assert.equal(result.code, 1);
  assert.match(result.output, /locales\/de\.json \(de\.json must be valid JSON/);
  assert.match(result.output, /Uploaded: 1, Deleted: 0, Failed: 1/);
  assert.ok(api.files.has('templates/shop.njk'));
});

const TAILWIND_THEME = {
  'tailwind.config.js': "module.exports = { content: ['./**/*.njk'] };\n",
  'assets/style.css': '@tailwind utilities;\n',
  'templates/shop.njk': '<p class="underline">Shop</p>\n',
};

test('push builds Tailwind first, so an ignored built.css is not deleted', async (t) => {
  const { api, themePath, push } = await setup(t, {
    local: TAILWIND_THEME,
    remote: { 'assets/built.css': 'stale' },
  });

  writeFiles(path.join(themePath, '..', '2'), { 'templates/shop.njk': '<p class="italic"></p>' });

  const result = await push('--yes');

  assert.equal(result.code, 0, result.output);
  assert.match(result.output, /Deleted: 0/);
  assert.equal(
    api.files.get('assets/built.css').toString(),
    '.underline{text-decoration-line:underline}'
  );
});

test('push still syncs when the Tailwind build fails, and keeps the built.css on SellAuth', async (t) => {
  const { api, push } = await setup(t, {
    local: {
      ...TAILWIND_THEME,
      'tailwind.config.js': "module.exports = { plugins: [require('not-installed')] };\n",
    },
    remote: { 'assets/built.css': 'previous build' },
  });

  const result = await push('--yes');

  assert.equal(result.code, 1);
  assert.match(result.output, /Tailwind build failed: Cannot find module 'not-installed'/);
  assert.equal(api.files.get('assets/built.css').toString(), 'previous build');
  assert.ok(api.files.has('templates/shop.njk'));
});
