'use strict';

const http = require('http');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');

const PORT = Number(process.env.PORT || 8080);
const PUBLIC_DIR = path.resolve(__dirname, 'public');
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const PHOTOS_FILE = path.join(DATA_DIR, 'photos.json');
const RECORDS_FILE = path.join(DATA_DIR, 'records.json');
const RDOS_FILE = path.join(DATA_DIR, 'rdos.json');
const MAX_BODY_BYTES = 18 * 1024 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

async function ensureDataFiles() {
  await fsp.mkdir(UPLOAD_DIR, { recursive: true });
  for (const file of [PHOTOS_FILE, RECORDS_FILE, RDOS_FILE]) {
    try {
      await fsp.access(file);
    } catch {
      await fsp.writeFile(file, '[]\n', 'utf8');
    }
  }
  await migrateLegacyRdos();
}

async function readJson(file) {
  try {
    const raw = await fsp.readFile(file, 'utf8');
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value : [];
  } catch (error) {
    console.error(`Falha ao ler ${file}:`, error.message);
    return [];
  }
}

async function writeJson(file, value) {
  const temp = `${file}.tmp`;
  await fsp.writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  await fsp.rename(temp, file);
}

async function migrateLegacyRdos() {
  const current = await readJson(RDOS_FILE);
  if (current.length) return;

  const records = await readJson(RECORDS_FILE);
  const legacy = records.filter(item => item && item.type === 'rdo');
  if (!legacy.length) return;

  const counters = new Map();
  const migrated = legacy.map(item => {
    const projectId = cleanText(item.projectId, 60) || 'sem-projeto';
    const next = (counters.get(projectId) || 0) + 1;
    counters.set(projectId, next);
    const payload = sanitizeRdoPayload(item.payload || {});
    return {
      id: item.id || crypto.randomUUID(),
      number: `${projectId.toUpperCase()}-RDO-${String(next).padStart(4, '0')}`,
      projectId,
      ...payload,
      createdAt: item.createdAt || new Date().toISOString(),
      updatedAt: item.createdAt || new Date().toISOString(),
      migratedFromRecords: true,
    };
  });

  await writeJson(RDOS_FILE, migrated);
  console.log(`${migrated.length} RDO(s) legado(s) migrado(s) para rdos.json.`);
}

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function text(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

async function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Arquivo ou requisição muito grande.'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(Object.assign(new Error('JSON inválido.'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function cleanText(value, max = 500) {
  if (value === undefined || value === null) return '';
  return String(value).trim().slice(0, max);
}

function safeFileName(value) {
  return cleanText(value, 120)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '') || 'foto';
}

function extensionFromMime(mime) {
  if (mime === 'image/png') return '.png';
  if (mime === 'image/webp') return '.webp';
  return '.jpg';
}

function sanitizeRdoPayload(body) {
  return {
    date: cleanText(body.date, 20),
    weather: cleanText(body.weather, 80),
    owner: cleanText(body.owner, 120),
    shift: cleanText(body.shift, 60),
    people: cleanText(body.people, 20),
    hours: cleanText(body.hours, 20),
    equipment: cleanText(body.equipment, 1500),
    activities: cleanText(body.activities, 8000),
    quantities: cleanText(body.quantities, 4000),
    safety: cleanText(body.safety, 4000),
    quality: cleanText(body.quality, 4000),
    occurrences: cleanText(body.occurrences, 6000),
    nextDay: cleanText(body.nextDay, 6000),
  };
}

function nextRdoNumber(projectId, rdos) {
  const prefix = `${projectId.toUpperCase()}-RDO-`;
  const max = rdos.reduce((highest, item) => {
    if (item.projectId !== projectId || !String(item.number || '').startsWith(prefix)) return highest;
    const value = Number(String(item.number).slice(prefix.length));
    return Number.isFinite(value) ? Math.max(highest, value) : highest;
  }, 0);
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}

