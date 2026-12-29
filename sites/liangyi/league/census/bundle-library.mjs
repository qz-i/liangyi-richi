import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const output = path.resolve(process.argv[2] || '/workspace/review/census/library/两仪立直-全量牌谱库.html');
const template = fs.readFileSync(path.join(here, 'library.html'), 'utf8');
const tileCss = fs.readFileSync(path.resolve(here, '../../dist/ui/tiles.css'), 'utf8');
const css = fs.readFileSync(path.join(here, 'library.css'), 'utf8');
const js = (await build({
  entryPoints: [path.join(here, 'library.js')],
  bundle: true,
  minify: true,
  write: false,
  format: 'iife',
  platform: 'browser',
  target: ['es2022'],
})).outputFiles[0].text;
const escapeStyle = value => value.replace(/<\/style/gi, '<\\/style');
const escapeScript = value => value.replace(/<\/script/gi, '<\\/script');
const html = template
  .replace('@@TILES@@', () => escapeStyle(tileCss))
  .replace('@@LIBRARY_CSS@@', () => escapeStyle(css))
  .replace('@@APP@@', () => escapeScript(js));
if (html.includes('@@TILES@@') || html.includes('@@LIBRARY_CSS@@') || html.includes('@@APP@@')) {
  throw new Error('HTML template has an unresolved bundle marker');
}
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, html, 'utf8');
console.log(`Built ${output} (${Buffer.byteLength(html)} bytes)`);
