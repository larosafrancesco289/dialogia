// `bun run budget`: what a first visit downloads before the app can draw, from the build in
// dist/. A static import in the wrong place can add a hundred kilobytes without changing
// anything on screen; this is where it shows.

import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

/** Gzipped kilobytes. Raise one only for something every visitor needs at once. */
const BUDGET_KB = { js: 240, css: 30 };

const page = readFileSync('dist/index.html', 'utf8');
const files = [...page.matchAll(/(?:src|href)="\/(assets\/[^"]+\.(js|css))"/g)].map(
  ([, file, kind]) => ({
    file,
    kind: kind as keyof typeof BUDGET_KB,
    kb: gzipSync(readFileSync(`dist/${file}`)).length / 1024,
  }),
);

let over = false;
for (const kind of ['js', 'css'] as const) {
  const own = files.filter((file) => file.kind === kind).sort((a, b) => b.kb - a.kb);
  const total = own.reduce((sum, { kb }) => sum + kb, 0);
  const fits = total <= BUDGET_KB[kind];
  over ||= !fits;
  console.log(
    `${fits ? '✓' : '✗'} ${kind.padEnd(3)} ${total.toFixed(1)} KB of ${BUDGET_KB[kind]} KB`,
  );
  if (!fits)
    for (const { file, kb } of own.slice(0, 12)) console.log(`    ${kb.toFixed(1)} ${file}`);
}
if (over) {
  console.log('\nSomething new loads at startup. Look for a static import of a module that');
  console.log(
    'should come with the feature that uses it: see "What keeps it fast" in ARCHITECTURE.md.',
  );
}
process.exitCode = over ? 1 : 0;
