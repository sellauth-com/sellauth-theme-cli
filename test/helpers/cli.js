import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { API_KEY } from './fake-api.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.resolve(here, '../../bin/index.js');
const BLOCK_NETWORK = pathToFileURL(path.join(here, 'block-network.js')).href;

/** A scratch project folder with its own home directory, removed when the test ends. */
export function makeWorkspace(t, { loggedIn = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sellauth-theme-cli-'));
  const home = path.join(root, 'home');
  const cwd = path.join(root, 'project');

  fs.mkdirSync(home);
  fs.mkdirSync(cwd);

  if (loggedIn) {
    fs.mkdirSync(path.join(home, '.sellauth'));
    fs.writeFileSync(
      path.join(home, '.sellauth', 'config.json'),
      JSON.stringify({ apiKey: API_KEY })
    );
  }

  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  return { root, home, cwd };
}

export function writeFiles(dir, files) {
  for (const [name, content] of Object.entries(files)) {
    const target = path.join(dir, name);

    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
}

export function runCli(args, { workspace, apiUrl, input = '', env = {} }) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [BIN, ...args], {
      cwd: workspace.cwd,
      env: {
        PATH: process.env.PATH,
        HOME: workspace.home,
        USERPROFILE: workspace.home,
        NODE_OPTIONS: `--import=${BLOCK_NETWORK}`,
        NO_COLOR: '1',
        ...(apiUrl ? { SELLAUTH_API_URL: apiUrl } : {}),
        ...env,
      },
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr, output: stdout + stderr }));

    child.stdin.end(input);
  });
}
