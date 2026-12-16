// scripts/check-board-parity.mjs
// Fails the build if any control in BOARD_CONTROLS is missing from either
// Portrait or Landscape placement, or if a placement references an unknown id.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const mod = await import(
  pathToFileURL(path.join(ROOT, 'src/features/FortyScores/boardControls.js')).href,
);
const { BOARD_CONTROLS, PORTRAIT_PLACEMENT, LANDSCAPE_PLACEMENT } = mod;

const registryIds = new Set(BOARD_CONTROLS.map((c) => c.id));
const flatten = (placement) => Object.values(placement).flat();
const errors = [];

const checkLayout = (name, placement) => {
  const list = flatten(placement);
  const seen = new Set();
  for (const id of list) {
    if (!registryIds.has(id)) errors.push(`${name}: unknown control id "${id}"`);
    if (seen.has(id)) errors.push(`${name}: duplicate control id "${id}"`);
    seen.add(id);
  }
  for (const id of registryIds) {
    if (!seen.has(id)) errors.push(`${name}: missing control "${id}"`);
  }
};

checkLayout('PORTRAIT_PLACEMENT', PORTRAIT_PLACEMENT);
checkLayout('LANDSCAPE_PLACEMENT', LANDSCAPE_PLACEMENT);

if (errors.length) {
  console.error(`✖ board parity check failed (${errors.length} problem${errors.length > 1 ? 's' : ''}):`);
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
console.log(`✔ board parity check passed (${registryIds.size} controls in both Portrait and Landscape)`);
