// Maintainer build: assembles src/ into a single self-contained index.html and
// computes the Content-Security-Policy hashes for the inline <script> and <style>.
// Usage: node build.mjs [--url https://your.site/qatra/] [--author "Your Name"]
// End users never need this: they just open index.html.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const arg = (name, def) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : def; };
const CANONICAL = arg('--url', 'https://example.com/qatra/');
const AUTHOR = arg('--author', 'Qatra contributors');
if (!/^https:\/\/[^\s"<>]+\/$/.test(CANONICAL)) throw new Error('--url must be an absolute https URL ending in /');
if (/["<>]/.test(AUTHOR)) throw new Error('--author must not contain quotes or angle brackets');

const VERSION = '1.0.0';
// Browsers normalise CRLF to LF before hashing inline code, so normalise here too.
const lf = s => s.replace(/\r\n?/g, '\n');
const css = lf(readFileSync('src/app.css', 'utf8'));
const js = readdirSync('src/js').filter(f => f.endsWith('.js')).sort().map(f => lf(readFileSync('src/js/' + f, 'utf8'))).join('\n');
const logo = readFileSync('src/logo-path.txt', 'utf8').trim();
if (/<\/script/i.test(js) || /<\/style/i.test(css)) throw new Error('Inline code must not contain closing tags');
if (/fetch\(|XMLHttpRequest|WebSocket|sendBeacon|importScripts|eval\(|new Function/.test(js)) throw new Error('Network or eval API found in app code');

const sha = s => "'sha256-" + createHash('sha256').update(s, 'utf8').digest('base64') + "'";
let html = lf(readFileSync('src/template.html', 'utf8'));
const fill = (k, v) => { html = html.split('{{' + k + '}}').join(v); };
fill('SCRIPT_HASH', sha(js));
fill('STYLE_HASH', sha(css));
fill('CANONICAL', CANONICAL);
fill('AUTHOR', AUTHOR);
fill('VERSION', VERSION);
fill('LOGO_PATH_URL', logo.replace(/ /g, '%20'));
fill('LOGO_PATH', logo);
html = html.replace('<style>{{CSS}}</style>', () => '<style>' + css + '</style>');
html = html.replace('<script>{{JS}}</script>', () => '<script>' + js + '</script>');
if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('Unfilled placeholder in template');
writeFileSync('index.html', html);
writeFileSync('logo.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70 80" width="70" height="80"><title>Qatra</title><path fill="#128a93" d="' + logo + '"/></svg>\n');
console.log('index.html', (html.length / 1024).toFixed(1) + ' KB', '\nscript', sha(js), '\nstyle ', sha(css));