async function handleApi(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/health') {
    return json(res, 200, {
      ok: true,
      service: 'Sustentável Gestão de Obras',
      version: '0.3.0',
      storage: 'JSON persistente no servidor',
    });
  }

  if (req.method === 'GET' && url.pathname === '/api/photos') {
    const project = cleanText(url.searchParams.get('project'), 60);
    const photos = await readJson(PHOTOS_FILE);
    const result = project ? photos.filter(item => item.projectId === project) : photos;
    result.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return json(res, 200, result);
  }

  if (req.method === 'POST' && url.pathname === '/api/photos') {
    const body = await parseJsonBody(req);
    const projectId = cleanText(body.projectId, 60);
    const caption = cleanText(body.caption, 300);
    const area = cleanText(body.area, 120);
    const category = cleanText(body.category, 80) || 'Registro de campo';
    const photoDate = cleanText(body.photoDate, 20);
    const rdoId = cleanText(body.rdoId, 80);
    const originalName = safeFileName(body.originalName || 'foto.jpg');
    const dataUrl = String(body.dataUrl || '');
    const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);

    if (!projectId || !match) {
      return json(res, 400, { error: 'Projeto e imagem válida são obrigatórios.' });
    }

    const mime = match[1];
    const buffer = Buffer.from(match[2], 'base64');
    if (!buffer.length || buffer.length > 10 * 1024 * 1024) {
      return json(res, 413, { error: 'A imagem deve possuir até 10 MB após a compactação.' });
    }

    const id = crypto.randomUUID();
    const fileName = `${Date.now()}-${id.slice(0, 8)}-${path.parse(originalName).name}${extensionFromMime(mime)}`;
    const filePath = path.join(UPLOAD_DIR, fileName);
    await fsp.writeFile(filePath, buffer);

    const photos = await readJson(PHOTOS_FILE);
    const item = {
      id,
      projectId,
      rdoId,
      caption,
      area,
      category,
      photoDate,
      originalName,
      mime,
      size: buffer.length,
      url: `/uploads/${fileName}`,
      createdAt: new Date().toISOString(),
    };
    photos.push(item);
    await writeJson(PHOTOS_FILE, photos);
    return json(res, 201, item);
  }

  const photoDelete = url.pathname.match(/^\/api\/photos\/([0-9a-f-]+)$/i);
  if (req.method === 'DELETE' && photoDelete) {
    const id = photoDelete[1];
    const photos = await readJson(PHOTOS_FILE);
    const index = photos.findIndex(item => item.id === id);
    if (index === -1) return json(res, 404, { error: 'Foto não encontrada.' });
    const [removed] = photos.splice(index, 1);
    await writeJson(PHOTOS_FILE, photos);
    const diskPath = path.join(UPLOAD_DIR, path.basename(removed.url || ''));
    try { await fsp.unlink(diskPath); } catch {}
    return json(res, 200, { ok: true });
  }

  if (req.method === 'GET' && url.pathname === '/api/rdos') {
    const project = cleanText(url.searchParams.get('project'), 60);
    const date = cleanText(url.searchParams.get('date'), 20);
    let rdos = await readJson(RDOS_FILE);
    if (project) rdos = rdos.filter(item => item.projectId === project);
    if (date) rdos = rdos.filter(item => item.date === date);
    rdos.sort((a, b) => {
      const dateCompare = String(b.date || '').localeCompare(String(a.date || ''));
      return dateCompare || String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
    return json(res, 200, rdos);
  }

  const rdoRoute = url.pathname.match(/^\/api\/rdos\/([0-9a-f-]+)$/i);
  if (req.method === 'GET' && rdoRoute) {
    const rdos = await readJson(RDOS_FILE);
    const item = rdos.find(row => row.id === rdoRoute[1]);
    return item ? json(res, 200, item) : json(res, 404, { error: 'RDO não encontrado.' });
  }

  if (req.method === 'POST' && url.pathname === '/api/rdos') {
    const body = await parseJsonBody(req);
    const projectId = cleanText(body.projectId, 60);
    const payload = sanitizeRdoPayload(body);
    if (!projectId || !payload.date || !payload.activities) {
      return json(res, 400, { error: 'Projeto, data e atividades executadas são obrigatórios.' });
    }

    const rdos = await readJson(RDOS_FILE);
    const now = new Date().toISOString();
    const item = {
      id: crypto.randomUUID(),
      number: nextRdoNumber(projectId, rdos),
      projectId,
      ...payload,
      createdAt: now,
      updatedAt: now,
    };
    rdos.push(item);
    await writeJson(RDOS_FILE, rdos);
    return json(res, 201, item);
  }

  if (req.method === 'PUT' && rdoRoute) {
    const body = await parseJsonBody(req);
    const projectId = cleanText(body.projectId, 60);
    const payload = sanitizeRdoPayload(body);
    if (!projectId || !payload.date || !payload.activities) {
      return json(res, 400, { error: 'Projeto, data e atividades executadas são obrigatórios.' });
    }

    const rdos = await readJson(RDOS_FILE);
    const index = rdos.findIndex(row => row.id === rdoRoute[1]);
    if (index === -1) return json(res, 404, { error: 'RDO não encontrado.' });

    const previous = rdos[index];
    rdos[index] = {
      ...previous,
      number: previous.projectId === projectId ? previous.number : nextRdoNumber(projectId, rdos),
      projectId,
      ...payload,
      updatedAt: new Date().toISOString(),
    };
    await writeJson(RDOS_FILE, rdos);
    return json(res, 200, rdos[index]);
  }

  if (req.method === 'DELETE' && rdoRoute) {
    const rdos = await readJson(RDOS_FILE);
    const index = rdos.findIndex(row => row.id === rdoRoute[1]);
    if (index === -1) return json(res, 404, { error: 'RDO não encontrado.' });
    const [removed] = rdos.splice(index, 1);
    await writeJson(RDOS_FILE, rdos);
    return json(res, 200, { ok: true, removed });
  }

  if (req.method === 'GET' && url.pathname === '/api/records') {
    const project = cleanText(url.searchParams.get('project'), 60);
    const type = cleanText(url.searchParams.get('type'), 60);
    let records = await readJson(RECORDS_FILE);
    if (project) records = records.filter(item => item.projectId === project);
    if (type) records = records.filter(item => item.type === type);
    records.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return json(res, 200, records);
  }

  if (req.method === 'POST' && url.pathname === '/api/records') {
    const body = await parseJsonBody(req);
    const projectId = cleanText(body.projectId, 60);
    const type = cleanText(body.type, 60);
    if (!projectId || !type || typeof body.payload !== 'object' || body.payload === null) {
      return json(res, 400, { error: 'Projeto, tipo e conteúdo são obrigatórios.' });
    }
    const records = await readJson(RECORDS_FILE);
    const item = {
      id: crypto.randomUUID(),
      projectId,
      type,
      payload: body.payload,
      createdAt: new Date().toISOString(),
    };
    records.push(item);
    await writeJson(RECORDS_FILE, records);
    return json(res, 201, item);
  }

  const recordDelete = url.pathname.match(/^\/api\/records\/([0-9a-f-]+)$/i);
  if (req.method === 'DELETE' && recordDelete) {
    const records = await readJson(RECORDS_FILE);
    const index = records.findIndex(item => item.id === recordDelete[1]);
    if (index === -1) return json(res, 404, { error: 'Registro não encontrado.' });
    records.splice(index, 1);
    await writeJson(RECORDS_FILE, records);
    return json(res, 200, { ok: true });
  }

  return json(res, 404, { error: 'Rota não encontrada.' });
}

function resolveStaticPath(pathname) {
  let relative;
  if (pathname.startsWith('/uploads/')) {
    relative = pathname.slice('/uploads/'.length);
    const resolved = path.resolve(UPLOAD_DIR, relative);
    return resolved.startsWith(UPLOAD_DIR) ? resolved : null;
  }
  relative = pathname === '/' ? 'index.html' : pathname.replace(/^\//, '');
  const resolved = path.resolve(PUBLIC_DIR, relative);
  return resolved.startsWith(PUBLIC_DIR) ? resolved : null;
}

async function serveStatic(req, res, pathname) {
  let filePath = resolveStaticPath(pathname);
  if (!filePath) return text(res, 403, 'Acesso negado.');

  try {
    let stat = await fsp.stat(filePath);
    if (stat.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
      stat = await fsp.stat(filePath);
    }
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': pathname.startsWith('/uploads/') ? 'public, max-age=3600' : 'no-cache',
    };
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  } catch {
    if (!path.extname(pathname) && !pathname.startsWith('/uploads/')) {
      try {
        const indexPath = path.join(PUBLIC_DIR, 'index.html');
        const stat = await fsp.stat(indexPath);
        res.writeHead(200, {
          'Content-Type': MIME_TYPES['.html'],
          'Content-Length': stat.size,
          'Cache-Control': 'no-cache',
        });
        return fs.createReadStream(indexPath).pipe(res);
      } catch {}
    }
    return text(res, 404, 'Arquivo não encontrado.');
  }
}

async function requestHandler(req, res) {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    return await serveStatic(req, res, decodeURIComponent(url.pathname));
  } catch (error) {
    console.error(error);
    const status = error.statusCode || 500;
    return json(res, status, { error: status === 500 ? 'Erro interno do servidor.' : error.message });
  }
}

ensureDataFiles()
  .then(() => {
    http.createServer(requestHandler).listen(PORT, '0.0.0.0', () => {
      console.log(`Sustentável Gestão de Obras v0.3 disponível na porta ${PORT}`);
    });
  })
  .catch(error => {
    console.error('Falha ao iniciar:', error);
    process.exit(1);
  });
