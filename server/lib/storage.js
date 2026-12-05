// Armazenamento de arquivos: Vercel Blob em produção; disco local em desenvolvimento.
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const multer = require('multer');
const { bad, HttpError } = require('./util');

const LOCAL_DIR = path.join(__dirname, '..', '..', 'uploads');
const useBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

const IMG = ['image/jpeg', 'image/png', 'image/webp'];
// Limite de 4 MB: o corpo de requisições em funções da Vercel é limitado a 4,5 MB
const upload = (types) => multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(types.includes(file.mimetype) ? null : bad('Tipo de arquivo não permitido'), types.includes(file.mimetype)),
});
const imgUpload = upload(IMG);
const logoUpload = upload([...IMG, 'image/svg+xml']);
const receiptUpload = upload([...IMG, 'application/pdf']);

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/svg+xml': '.svg', 'application/pdf': '.pdf' };

// Salva e retorna a referência (URL pública ou caminho local)
async function save(file, folder) {
  const name = `${folder}/${crypto.randomBytes(12).toString('hex')}${EXT[file.mimetype] || ''}`;
  if (useBlob()) {
    const { put } = require('@vercel/blob');
    const r = await put(name, file.buffer, { access: 'public', contentType: file.mimetype, addRandomSuffix: true });
    return r.url;
  }
  if (process.env.VERCEL) throw new HttpError(500, 'Armazenamento de arquivos não configurado (conecte um Vercel Blob ao projeto).');
  const full = path.join(LOCAL_DIR, name);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, file.buffer);
  return '/uploads/' + name;
}

async function remove(ref) {
  if (!ref) return;
  try {
    if (/^https:\/\/.+\.blob\.vercel-storage\.com\//.test(ref) && useBlob()) await require('@vercel/blob').del(ref);
    else if (ref.startsWith('/uploads/')) fs.rmSync(path.join(LOCAL_DIR, ref.slice('/uploads/'.length)), { force: true });
  } catch (e) { console.error('[storage] remove', e.message); }
}

// Entrega um arquivo privado (comprovante) sem expor a URL ao navegador
async function sendPrivate(ref, res) {
  if (/^https:\/\//.test(ref)) {
    const r = await fetch(ref);
    if (!r.ok) throw new HttpError(404, 'Arquivo não encontrado');
    res.setHeader('Content-Type', r.headers.get('content-type') || 'application/octet-stream');
    res.setHeader('Cache-Control', 'private, no-store');
    return res.send(Buffer.from(await r.arrayBuffer()));
  }
  const full = path.join(LOCAL_DIR, ref.replace(/^\/uploads\//, ''));
  if (!full.startsWith(LOCAL_DIR) || !fs.existsSync(full)) throw new HttpError(404, 'Arquivo não encontrado');
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(full);
}

module.exports = { imgUpload, logoUpload, receiptUpload, save, remove, sendPrivate, LOCAL_DIR };
