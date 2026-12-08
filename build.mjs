// Builds dist/worker.js: one Cloudflare Worker file with the editor and client pages inlined.
// Runs automatically before every `wrangler deploy` (see [build] in wrangler.toml).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const src = (f) => readFileSync(new URL(`./src/${f}`, import.meta.url), 'utf8');

const css = src('app.css');
const START = '/* ---------- start ---------- */';
const appJs = src('app.js').replace(START, src('export.js') + '\n' + src('adsets.js') + '\n' + src('home.js') + '\n' + START);

const app = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Creative Review Board</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>${css}
</style></head><body>
${src('app_body.html')}
<script>
${appJs}
</script>
</body></html>
`;

const js = `const APP_HTML = ${JSON.stringify(app)};\nconst SHARE_HTML = ${JSON.stringify(src('share.html'))};\n\n${src('server.js')}`;
mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('./dist/worker.js', import.meta.url), js);
console.log(`dist/worker.js ${Buffer.byteLength(js)} bytes`);
