// scripts/check-i18n.mjs
// Fails the build when a translation key used in code is missing from `en` or
// `zh-TW`, or when the two language tables do not have identical key sets.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const { translations } = await import(pathToFileURL(path.join(ROOT, 'src/i18n/translations.js')).href);

const LANGS = ['en', 'zh-TW'];
const errors = [];

// 1) Language tables must match exactly.
const enKeys = new Set(Object.keys(translations.en || {}));
const zhKeys = new Set(Object.keys(translations['zh-TW'] || {}));
for (const k of enKeys) if (!zhKeys.has(k)) errors.push(`zh-TW is missing key "${k}"`);
for (const k of zhKeys) if (!enKeys.has(k)) errors.push(`en is missing key "${k}"`);

// 2) Every statically-referenced key must exist in both languages.
const files = [path.join(ROOT, 'App.js')];
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(js|jsx)$/.test(entry.name) && entry.name !== 'translations.js') files.push(full);
  }
};
walk(path.join(ROOT, 'src'));

const patterns = [
  /\bt\(\s*['"]([A-Za-z0-9_.-]+)['"]/g, // t('board.rules')
  /\b\w*[Kk]ey\s*:\s*['"]([A-Za-z0-9_]+\.[A-Za-z0-9_.-]+)['"]/g, // labelKey: 'board.rules'
  /\?\s*['"]([a-z]+\.[A-Za-z0-9_.-]+)['"]\s*:\s*['"]([a-z]+\.[A-Za-z0-9_.-]+)['"]/g, // cond ? 'a.b' : 'c.d'
];

const used = new Map();
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  for (const re of patterns) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      for (const key of m.slice(1).filter(Boolean)) {
        if (!used.has(key)) used.set(key, path.relative(ROOT, file));
      }
    }
  }
}

for (const [key, file] of used) {
  for (const lang of LANGS) {
    if (!(key in (translations[lang] || {}))) errors.push(`${file}: key "${key}" missing in ${lang}`);
  }
}

if (errors.length) {
  console.error(`✖ i18n check failed (${errors.length} problem${errors.length > 1 ? 's' : ''}):`);
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
console.log(`✔ i18n check passed (${enKeys.size} keys per language, ${used.size} referenced keys)`);
