'use strict';
// File-only build. No package downloads or remote assets.
const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const cfg = require('./package.json');
const read = (n) => fs.readFileSync(path.join(root, n), 'utf8').replace(/\r\n/g, '\n');
const compileParts = (files) => files.map(n => read('src/' + n)).join('\n');
const html = read('src/index.html');
const img = fs.readFileSync(path.join(root, 'assets/room.png'));
if (img.readUInt32BE(16) !== 1536 || img.readUInt32BE(20) !== 1024) {
  throw new Error('办公室背景尺寸应为 1536 × 1024，请同步校对工位坐标。');
}
const literalText = (s) => JSON.stringify(s.trim()
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll("'", '&#39;')).slice(1, -1);
const favicon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="5" fill="#14253c"/><path fill="#77eac6" d="M3 4H21V18H3z M9 18h6v2h3v1H6v-1h3z"/><path fill="#15304c" d="M5 6h14v10H5z"/><path fill="#77eac6" d="M8 9h2v3H8z M14 9h2v3h-2zM11 13h2v1h-2z"/></svg>';
const embedded = {
  STYLE: compileParts(['shell.css', 'seats.css', 'views.css', 'responsive.css', 'live.css',
    'finishes.css', 'appearance.css', 'layouts.css', 'personalize.css', 'edge-picker.css']),
  BACKDROPS: read('src/backdrops.svg'),
  ROOM: img.toString('base64'),
  ICO: encodeURIComponent(favicon),
  PARSER: read('src/reader.js'),
  ART: read('src/art.js'),
  APP: compileParts(['floors.js', 'supervisor.js', 'seats.js', 'app.js', 'controls.js']),
  SOURCE: compileParts(['source.js','panel.js','live.js','edge-art.js','edge-picker.js','appearance.js']),
  PROMPT: literalText(read('docs/场景提示词.txt')),
  LICENSE: literalText(read('THIRD_PARTY_NOTICES.txt')),
  VERSION: cfg.version
};
const out = Object.entries(embedded).reduce((doc, [key, value]) =>
  doc.replaceAll('%%' + key + '%%', () => value), html);
if (/%%[A-Z]+%%/.test(out)) throw new Error('未解析的模板内容');
const { Script } = require('node:vm');
new Script(embedded.PARSER);
new Script(out.split('<script>')[1].split('</script>')[0]);
const output = path.join(root, 'dist', '像素办公室.html');
fs.mkdirSync(path.dirname(output), {recursive: true});
fs.writeFileSync(output, out, 'utf8');
console.log('像素办公室 v' + cfg.version + ' · ' + Buffer.byteLength(out) + ' bytes');
