import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const emulated = process.argv.includes('--emulator');
const out = emulated ? 'test-dist' : 'dist';
const pagesUrl = 'https://siliconyc.github.io/pseudo-blog/pages/sports-day/';
const hostingUrl = 'https://kids-field-day-demo.web.app/';
const production = !emulated;
const template = await readFile('index.html', 'utf8');

const staticFiles = [
  'manifest.webmanifest', 'icon.svg', 'credits.txt', 'media/OFL.txt', 'media/kuaile.woff2',
  'media/sunny.webp', 'media/race.webp', 'media/games.webp', 'media/share.jpg', 'media/tug.webp', 'media/relay.webp', 'media/pk.webp', 'media/family.webp',
];

const svg = await readFile('../icon.svg');
for (const size of [32, 180, 192, 512]) {
  const file = 'media/icon-' + size + '.png';
  const icon = new Resvg(svg, { fitTo: { mode: 'width', value: size }, background: size === 32 ? 'transparent' : '#fff9eb' });
  if (production) await writeFile('../' + file, icon.render().asPng());
  staticFiles.push(file);
}

await rm(out, { recursive: true, force: true });
await mkdir(out + '/media', { recursive: true });
for (const file of staticFiles) await copyFile('../' + file, join(out, file));

const result = await build({
  entryPoints: ['src/main.tsx'], external: ['../media/*'],
  entryNames: 'app-[hash]', chunkNames: 'part-[hash]',
  bundle: true, splitting: true, format: 'esm', jsx: 'automatic', minify: production,
  legalComments: 'external', charset: 'utf8', target: ['chrome94', 'safari15', 'firefox95'],
  metafile: true, outdir: out + '/bundle',
  define: { __EMULATOR__: String(emulated), 'process.env.NODE_ENV': '"production"' },
  logLevel: 'info',
});
const [main, info] = Object.entries(result.metafile.outputs).find(([, item]) => item.entryPoint === 'src/main.tsx');
const licenses = new Set();
for (const file of await readdir(out + '/bundle')) {
  if (!file.endsWith('.LEGAL.txt')) continue;
  const path = join(out, 'bundle', file);
  licenses.add(await readFile(path, 'utf8'));
  await rm(path);
}
const packages = new Set();
for (const input of Object.keys(result.metafile.inputs)) {
  const found = input.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/);
  if (found) packages.add(found[1]);
}
for (const name of [...packages].sort()) {
  const dir = join('node_modules', name);
  const file = (await readdir(dir)).find((file) => /^licen[cs]e(\.(md|txt))?$/i.test(file));
  if (file) licenses.add(await readFile(join(dir, file), 'utf8'));
}
await writeFile(out + '/bundle/licenses.txt', [...licenses].join('\n\n'));

// 首屏依赖并行下载。只有收到正式邀请或打开管理页时才预连接云服务。
const relative = (path) => './' + path.slice(out.length + 1);
const modules = info.imports.filter((item) => item.kind === 'import-statement' && !item.external)
  .map((item) => '<link rel="modulepreload" href="' + relative(item.path) + '">');
const cloud = Object.entries(result.metafile.outputs).find(([, item]) => item.entryPoint === 'src/cloud.ts')[0];
const connections = production ? ['https://identitytoolkit.googleapis.com', 'https://firestore.googleapis.com'] : [];
const warmup = `if (/^#(?:admin$|join=[0-9a-f]{36})/.test(location.hash)) {
  for (const url of ${JSON.stringify([...connections, relative(cloud)])}) {
    const link = document.createElement('link');
    link.rel = url.startsWith('.') ? 'modulepreload' : 'preconnect';
    link.crossOrigin = 'anonymous';
    link.href = url;
    document.head.append(link);
  }
}`;
const hash = createHash('sha256').update(warmup).digest('base64');
const csp = [
  "default-src 'self'", "base-uri 'none'", "object-src 'none'", "form-action 'self'",
  "img-src 'self' data:", "font-src 'self'", "style-src 'self' 'unsafe-inline'",
  "script-src 'self' 'sha256-" + hash + "' https://apis.google.com https://www.gstatic.com",
  "connect-src 'self' https://*.googleapis.com https://kids-field-day-demo.firebaseapp.com" +
    (emulated ? ' http://127.0.0.1:18080 http://127.0.0.1:19099' : ''),
  'frame-src https://kids-field-day-demo.firebaseapp.com https://accounts.google.com' +
    (emulated ? ' http://127.0.0.1:19099' : ''),
].join('; ');
function page(site) {
  return template
    .replace('{{csp}}', csp)
    .replace('{{modules}}', modules.join('\n    '))
    .replace('{{warmup}}', warmup)
    .replace('{{site}}', site)
    .replace('{{script}}', main.slice(out.length + 1))
    .replace('{{styles}}', info.cssBundle.slice(out.length + 1));
}
await writeFile(out + '/index.html', page(hostingUrl));
if (production) {
  // 仓库从 dev 根目录直接发布。只同步本页面生成的资源，保留相邻页面和独立源代码。
  const target = '../bundle';
  await mkdir(target, { recursive: true });
  const outputs = await readdir(out + '/bundle');
  for (const file of outputs) await copyFile(join(out, 'bundle', file), join(target, file));
  await writeFile('../index.html', page(pagesUrl));
  for (const file of await readdir(target)) {
    if (/^(app|part)-[A-Z0-9]+\.(js|css)$/.test(file) && !outputs.includes(file)) await rm(join(target, file));
  }
}
