import fs from 'fs-extra';
import path from 'path';
import { isUtf8 } from 'buffer';

const THEME_FOLDERS = ['templates', 'layouts', 'components', 'snippets', 'assets', 'locales'];

const NOT_A_THEME_FOLDER = 'not a theme folder';
const NESTED_FOLDER = 'nested folders are not supported';
export const UNSUPPORTED_TYPE = 'file type not supported';

// Extensions the upload endpoint accepts. Uploads are stored byte for byte.
const UPLOAD_EXTENSIONS = new Set([
  'njk',
  'js',
  'json',
  'css',
  'svg',
  'jpg',
  'png',
  'gif',
  'webp',
  'avif',
  'webm',
  'mp4',
  'mpeg',
  'avi',
  'mp3',
  'ogg',
  'woff',
  'woff2',
  'ttf',
  'otf',
  'glb',
]);

/** The builder route segments for a theme-relative path such as "assets/logo.png". */
export function builderPath(relativePath) {
  const parts = relativePath.split('/');

  return parts.length === 1
    ? { folderName: 'root', fileName: parts[0] }
    : { folderName: parts[0], fileName: parts[1] };
}

/** Null when a theme-relative path can be synced; otherwise why not. Dotfiles are silent. */
export function syncProblem(relativePath) {
  const parts = relativePath.split('/').filter(Boolean);

  if (parts.some((part) => part.startsWith('.'))) return { silent: true };
  if (parts.length === 1) return null;
  if (!THEME_FOLDERS.includes(parts[0])) return { reason: NOT_A_THEME_FOLDER };
  if (parts.length > 2) return { reason: NESTED_FOLDER };

  return null;
}

/** Syncable files of a local theme as theme-relative paths, plus the folders left out. */
export async function listLocalFiles(themePath) {
  const files = [];
  const skipped = [];

  for (const entry of await fs.readdir(themePath, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;

    if (entry.isFile()) {
      files.push(entry.name);
    } else if (entry.isDirectory() && !THEME_FOLDERS.includes(entry.name)) {
      skipped.push({ path: `${entry.name}/`, reason: NOT_A_THEME_FOLDER });
    } else if (entry.isDirectory()) {
      const children = await fs.readdir(path.join(themePath, entry.name), { withFileTypes: true });

      for (const child of children) {
        if (child.name.startsWith('.')) continue;

        if (child.isFile()) {
          files.push(`${entry.name}/${child.name}`);
        } else if (child.isDirectory()) {
          skipped.push({ path: `${entry.name}/${child.name}/`, reason: NESTED_FOLDER });
        }
      }
    }
  }

  return { files, skipped };
}

/** How a file reaches SellAuth and the bytes it is stored as there, or null if it can't be sent. */
export function transfer(fileName, content) {
  const extension = path.extname(fileName).slice(1).toLowerCase();

  if (content.length > 0 && UPLOAD_EXTENSIONS.has(extension)) {
    return { via: 'upload', stored: content };
  }

  if (!isUtf8(content)) return null;

  // The text endpoint trims its input and rejects what is then empty.
  const text = content.toString('utf-8').trim();

  if (text === '') {
    return { via: 'create', stored: Buffer.from(extension === 'json' ? '{}' : '') };
  }

  return { via: 'text', text, stored: Buffer.from(text) };
}

export async function pushFile({ api, themeId, themePath, relativePath }) {
  const { folderName, fileName } = builderPath(relativePath);
  const content = await fs.readFile(path.join(themePath, relativePath));
  const plan = transfer(fileName, content);

  if (!plan) {
    throw new Error(UNSUPPORTED_TYPE);
  }

  if (plan.via === 'upload') {
    await api.uploadFile(themeId, folderName, fileName, content);
  } else if (plan.via === 'create') {
    await api.createFile(themeId, folderName, fileName);
  } else {
    await api.updateFile(themeId, folderName, fileName, plan.text);
  }
}

export async function deleteFile({ api, themeId, relativePath }) {
  const { folderName, fileName } = builderPath(relativePath);

  await api.deleteFile(themeId, folderName, fileName);
}
