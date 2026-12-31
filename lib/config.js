import os from 'os';
import path from 'path';
import fs from 'fs-extra';

const configPath = path.join(os.homedir(), '.sellauth', 'config.json');

// The file holds the API key, so only its owner may read it.
function restrictAccess() {
  fs.chmodSync(path.dirname(configPath), 0o700);
  fs.chmodSync(configPath, 0o600);
}

export function saveConfig(data) {
  fs.ensureDirSync(path.dirname(configPath), { mode: 0o700 });
  fs.writeJsonSync(configPath, data, { mode: 0o600 });
  restrictAccess();
}

export function getConfig() {
  if (!fs.existsSync(configPath)) {
    return null;
  }

  try {
    restrictAccess();
  } catch {
    // The key is still readable when the file's permissions can't be changed.
  }

  return fs.readJsonSync(configPath);
}
