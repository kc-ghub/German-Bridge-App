// scripts/patch-web-export.mjs
// Post-processes Expo's static web export (dist/index.html) to guarantee
// static PWA & iOS Safari meta tags, manifest link, apple-touch-icon, and 100dvh support.
import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(process.cwd(), 'dist');
const indexPath = path.join(distDir, 'index.html');
const manifestPath = path.join(distDir, 'manifest.json');

if (!fs.existsSync(indexPath)) {
  console.error('Missing dist/index.html. Run `npx expo export --platform web` first.');
  process.exit(1);
}

let html = fs.readFileSync(indexPath, 'utf8');

const viewportTag = '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />';
if (/<meta\s+name="viewport"[^>]*>/i.test(html)) {
  html = html.replace(/<meta\s+name="viewport"[^>]*>/i, viewportTag);
} else {
  html = html.replace('</head>', `    ${viewportTag}\n  </head>`);
}

const requiredHeadTags = [
  { test: /name="apple-mobile-web-app-capable"/i, tag: '<meta name="apple-mobile-web-app-capable" content="yes" />' },
  { test: /name="apple-mobile-web-app-status-bar-style"/i, tag: '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />' },
  { test: /name="apple-mobile-web-app-title"/i, tag: '<meta name="apple-mobile-web-app-title" content="Bridge Lite" />' },
  { test: /name="mobile-web-app-capable"/i, tag: '<meta name="mobile-web-app-capable" content="yes" />' },
  { test: /rel="icon"[^>]*type="image\/png"/i, tag: '<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />' },
  { test: /rel="manifest"/i, tag: '<link rel="manifest" href="/manifest.json" />' },
  { test: /rel="apple-touch-icon"/i, tag: '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />' },
];

const tagsToInject = requiredHeadTags
  .filter(({ test }) => !test.test(html))
  .map(({ tag }) => `    ${tag}`)
  .join('\n');

if (tagsToInject) {
  html = html.replace('</head>', `${tagsToInject}\n  </head>`);
}

if (!html.includes('100dvh')) {
  const safeStyle = `    <style id="pwa-viewport-reset">
      :root {
        --sai-top: env(safe-area-inset-top, 0px);
        --sai-right: env(safe-area-inset-right, 0px);
        --sai-bottom: env(safe-area-inset-bottom, 0px);
        --sai-left: env(safe-area-inset-left, 0px);
      }
      html, body, #root {
        height: 100vh;
        height: 100dvh;
        margin: 0;
        padding: 0;
        overscroll-behavior-y: none;
        touch-action: manipulation;
      }
      #root {
        box-sizing: border-box;
      }
    </style>`;
  html = html.replace('</head>', `${safeStyle}\n  </head>`);
}

fs.writeFileSync(indexPath, html, 'utf8');

// Validate manifest.json and all referenced icons in dist/
if (!fs.existsSync(manifestPath)) {
  console.error('Missing dist/manifest.json');
  process.exit(1);
}
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const iconPaths = [
  ...(Array.isArray(manifest.icons) ? manifest.icons.map((i) => i.src) : []),
  '/apple-touch-icon.png',
];

for (const relPath of iconPaths) {
  const cleanRel = String(relPath || '').replace(/^\/+/, '');
  const full = path.join(distDir, cleanRel);
  if (!fs.existsSync(full)) {
    console.error(`Missing icon asset in dist/: ${relPath}`);
    process.exit(1);
  }
}

console.log('Patched dist/index.html and verified manifest + icon assets cleanly.');
