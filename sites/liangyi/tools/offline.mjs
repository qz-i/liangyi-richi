#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';

const [sourceArg, destinationArg] = process.argv.slice(2);
if (!sourceArg || !destinationArg) {
  console.error('Usage: node tools/offline.mjs <source.html> <destination.html>');
  process.exit(2);
}
const source = path.resolve(sourceArg);
const destination = path.resolve(destinationArg);
const htmlIn = await fs.readFile(source, 'utf8');
const baseDir = path.dirname(source);
const mime = (file) => ({ '.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg','.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.otf':'font/otf' }[path.extname(file).toLowerCase()] || 'application/octet-stream');
const toData = async (file) => `data:${mime(file)};base64,${(await fs.readFile(file)).toString('base64')}`;
const files = new Map();
async function addFile(file) {
  const abs = path.resolve(file);
  if (!abs.startsWith(baseDir + path.sep) && abs !== baseDir) return;
  try {
    const stat = await fs.stat(abs);
    if (!stat.isFile()) return;
    const key = path.relative(baseDir, abs).split(path.sep).join('/');
    if (!files.has(key)) files.set(key, await toData(abs));
  } catch {}
}
// Include the game art and audio under the source tree so JS-created paths also resolve.
const isRulebook = path.basename(source).toLowerCase() === 'rules.html';
for (const folder of ['art', ...(isRulebook ? [] : ['audio'])]) {
  const root = path.join(baseDir, folder);
  async function walk(dir) {
    let entries;
    try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile() && (!isRulebook || ['crest.svg','daylight.webp'].includes(entry.name))) await addFile(full);
    }
  }
  await walk(root);
}

// Inline local stylesheets, with CSS URLs resolved from the stylesheet location and inlined by esbuild.
let html = htmlIn;
if (process.argv.includes('--play') && !isRulebook) {
  html = html.replace(/<body\b/i, '<body data-open-table');
}
const cssLinks = [...html.matchAll(/<link\b(?=[^>]*\brel\s*=\s*["']?stylesheet\b)(?=[^>]*\bhref\s*=\s*["']([^"']+)["'])[^>]*>/gi)];
for (const match of cssLinks.reverse()) {
  const href = match[1];
  if (/^(?:[a-z]+:|\/\/|#)/i.test(href)) throw new Error(`External stylesheet is not allowed: ${href}`);
  const cssPath = path.resolve(baseDir, decodeURIComponent(href.split(/[?#]/)[0]));
  const result = await build({ entryPoints:[cssPath], bundle:true, write:false, loader:{ '.webp':'dataurl','.png':'dataurl','.jpg':'dataurl','.jpeg':'dataurl','.svg':'dataurl','.woff2':'dataurl','.woff':'dataurl' }, logLevel:'silent' });
  const bundledCss = result.outputFiles[0].text;
  if (/url\(\s*['\"]?(?:https?:|\/\/)/i.test(bundledCss)) throw new Error(`External CSS asset is not allowed in ${href}`);
  html = html.replace(match[0], () => `<style>\n${bundledCss}\n</style>`);
}

// Resolve URLs in authored inline CSS relative to the HTML file as well.
const inlineStyles = [...html.matchAll(/<style\b([^>]*)>([\s\S]*?)<\/style\s*>/gi)];
for (const match of inlineStyles.reverse()) {
  const result = await build({ stdin:{ contents:match[2], resolveDir:baseDir, sourcefile:'inline-style.css', loader:'css' }, bundle:true, write:false, loader:{ '.webp':'dataurl','.png':'dataurl','.jpg':'dataurl','.jpeg':'dataurl','.svg':'dataurl','.woff2':'dataurl','.woff':'dataurl' }, logLevel:'silent' });
  const bundledCss = result.outputFiles[0].text;
  if (/url\(\s*['\"]?(?:https?:|\/\/)/i.test(bundledCss)) throw new Error('External inline CSS asset is not allowed.');
  html = html.replace(match[0], () => `<style${match[1]}>${bundledCss}</style>`);
}

// Bundle every native module entry as a self-executing browser script.
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
for (const match of scripts.reverse()) {
  const attrs = match[1];
  if (!/\btype\s*=\s*["']module["']/i.test(attrs)) {
    if (/\bsrc\s*=/i.test(attrs)) throw new Error('Standalone export cannot keep an external runtime script.');
    continue;
  }
  const srcMatch = attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
  if (srcMatch && /^(?:[a-z]+:|\/\/)/i.test(srcMatch[1])) throw new Error(`External module is not allowed: ${srcMatch[1]}`);
  let options;
  if (srcMatch) options = { entryPoints:[path.resolve(baseDir, decodeURIComponent(srcMatch[1].split(/[?#]/)[0]))] };
  else options = { stdin:{ contents:match[2], resolveDir:baseDir, sourcefile:'inline-entry.js', loader:'js' } };
  const result = await build({ ...options, bundle:true, write:false, platform:'browser', format:'iife', target:['es2020'], logLevel:'silent' });
  let js = result.outputFiles[0].text;
  js = js.replace(/(['"])\.\/art\/player-['"]\s*\+\s*i\s*\+\s*['"]\.webp['"]/g, "globalThis.__LY_ASSET__('art/player-' + i + '.webp')");
  const safeJs = js.replace(/<\/script/gi, '<\\/script');
  html = html.replace(match[0], () => `<script>${safeJs}</script>`);
}

// Protect scripts and styles while scanning markup: JS template attributes are code, not HTML URLs.
const protectedBlocks = [];
html = html.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, block => {
  const marker = `__LY_PROTECTED_${protectedBlocks.length}__`;
  protectedBlocks.push(block);
  return marker;
});
// Inline local image/icon assets in markup; reject remote runtime assets.
const refs = [...html.matchAll(/\b(src|href)\s*=\s*(['"])([^'"]+)\2/gi)];
for (const match of refs.reverse()) {
  const value = match[3];
  if (/^(?:data:|#|mailto:|tel:)/i.test(value)) continue;
  if (/^(?:[a-z]+:|\/\/)/i.test(value)) throw new Error(`External asset is not allowed: ${value}`);
  const local = path.resolve(baseDir, decodeURIComponent(value.split(/[?#]/)[0]));
  await addFile(local);
  const key = path.relative(baseDir, local).split(path.sep).join('/');
  const data = files.get(key);
  if (data) html = html.slice(0, match.index) + match[0].replace(value, () => data) + html.slice(match.index + match[0].length);
}
for (let i = 0; i < protectedBlocks.length; i++) html = html.replace(`__LY_PROTECTED_${i}__`, () => protectedBlocks[i]);
const mapLiteral = JSON.stringify(Object.fromEntries(files));
const helper = `<script>globalThis.__LY_FILES__=${mapLiteral};globalThis.__LY_ASSET__=p=>globalThis.__LY_FILES__[String(p).replace(/^\\.\\//,'')]||p;</script>`;
html = html.replace(/<\/head\s*>/i, () => `${helper}</head>`);
// Embed any remaining local CSS url() paths for styles not passed through a linked stylesheet.
await fs.mkdir(path.dirname(destination), { recursive:true });
await fs.writeFile(destination, html, 'utf8');
console.log(`Wrote ${destination} (${(Buffer.byteLength(html)/1024/1024).toFixed(2)} MiB, ${files.size} embedded assets)`);
