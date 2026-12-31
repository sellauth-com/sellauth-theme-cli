import path from 'path';
import chalk from 'chalk';
import { syncProblem, pushFile, deleteFile } from './theme-files.js';

function toRelativePosix(themePath, absolutePath) {
  return path.relative(themePath, absolutePath).replace(/\\/g, '/');
}

function skip(relative, problem) {
  if (problem.reason) {
    console.log(chalk.yellow(`⚠ Skipped: ${relative} (${problem.reason})`));
  }

  return { skipped: true, relative };
}

export async function pushSingleFile({ api, themeId, absolutePath, themePath }) {
  const relative = toRelativePosix(themePath, absolutePath);
  const problem = syncProblem(relative);

  if (problem) return skip(relative, problem);

  await pushFile({ api, themeId, themePath, relativePath: relative });

  console.log(chalk.green(`✔ Updated: ${relative}`));
  return { updated: true, relative };
}

export async function deleteSingleFile({ api, themeId, absolutePath, themePath }) {
  const relative = toRelativePosix(themePath, absolutePath);
  const problem = syncProblem(relative);

  if (problem) return skip(relative, problem);

  await deleteFile({ api, themeId, relativePath: relative });

  console.log(chalk.yellow(`🗑 Deleted: ${relative}`));
  return { deleted: true, relative };
}
