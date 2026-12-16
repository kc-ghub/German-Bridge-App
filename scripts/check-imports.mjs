// scripts/check-imports.mjs
// Fails the build when a relative named import is not exported by its target.
// (This would have caught the SUIT_SYMBOL runtime crash.)
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const files = [path.join(ROOT, 'App.js')];
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(js|jsx|mjs)$/.test(entry.name)) files.push(full);
  }
};
walk(path.join(ROOT, 'src'));

const resolveFile = (fromFile, spec) => {
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [base, `${base}.js`, `${base}.jsx`, `${base}.mjs`, path.join(base, 'index.js')];
  return candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile()) || null;
};

const exportCache = new Map();
const collectExports = (file, seen = new Set()) => {
  if (exportCache.has(file)) return exportCache.get(file);
  if (seen.has(file)) return { names: new Set(), hasDefault: false };
  seen.add(file);
  const text = fs.readFileSync(file, 'utf8');
  const names = new Set();
  let hasDefault = /export\s+default\b/.test(text);

  for (const m of text.matchAll(/export\s+(?:async\s+)?(?:const|let|var|function\*?|class)\s+([A-Za-z0-9_$]+)/g)) names.add(m[1]);
  for (const m of text.matchAll(/export\s*\{([^}]*)\}/g)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (!name) continue;
      if (name === 'default') hasDefault = true;
      else names.add(name);
    }
  }
  for (const m of text.matchAll(/export\s*\*\s*from\s*['"](\.[^'"]+)['"]/g)) {
    const target = resolveFile(file, m[1]);
    if (target) for (const n of collectExports(target, seen).names) names.add(n);
  }
  const result = { names, hasDefault };
  exportCache.set(file, result);
  return result;
};

const errors = [];
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  const re = /import\s+([^'";]+?)\s+from\s+['"](\.[^'"]+)['"]/g;
  let m;
  while ((m = re.exec(text))) {
    const clause = m[1].trim();
    const target = resolveFile(file, m[2]);
    const rel = path.relative(ROOT, file);
    if (!target) {
      errors.push(`${rel}: cannot resolve "${m[2]}"`);
      continue;
    }
    const { names, hasDefault } = collectExports(target);
    const named = clause.match(/\{([^}]*)\}/);
    const defaultPart = clause.replace(/\{[^}]*\}/, '').replace(/,/g, '').trim();
    if (defaultPart && !defaultPart.startsWith('*') && !hasDefault) {
      errors.push(`${rel}: "${m[2]}" has no default export (imported as ${defaultPart})`);
    }
    if (named) {
      for (const part of named[1].split(',')) {
        const name = part.trim().split(/\s+as\s+/)[0].trim();
        if (name && !names.has(name)) errors.push(`${rel}: "${name}" is not exported by ${path.relative(ROOT, target)}`);
      }
    }
  }
}

if (errors.length) {
  console.error(`✖ import check failed (${errors.length} problem${errors.length > 1 ? 's' : ''}):`);
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
console.log(`✔ import check passed (${files.length} files)`);
