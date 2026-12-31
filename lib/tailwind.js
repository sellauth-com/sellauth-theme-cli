import path from 'path';
import fs from 'fs';
import chokidar from 'chokidar';
import chalk from 'chalk';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { createRequire } from 'module';
import { pathToFileURL } from 'url';

const require = createRequire(import.meta.url);
const execFileAsync = promisify(execFile);

function tailwindFiles(themePath) {
  return {
    configPath: path.join(themePath, 'tailwind.config.js'),
    inputPath: path.join(themePath, 'assets', 'style.css'),
  };
}

export function usesTailwind(themePath) {
  const { configPath, inputPath } = tailwindFiles(themePath);

  if (!fs.existsSync(configPath)) {
    return false;
  }

  if (!fs.existsSync(inputPath)) {
    console.log(chalk.yellow('⚠ Tailwind config found but assets/style.css missing.'));
    return false;
  }

  return true;
}

/** Builds assets/style.css into a minified assets/built.css. */
export async function buildTailwind(themePath) {
  const args = [
    require.resolve('tailwindcss/lib/cli.js'),
    '--config',
    'tailwind.config.js',
    '--input',
    'assets/style.css',
    '--output',
    'assets/built.css',
    '--minify',
  ];

  let stderr;

  // Tailwind resolves the config's content globs from its working directory.
  try {
    ({ stderr } = await execFileAsync(process.execPath, args, { cwd: themePath }));
  } catch (error) {
    const reason = String(error.stderr).match(/^\w*Error: (.+)$/m);

    throw new Error(reason ? reason[1] : error.message);
  }

  for (const line of stderr.split('\n')) {
    if (line.startsWith('warn - ')) console.log(chalk.yellow(line));
  }
}

export async function startTailwindWatcher(themePath) {
  const { configPath, inputPath } = tailwindFiles(themePath);

  if (!usesTailwind(themePath)) {
    return null;
  }

  console.log(chalk.cyan('🌬 Tailwind detected. Watching for changes...'));

  let config;
  let contentGlobs = [];

  try {
    // Try CommonJS first
    config = require(configPath);
  } catch (err) {
    try {
      // Fallback to ESM
      const configModule = await import(pathToFileURL(configPath).href);
      config = configModule.default || configModule;
    } catch (err2) {
      console.log(chalk.red('❌ Failed to load tailwind.config.js'));
      console.log(err2.message);
      return null;
    }
  }

  contentGlobs = config.content || [];

  if (!contentGlobs.length) {
    contentGlobs = [
      './templates/**/*.njk',
      './layouts/**/*.njk',
      './components/**/*.njk',
      './snippets/**/*.njk',
    ];
  }

  const resolvedGlobs = contentGlobs.map((glob) => path.join(themePath, glob));

  let building = false;
  let queued = false;

  const build = async () => {
    if (building) {
      queued = true;
      return;
    }

    building = true;

    try {
      await buildTailwind(themePath);

      console.log(chalk.gray('✓ Tailwind rebuilt'));
    } catch (err) {
      console.log(chalk.red('❌ Tailwind build error'));
      console.log(err.message);
    }

    building = false;

    if (queued) {
      queued = false;
      build();
    }
  };

  await build();

  const watcher = chokidar.watch([inputPath, configPath, ...resolvedGlobs], {
    ignoreInitial: true,
  });

  watcher.on('change', build);
  watcher.on('add', build);
  watcher.on('unlink', build);

  return watcher;
}
