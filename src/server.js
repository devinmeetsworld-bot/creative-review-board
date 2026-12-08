// Creative Review Board — Cloudflare Worker
// Bindings: DB (D1), MEDIA (KV namespace), ADMIN_PASSWORD (secret)
// APP_HTML and SHARE_HTML are injected by build.py

const MAX_FILE = 25 * 1024 * 1024; // Workers KV value limit
const COOKIE = 'crb_session';
const SESSION_DAYS = 30;
const enc = new TextEncoder();

const SEC_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SEC_HEADERS, ...extra },
  });
}
function html(body, status = 200, extra = {}) {
  return new Response(body, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', ...SEC_HEADERS, ...extra },
  });
}
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const randHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));

async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}
function safeEqual(a, b) {
  const x = enc.encode(a), y = enc.encode(b);
  if (x.byteLength !== y.byteLength) return false;
  return crypto.subtle.timingSafeEqual(x, y);
}
function getCookie(req, name) {
  const c = req.headers.get('cookie') || '';
  for (const part of c.split(/;\s*/)) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i) === name) return part.slice(i + 1);
  }
  return '';
}
async function isAuthed(req, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const v = getCookie(req, COOKIE);
  const [exp, sig] = v.split('.');
  if (!exp || !sig || !/^\d+$/.test(exp) || +exp < Date.now()) return false;
  return safeEqual(sig, await hmac('session:' + env.ADMIN_PASSWORD, exp));
}

// ---- validation ----
const str = (v, max = 5000) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v) => (Number.isFinite(+v) && +v > 0 ? Math.min(+v, 100000) : 1);
const MEDIA_RE = /^[a-f0-9]{32}\.[a-z0-9]{2,5}$/;
function cleanItems(items) {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 500).map((i) => {
    const media = MEDIA_RE.test(i && i.media) ? i.media : '';
    return {
      id: /^[a-z0-9]{4,40}$/.test(i && i.id) ? i.id : 'i' + randHex(6),
      media,
      url: media ? '/m/' + media : '',
      kind: i && i.kind === 'video' ? 'video' : 'image',
      w: num(i && i.w), h: num(i && i.h),
      file: str(i && i.file, 300), title: str(i && i.title, 300), platform: str(i && i.platform, 200),
      headline: str(i && i.headline, 1000), primary: str(i && i.primary, 8000), cta: str(i && i.cta, 200), notes: str(i && i.notes, 4000),
      set: str(i && i.set, 200).trim(), ad: /^[a-z0-9]{4,48}$/.test(i && i.ad) ? i.ad : '',
    };
  });
}
function rowToBoard(r) {
  let items = [];
  try { items = JSON.parse(r.items); } catch (e) {}
  return { id: r.id, share: r.share, name: r.name, client: r.client, created: r.created, updated: r.updated, items: cleanItems(items) };
}

// ---- media ----
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
const TYPE_OF = Object.fromEntries(Object.entries(EXT).map(([t, e]) => [e, t]));

async function serveMedia(req, env, key) {
  if (!MEDIA_RE.test(key)) return new Response('Not found', { status: 404 });
  const { value, metadata } = await env.MEDIA.getWithMetadata(key, { type: 'arrayBuffer', cacheTtl: 86400 });
  if (!value) return new Response('Not found', { status: 404 });
  const type = (metadata && metadata.type) || TYPE_OF[key.split('.').pop()] || 'application/octet-stream';
  const size = value.byteLength;
  const base = {
    'content-type': type, 'accept-ranges': 'bytes', etag: '"' + key + '"',
    'cache-control': 'public, max-age=31536000, immutable', ...SEC_HEADERS,
  };
  if (req.headers.get('if-none-match') === base.etag) return new Response(null, { status: 304, headers: base });
  const range = req.headers.get('range');
  const m = range && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (m && (m[1] || m[2])) {
    let start, end;
    if (m[1] === '') { start = Math.max(0, size - +m[2]); end = size - 1; }
    else { start = +m[1]; end = m[2] ? Math.min(+m[2], size - 1) : size - 1; }
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { ...base, 'content-range': `bytes */${size}` } });
    return new Response(value.slice(start, end + 1), {
      status: 206, headers: { ...base, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(end - start + 1) },
    });
  }
  return new Response(req.method === 'HEAD' ? null : value, { headers: { ...base, 'content-length': String(size) } });
}

