/**
 * Kinetiq Sport — Neon Function "kinetiq"
 * Copyright (c) 2026 Esteban (@esteban0903). All rights reserved.
 *
 * Dos trabajos, sin dependencias externas (solo módulos de Node):
 *  1. POST /webhook/auth   → webhook "user.before_create" de Neon Auth: solo deja crear cuentas
 *                            de correos que están en public.allowed_users (como el hook de Supabase).
 *  2. POST /adjuntos/...   → URLs firmadas y temporales para subir, descargar y borrar adjuntos
 *                            del bucket privado "adjuntos", solo para personal autorizado.
 *
 * Neon inyecta: DATABASE_URL, NEON_AUTH_BASE_URL, NEON_AUTH_JWKS_URL, AWS_* (Object Storage).
 * Config propia: ORIGENES_PERMITIDOS (separados por coma).
 */
import crypto from 'node:crypto';

const BUCKET = 'adjuntos';
const TIPOS_PERMITIDOS = ['application/pdf', 'image/jpeg', 'image/png', 'image/gif'];
const MAX_BYTES = 10 * 1024 * 1024;
const EXPIRA_SEGUNDOS = 300;

const ORIGENES = (process.env.ORIGENES_PERMITIDOS || 'https://kinetiqsportsystem.vercel.app')
  .split(',').map(s => s.trim()).filter(Boolean);

// ---------- Utilidades ----------
const b64url = buf => Buffer.from(buf).toString('base64url');
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...headers } });

function cors(request) {
  const origin = request.headers.get('origin');
  if (!origin || !ORIGENES.includes(origin)) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-max-age': '600',
    vary: 'origin',
  };
}

// Consulta SQL por el endpoint HTTP de Neon (sin driver)
async function sql(query, params = []) {
  const url = process.env.DATABASE_URL;
  const host = new URL(url.replace(/^postgres(ql)?:/, 'https:')).hostname;
  const r = await fetch(`https://${host}/sql`, {
    method: 'POST',
    headers: { 'Neon-Connection-String': url, 'content-type': 'application/json' },
    body: JSON.stringify({ query, params }),
  });
  if (!r.ok) throw new Error(`sql ${r.status}`);
  return (await r.json()).rows;
}

// ---------- Claves públicas de Neon Auth (JWKS) ----------
let jwksCache = { at: 0, keys: [] };
async function claveEd25519(kid, jwksUrl) {
  const buscar = () => jwksCache.keys.find(k => k.kid === kid);
  if (!buscar() || Date.now() - jwksCache.at > 3600_000) {
    const r = await fetch(jwksUrl);
    if (!r.ok) throw new Error('jwks');
    jwksCache = { at: Date.now(), keys: (await r.json()).keys || [] };
  }
  const jwk = buscar();
  if (!jwk) throw new Error('kid desconocido');
  return crypto.createPublicKey({ key: jwk, format: 'jwk' });
}

// ---------- 1. Token del usuario (JWT EdDSA de Neon Auth) ----------
async function usuarioDelToken(request) {
  const auth = request.headers.get('authorization') || '';
  if (!auth.toLowerCase().startsWith('bearer ')) return null;
  const [h, p, s] = auth.slice(7).trim().split('.');
  if (!h || !p || !s) return null;
  try {
    const header = JSON.parse(Buffer.from(h, 'base64url').toString());
    const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
    if (header.alg !== 'EdDSA') return null;
    const key = await claveEd25519(header.kid, process.env.NEON_AUTH_JWKS_URL);
    const ok = crypto.verify(null, Buffer.from(`${h}.${p}`), key, Buffer.from(s, 'base64url'));
    if (!ok) return null;
    const ahora = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < ahora - 30) return null;
    const issuer = new URL(process.env.NEON_AUTH_BASE_URL).origin;
    if (!payload.iss || new URL(payload.iss).origin !== issuer) return null; // el emisor es obligatorio
    // Neon Auth gestionado pone también la audiencia = origen de la URL de autenticación
    const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!aud.some(x => x && new URL(x).origin === issuer)) return null;
    return payload.sub || null;
  } catch {
    return null;
  }
}

async function esPersonalAutorizado(userId) {
  const rows = await sql(
    `select exists (
       select 1 from public.allowed_users a
       join neon_auth."user" u on lower(u.email) = a.email
       where u.id::text = $1 and u."emailVerified" and not coalesce(u.banned, false)
     ) as ok`, [userId]);
  return rows[0]?.ok === true;
}

// ---------- 2. URLs firmadas S3 (AWS Signature V4, sin SDK) ----------
const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();
const sha256hex = data => crypto.createHash('sha256').update(data).digest('hex');
const rfc3986 = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());

