import http from 'node:http';
import crypto from 'node:crypto';
import AdmZip from 'adm-zip';

export const API_KEY = 'test-key';

const FOLDERS = ['templates', 'layouts', 'components', 'snippets', 'assets', 'locales', ''];
const TEMPLATES = ['canvas', 'main', 'blue', 'pro'];
const UPLOAD_EXTENSIONS = [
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
];

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function resolveFolder(folderName) {
  const folder = folderName.toLowerCase() === 'root' ? '' : folderName.toLowerCase();

  if (!FOLDERS.includes(folder)) {
    throw new HttpError(400, 'Invalid folder name');
  }

  return folder;
}

function assertValidJson(filePath, content) {
  if (!filePath.toLowerCase().endsWith('.json')) return;

  try {
    JSON.parse(content.toString('utf-8'));
  } catch {
    throw new HttpError(422, `${filePath.split('/').pop()} must be valid JSON: Syntax error.`);
  }
}

/**
 * In-memory stand-in for the SellAuth API, following the behaviour of the Laravel
 * BuilderController and ThemeController: string inputs are trimmed, empty content is
 * rejected, only the known theme folders exist, and uploads are stored byte for byte.
 */
export async function startFakeApi({
  shops = [{ id: 1, name: 'Test Shop' }],
  files = {},
  protectedLicense = false,
} = {}) {
  const store = new Map(
    Object.entries(files).map(([name, content]) => [name, Buffer.from(content)])
  );
  const requests = [];
  const createdThemes = [];

  const isProtected = (fileName) => protectedLicense && fileName.toLowerCase() === 'license.txt';

  async function route(req, body) {
    const url = new URL(req.url, 'http://localhost');
    const parts = url.pathname
      .replace(/^\/v1\/?/, '')
      .split('/')
      .filter(Boolean)
      .map(decodeURIComponent);

    if (req.headers.authorization !== `Bearer ${API_KEY}`) {
      throw new HttpError(401, 'Unauthenticated.');
    }

    const json = () => (body.length ? JSON.parse(body.toString('utf-8')) : {});

    if (parts[0] === 'shops') {
      if (parts.length === 1 && req.method === 'GET') return shops;

      if (parts[2] === 'themes' && parts.length === 3 && req.method === 'GET') return [];

      if (parts[2] === 'themes' && parts.length === 3 && req.method === 'POST') {
        const payload = json();

        if (!payload.name) throw new HttpError(422, 'The name field is required.');

        if (payload.template != null && !TEMPLATES.includes(payload.template)) {
          throw new HttpError(422, 'The selected template is invalid.');
        }

        createdThemes.push(payload);

        return {
          success: true,
          message: 'Theme created successfully.',
          theme: { id: 501, name: payload.name },
        };
      }

      if (parts[2] === 'themes' && parts[4] === 'export' && req.method === 'GET') {
        const zip = new AdmZip();
        for (const [name, content] of store) zip.addFile(name, content);
        return zip.toBuffer();
      }

      if (parts[2] === 'themes' && parts[4] === 'apply' && req.method === 'PUT') {
        return { success: true };
      }

      if (parts[2] === 'builder' && parts[4] === 'generate-token' && req.method === 'POST') {
        return { token: 'builder-token', expires_at: new Date(Date.now() + 3600e3).toISOString() };
      }
    }

    if (parts[0] === 'builder') {
      if (parts.length === 2 && req.method === 'GET') {
        const folders = FOLDERS.map((folder) => ({
          name: folder === '' ? 'root' : folder,
          files: [...store.entries()]
            .filter(([name]) =>
              folder === ''
                ? !name.includes('/')
                : name.split('/').length === 2 && name.startsWith(`${folder}/`)
            )
            .map(([name, content]) => ({
              relativePath: name,
              hash: crypto.createHash('sha256').update(content).digest('hex'),
            })),
        }));

        return { success: true, mode: 'sync', folders };
      }

      if (parts.length === 4 && parts[3] === 'upload' && req.method === 'POST') {
        const folder = resolveFolder(parts[2]);
        const form = await new Response(body, {
          headers: { 'content-type': req.headers['content-type'] },
        }).formData();
        const file = form.get('file');

        if (!file || typeof file === 'string') throw new HttpError(500, 'Failed to upload file.');

        const extension = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';

        if (!UPLOAD_EXTENSIONS.includes(extension)) {
          throw new HttpError(400, 'Invalid file extension.');
        }

        const overwrite = ['1', 'true', 'on', 'yes'].includes(String(form.get('overwrite')));
        const baseName = file.name.slice(0, file.name.length - extension.length - 1);
        const pathFor = (name) => (folder ? `${folder}/${name}` : name);
        let fileName = file.name;

        for (let counter = 1; !overwrite && store.has(pathFor(fileName)); counter++) {
          fileName = `${baseName} (${counter}).${extension}`;
        }

        const content = Buffer.from(await file.arrayBuffer());

        assertValidJson(pathFor(fileName), content);
        store.set(pathFor(fileName), content);

        return { success: true, message: 'File uploaded successfully.', filename: fileName };
      }

      if (parts.length === 4) {
        const folder = resolveFolder(parts[2]);
        const fileName = parts[3];
        const filePath = folder ? `${folder}/${fileName}` : fileName;

        if (req.method === 'PUT') {
          const content =
            typeof json().content === 'string' ? json().content.trim() : json().content;

          if (typeof content !== 'string' || content === '') {
            throw new HttpError(422, 'The content field is required.');
          }

          if (isProtected(fileName)) throw new HttpError(403, 'Forbidden');

          assertValidJson(filePath, Buffer.from(content));
          store.set(filePath, Buffer.from(content, 'utf-8'));

          return { success: true, message: 'File updated successfully.' };
        }

        if (req.method === 'POST') {
          if (isProtected(fileName)) throw new HttpError(403, 'Forbidden');

          store.set(filePath, Buffer.from(fileName.toLowerCase().endsWith('.json') ? '{}' : ''));

          return { success: true, message: 'File created successfully.' };
        }

        if (req.method === 'DELETE') {
          if (isProtected(fileName)) throw new HttpError(403, 'Forbidden');

          if (!store.delete(filePath)) throw new HttpError(400, 'Failed to delete file');

          return { success: true, message: 'File deleted successfully' };
        }
      }
    }

    throw new HttpError(404, 'Not Found');
  }

  const server = http.createServer(async (req, res) => {
    const body = await readBody(req);

    requests.push({ method: req.method, path: req.url });

    try {
      const result = await route(req, body);

      if (Buffer.isBuffer(result)) {
        res.writeHead(200, { 'Content-Type': 'application/zip' }).end(result);
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result));
      }
    } catch (error) {
      res
        .writeHead(error.status || 500, { 'Content-Type': 'application/json' })
        .end(JSON.stringify({ success: false, message: error.message }));
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  return {
    url: `http://127.0.0.1:${server.address().port}/v1`,
    files: store,
    requests,
    createdThemes,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(resolve);
      }),
  };
}
