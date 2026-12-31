import fs from 'fs-extra';
import path from 'path';

const GUIDE_URL = 'https://raw.githubusercontent.com/sellauth-com/sellauth-themes/main/AGENTS.md';
const GUIDE_FILE = 'AGENTS.md';
const CLAUDE_FILE = 'CLAUDE.md';

/** Saves the theme guide for AI assistants in a project folder that has none. Returns the files it wrote. */
export async function saveAssistantGuide(projectPath, url = GUIDE_URL) {
  const guidePath = path.join(projectPath, GUIDE_FILE);

  if (await fs.pathExists(guidePath)) return [];

  let guide;

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });

    if (!response.ok) return [];

    guide = await response.text();
  } catch {
    // The guide is optional, so a download that fails is not an error.
    return [];
  }

  await fs.writeFile(guidePath, guide);

  const saved = [GUIDE_FILE];
  const claudePath = path.join(projectPath, CLAUDE_FILE);

  if (!(await fs.pathExists(claudePath))) {
    await fs.writeFile(claudePath, `@${GUIDE_FILE}\n`);
    saved.push(CLAUDE_FILE);
  }

  return saved;
}
