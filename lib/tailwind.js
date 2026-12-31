import path from 'path';
import fs from 'fs';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import chokidar from 'chokidar';
import chalk from 'chalk';
import { createRequire } from 'module';
import { pathToFileURL } from 'url';

function tailwindFiles(themePath) {
  return {
    configPath: path.join(themePath, 'tailwind.config.js'),
    inputPath: path.join(themePath, 'assets', 'style.css'),
    outputPath: path.join(themePath, 'assets', 'built.css'),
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

export async function buildTailwind(themePath) {
  const { configPath, inputPath, outputPath } = tailwindFiles(themePath);
  const css = fs.readFileSync(inputPath, 'utf8');

  const result = await postcss([tailwindcss(configPath), autoprefixer]).process(css, {
    from: inputPath,
    to: outputPath,
  });

  fs.writeFileSync(outputPath, result.css);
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
    const require = createRequire(import.meta.url);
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

  const build = async () => {
    try {
      await buildTailwind(themePath);

      console.log(chalk.gray('✓ Tailwind rebuilt'));
    } catch (err) {
      console.log(chalk.red('❌ Tailwind build error'));
      console.log(err.message);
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
