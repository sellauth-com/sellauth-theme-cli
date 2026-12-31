import fs from 'fs-extra';
import path from 'path';
import crypto from 'crypto';
import {
  listLocalFiles,
  syncProblem,
  transfer,
  pushFile,
  deleteFile,
  UNSUPPORTED_TYPE,
} from './theme-files.js';

function hash(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

async function fetchRemoteHashes(api, themeId) {
  const response = await api.getFiles(themeId);

  if (!response.success) {
    throw new Error('Failed to fetch remote files.');
  }

  const hashes = {};

  for (const folder of response.folders) {
    for (const file of folder.files) {
      hashes[file.relativePath] = file.hash;
    }
  }

  return hashes;
}

/** Compares a local theme with SellAuth without changing either side. */
export async function planSync({ api, themeId, localPath }) {
  const { files, skipped } = await listLocalFiles(localPath);
  const remoteHashes = await fetchRemoteHashes(api, themeId);
  const uploads = [];

  for (const file of files) {
    const plan = transfer(path.basename(file), await fs.readFile(path.join(localPath, file)));

    if (!plan) {
      skipped.push({ path: file, reason: UNSUPPORTED_TYPE });
    } else if (remoteHashes[file] !== hash(plan.stored)) {
      uploads.push(file);
    }
  }

  const local = new Set(files);
  const deletes = Object.keys(remoteHashes).filter(
    (file) => !local.has(file) && !syncProblem(file)
  );

  return { uploads: uploads.sort(), deletes: deletes.sort(), skipped };
}

function errorReason(error) {
  return error.response?.data?.message || error.message;
}

/** A rejection of one file, as opposed to a failure that would hit every file after it. */
function isFileError(error) {
  if (!error.isAxiosError) return true;

  const status = error.response?.status;

  return status >= 400 && status < 500 && status !== 401 && status !== 429;
}

/** Carries out a plan. A rejected file is recorded and the rest still sync. */
export async function applySync({ api, themeId, localPath, uploads, deletes, onProgress }) {
  const result = { uploaded: 0, deleted: 0, failed: [], stopped: null };

  const steps = [
    ...uploads.map((file) => ({ type: 'upload', file })),
    ...deletes.map((file) => ({ type: 'delete', file })),
  ];

  for (const { type, file } of steps) {
    if (onProgress) onProgress(type, file);

    try {
      if (type === 'upload') {
        await pushFile({ api, themeId, themePath: localPath, relativePath: file });
        result.uploaded++;
      } else {
        await deleteFile({ api, themeId, relativePath: file });
        result.deleted++;
      }
    } catch (error) {
      if (!isFileError(error)) {
        result.stopped = errorReason(error);
        break;
      }

      result.failed.push({ file, reason: errorReason(error) });
    }
  }

  return result;
}