function urlFirmada(method, path, expira = EXPIRA_SEGUNDOS) {
  const endpoint = new URL(process.env.AWS_ENDPOINT_URL_S3);
  const region = process.env.AWS_REGION;
  const akid = process.env.AWS_ACCESS_KEY_ID;
  const secret = process.env.AWS_SECRET_ACCESS_KEY;
  const ahora = new Date();
  const amzDate = ahora.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const fecha = amzDate.slice(0, 8);
  const scope = `${fecha}/${region}/s3/aws4_request`;
  const basePath = endpoint.pathname.replace(/\/$/, '');
  const canonicalUri = `${basePath}/${BUCKET}/${path.split('/').map(rfc3986).join('/')}`;
  const query = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${akid}/${scope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expira),
    'X-Amz-SignedHeaders': 'host',
  };
  const canonicalQuery = Object.keys(query).sort().map(k => `${rfc3986(k)}=${rfc3986(query[k])}`).join('&');
  const canonical = [method, canonicalUri, canonicalQuery, `host:${endpoint.host}`, '', 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const aFirmar = ['AWS4-HMAC-SHA256', amzDate, scope, sha256hex(canonical)].join('\n');
  const kFirma = hmac(hmac(hmac(hmac(`AWS4${secret}`, fecha), region), 's3'), 'aws4_request');
  const firma = crypto.createHmac('sha256', kFirma).update(aFirmar).digest('hex');
  return `${endpoint.origin}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${firma}`;
}

const rutaValida = p => typeof p === 'string' && /^[a-z0-9_-]+(\/[a-z0-9._-]+)+$/i.test(p) && !p.includes('..');

// ---------- Webhook de Neon Auth ----------
async function verificarWebhook(raw, headers) {
  const firma = headers.get('neon-better-auth-signature');
  const kid = headers.get('neon-better-auth-signature-kid');
  const ts = headers.get('neon-better-auth-timestamp');
  if (!firma || !kid || !ts) throw new Error('faltan encabezados');
  if (Math.abs(Date.now() - Number(ts)) > 5 * 60_000) throw new Error('timestamp viejo');
  const [headerB64, vacio, firmaB64] = firma.split('.');
  if (vacio !== '') throw new Error('no es JWS separado');
  const signingInput = `${headerB64}.${b64url(`${ts}.${b64url(raw)}`)}`;
  const key = await claveEd25519(kid, `${process.env.NEON_AUTH_BASE_URL}/.well-known/jwks.json`);
  if (!crypto.verify(null, Buffer.from(signingInput), key, Buffer.from(firmaB64, 'base64url'))) {
    throw new Error('firma inválida');
  }
  return JSON.parse(raw);
}

async function webhookAuth(request) {
  const raw = await request.text();
  let evento;
  try {
    evento = await verificarWebhook(raw, request.headers);
  } catch (e) {
    console.error('webhook: firma rechazada -', e.message);
    return new Response('Firma inválida', { status: 401 });
  }
  if (evento.event_type !== 'user.before_create') return new Response(null, { status: 200 });
  // El correo puede venir en event_data.user o en user (según la versión del contrato)
  const email = String(evento.event_data?.user?.email || evento.user?.email || '').trim().toLowerCase();
  const rows = email ? await sql('select exists (select 1 from public.allowed_users where email = $1) as ok', [email]) : [];
  const permitido = rows[0]?.ok === true;
  console.log(`webhook user.before_create: ${permitido ? 'permitido' : 'rechazado'} (correo ${email ? 'presente' : 'ausente'})`);
  if (permitido) return json({ allowed: true });
  return json({ allowed: false, error_message: 'Este correo no está autorizado para ingresar a Kinetiq Sports.' });
}

// ---------- Adjuntos ----------
async function adjuntos(request, accion) {
  const h = cors(request);
  const userId = await usuarioDelToken(request);
  if (!userId) return json({ error: 'Sesión no válida' }, 401, h);
  if (!(await esPersonalAutorizado(userId))) return json({ error: 'No autorizado' }, 403, h);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Cuerpo inválido' }, 400, h); }

  if (accion === 'subir') {
    const tipo = String(body.tipo || '');
    const tamano = Number(body.tamano || 0);
    if (!TIPOS_PERMITIDOS.includes(tipo)) return json({ error: 'Tipo de archivo no permitido' }, 400, h);
    if (!(tamano > 0 && tamano <= MAX_BYTES)) return json({ error: 'El archivo supera 10 MB' }, 400, h);
    const ext = (String(body.nombre || '').match(/\.([a-z0-9]{1,5})$/i) || [])[1]?.toLowerCase() || 'bin';
    const path = `${new Date().getFullYear()}/${crypto.randomUUID()}.${ext}`;
    return json({ path, url: urlFirmada('PUT', path) }, 200, h);
  }
  if (!rutaValida(body.path)) return json({ error: 'Ruta inválida' }, 400, h);
  if (accion === 'descargar') return json({ url: urlFirmada('GET', body.path) }, 200, h);
  if (accion === 'borrar') {
    const r = await fetch(urlFirmada('DELETE', body.path, 60), { method: 'DELETE' });
    return json({ ok: r.ok || r.status === 404 }, r.ok || r.status === 404 ? 200 : 502, h);
  }
  return json({ error: 'Acción desconocida' }, 404, h);
}

export default {
  async fetch(request) {
    const { pathname } = new URL(request.url);
    try {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(request) });
      if (request.method === 'POST' && pathname === '/webhook/auth') return await webhookAuth(request);
      const m = pathname.match(/^\/adjuntos\/(subir|descargar|borrar)$/);
      if (request.method === 'POST' && m) return await adjuntos(request, m[1]);
      if (pathname === '/salud') return json({ ok: true });
      return json({ error: 'No encontrado' }, 404, cors(request));
    } catch (e) {
      console.error('Error en la función:', e.message);
      return json({ error: 'Error interno' }, 500, cors(request));
    }
  },
};