async function deleteMedia(env, keys) {
  for (const k of keys) if (MEDIA_RE.test(k)) { try { await env.MEDIA.delete(k); } catch (e) {} }
}

// ---- copy suggestions (from client links, approved in the editor) ----
const SUGG_FIELDS = { headline: 1000, primary: 8000, cta: 200 };
const MAX_PENDING_PER_BOARD = 300;
let suggReady = false;
async function ensureSuggestions(env) {
  if (suggReady) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS suggestions (
      id TEXT PRIMARY KEY, board_id TEXT NOT NULL, item_id TEXT NOT NULL,
      author TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
      proposed TEXT NOT NULL, base TEXT NOT NULL, applied TEXT,
      status TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL, resolved INTEGER)`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS suggestions_board_status ON suggestions (board_id, status)'),
  ]);
  suggReady = true;
}
function rowToSuggestion(r) {
  const parse = (v) => { try { return JSON.parse(v) || {}; } catch (e) { return {}; } };
  return { id: r.id, board: r.board_id, item: r.item_id, author: r.author, note: r.note, proposed: parse(r.proposed), base: parse(r.base), status: r.status, created: r.created };
}

// ---- share page ----
function sharePage(board, pending = {}) {
  const data = {
    client: board.client, name: board.name,
    items: board.items.filter((i) => i.url).map(({ id, kind, w, h, url, title, platform, headline, primary, cta, set, ad }) => ({ id, kind, w, h, src: url, title, platform, headline, primary, cta, set, ad, pending: pending[id] || 0 })),
  };
  const safe = JSON.stringify(data).replace(/</g, '\\u003c');
  const title = ((board.client ? board.client + ' — ' : '') + board.name).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return SHARE_HTML.split('__TITLE__').join(title).split('__DATA__').join(safe);
}

// ---- router ----
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;
    const method = req.method;

    try {
      if (p.startsWith('/m/') && (method === 'GET' || method === 'HEAD')) return serveMedia(req, env, p.slice(3));

      if (p.startsWith('/s/') && method === 'GET') {
        const token = p.slice(3);
        if (!/^[a-f0-9]{24}$/.test(token)) return html('<!DOCTYPE html><title>Not found</title><p style="font-family:system-ui;padding:40px">This review link isn’t valid. Ask for a new one.</p>', 404);
        const r = await env.DB.prepare('SELECT * FROM boards WHERE share = ?1').bind(token).first();
        if (!r) return html('<!DOCTYPE html><title>Not found</title><p style="font-family:system-ui;padding:40px">This review link has expired or been replaced. Ask for a new one.</p>', 404);
        await ensureSuggestions(env);
        const { results: pend } = await env.DB.prepare("SELECT item_id, COUNT(*) AS n FROM suggestions WHERE board_id = ?1 AND status = 'pending' GROUP BY item_id").bind(r.id).all();
        return html(sharePage(rowToBoard(r), Object.fromEntries(pend.map((x) => [x.item_id, x.n]))), 200, { 'x-robots-tag': 'noindex, nofollow' });
      }

      // Anyone holding a board's client link can suggest copy edits; nothing changes until approved in the editor.
      const sm = /^\/s\/([a-f0-9]{24})\/suggest$/.exec(p);
      if (sm && method === 'POST') {
        if (req.headers.get('x-crb') !== '1') return json({ error: 'bad_request' }, 400);
        const r = await env.DB.prepare('SELECT * FROM boards WHERE share = ?1').bind(sm[1]).first();
        if (!r) return json({ error: 'link_expired' }, 404);
        let body = {};
        try { body = await req.json(); } catch (e) { return json({ error: 'bad_json' }, 400); }
        if (str(body.company, 200)) return json({ ok: true }); // honeypot: bots fill hidden fields
        const item = rowToBoard(r).items.find((i) => i.id === body.item && i.url);
        if (!item) return json({ error: 'asset_not_found' }, 404);
        const proposed = {}, base = {};
        for (const [f, max] of Object.entries(SUGG_FIELDS)) {
          if (typeof body[f] !== 'string') continue;
          const v = body[f].replace(/\r\n/g, '\n').slice(0, max);
          if (v.trim() !== (item[f] || '').trim()) { proposed[f] = v; base[f] = item[f] || ''; }
        }
        if (!Object.keys(proposed).length) return json({ error: 'no_change' }, 400);
        await ensureSuggestions(env);
        const cnt = await env.DB.prepare("SELECT COUNT(*) AS n FROM suggestions WHERE board_id = ?1 AND status = 'pending'").bind(r.id).first();
        if (cnt && cnt.n >= MAX_PENDING_PER_BOARD) return json({ error: 'too_many' }, 429);
        const id = 's' + randHex(10);
        await env.DB.prepare('INSERT INTO suggestions (id, board_id, item_id, author, note, proposed, base, status, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)')
          .bind(id, r.id, item.id, str(body.author, 80).trim(), str(body.note, 1000).trim(), JSON.stringify(proposed), JSON.stringify(base), 'pending', Date.now()).run();
        return json({ ok: true, id });
      }

      if (p === '/' && method === 'GET') return html(APP_HTML, 200, { 'x-robots-tag': 'noindex, nofollow' });

      if (p.startsWith('/api/')) {
        // CSRF guard: every API call must carry this header (cross-site forms can't set it)
        if (method !== 'GET' && req.headers.get('x-crb') !== '1') return json({ error: 'bad_request' }, 400);

        if (p === '/api/login' && method === 'POST') {
          if (!env.ADMIN_PASSWORD) return json({ error: 'not_configured' }, 503);
          let body = {};
          try { body = await req.json(); } catch (e) {}
          const ok = safeEqual(await hmac('pw', str(body.password, 500)), await hmac('pw', env.ADMIN_PASSWORD));
          if (!ok) { await new Promise((r) => setTimeout(r, 800)); return json({ error: 'wrong_password' }, 401); }
          const exp = String(Date.now() + SESSION_DAYS * 864e5);
          const sig = await hmac('session:' + env.ADMIN_PASSWORD, exp);
          return json({ ok: true }, 200, { 'set-cookie': `${COOKIE}=${exp}.${sig}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_DAYS * 86400}` });
        }
        if (p === '/api/logout' && method === 'POST') {
          return json({ ok: true }, 200, { 'set-cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0` });
        }

        if (!(await isAuthed(req, env))) return json({ error: env.ADMIN_PASSWORD ? 'unauthorized' : 'not_configured' }, 401);

        if (p === '/api/boards' && method === 'GET') {
          const { results } = await env.DB.prepare('SELECT * FROM boards ORDER BY created DESC').all();
          return json({ boards: results.map(rowToBoard) });
        }

        if (p === '/api/suggestions' && method === 'GET') {
          await ensureSuggestions(env);
          const { results } = await env.DB.prepare("SELECT * FROM suggestions WHERE status = 'pending' ORDER BY created ASC LIMIT 1000").all();
          return json({ suggestions: results.map(rowToSuggestion) });
        }
        const sg = /^\/api\/suggestions\/(s[a-f0-9]{20})$/.exec(p);
        if (sg && method === 'POST') {
          let b = {};
          try { b = await req.json(); } catch (e) {}
          if (b.action !== 'accept' && b.action !== 'reject') return json({ error: 'bad_action' }, 400);
          const applied = {};
          if (b.action === 'accept' && b.applied && typeof b.applied === 'object') for (const [f, max] of Object.entries(SUGG_FIELDS)) if (typeof b.applied[f] === 'string') applied[f] = b.applied[f].slice(0, max);
          await ensureSuggestions(env);
          const res = await env.DB.prepare("UPDATE suggestions SET status = ?1, applied = ?2, resolved = ?3 WHERE id = ?4 AND status = 'pending'")
            .bind(b.action === 'accept' ? 'accepted' : 'rejected', b.action === 'accept' ? JSON.stringify(applied) : null, Date.now(), sg[1]).run();
          return json({ ok: true, changed: res.meta.changes });
        }

        const bm = /^\/api\/boards\/([a-z0-9]{4,40})(\/share)?$/.exec(p);
        if (bm) {
          const id = bm[1];
          if (bm[2] && method === 'POST') {
            const share = randHex(12);
            const res = await env.DB.prepare('UPDATE boards SET share = ?1 WHERE id = ?2').bind(share, id).run();
            if (!res.meta.changes) return json({ error: 'not_found' }, 404);
            return json({ share });
          }
          if (method === 'PUT') {
            let b = {};
            try { b = await req.json(); } catch (e) { return json({ error: 'bad_json' }, 400); }
            const items = JSON.stringify(cleanItems(b.items));
            if (items.length > 1_500_000) return json({ error: 'too_large' }, 413);
            const now = Date.now();
            const existing = await env.DB.prepare('SELECT share FROM boards WHERE id = ?1').bind(id).first();
            const share = existing ? existing.share : randHex(12);
            await env.DB.prepare(
              `INSERT INTO boards (id, share, name, client, created, updated, items) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
               ON CONFLICT(id) DO UPDATE SET name = excluded.name, client = excluded.client, updated = excluded.updated, items = excluded.items`
            ).bind(id, share, str(b.name, 300) || 'Untitled board', str(b.client, 300), Number.isFinite(+b.created) && +b.created > 0 ? Math.floor(+b.created) : now, now, items).run();
            return json({ ok: true, share, updated: now });
          }
          if (method === 'DELETE') {
            const r = await env.DB.prepare('SELECT items FROM boards WHERE id = ?1').bind(id).first();
            if (r) {
              let items = [];
              try { items = JSON.parse(r.items); } catch (e) {}
              await env.DB.prepare('DELETE FROM boards WHERE id = ?1').bind(id).run();
              await ensureSuggestions(env);
              await env.DB.prepare('DELETE FROM suggestions WHERE board_id = ?1').bind(id).run();
              await deleteMedia(env, items.map((i) => i && i.media).filter(Boolean));
            }
            return json({ ok: true });
          }
        }

        if (p === '/api/upload' && method === 'POST') {
          const type = (req.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
          const ext = EXT[type];
          if (!ext) return json({ error: 'unsupported_type' }, 415);
          const len = +(req.headers.get('content-length') || 0);
          if (len > MAX_FILE) return json({ error: 'too_large' }, 413);
          const buf = await req.arrayBuffer();
          if (!buf.byteLength) return json({ error: 'empty' }, 400);
          if (buf.byteLength > MAX_FILE) return json({ error: 'too_large' }, 413);
          const key = randHex(16) + '.' + ext;
          await env.MEDIA.put(key, buf, { metadata: { type, size: buf.byteLength } });
          return json({ media: key, url: '/m/' + key });
        }

        const mm = /^\/api\/media\/(.+)$/.exec(p);
        if (mm && method === 'DELETE') {
          await deleteMedia(env, [mm[1]]);
          return json({ ok: true });
        }

        return json({ error: 'not_found' }, 404);
      }

      return new Response('Not found', { status: 404, headers: SEC_HEADERS });
    } catch (err) {
      console.error(err && err.stack || err);
      return json({ error: 'server_error' }, 500);
    }
  },
};
