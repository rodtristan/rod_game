// Bangun ulang src/components/ui/icons.generated.ts: ambil literal ikon (baris yang memuat "icon"/"Icon"/"name=") dari
// web/src + seed menu API, simpan yang benar-benar ada di lucide-react. Jalankan: npm run icons
import fs from 'node:fs';
import path from 'node:path';
import * as lucide from 'lucide-react';

const root = path.resolve(import.meta.dirname, '..');
const files = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(tsx?|mjs)$/.test(e.name) && !e.name.endsWith('icons.generated.ts')) files.push(p);
  }
};
walk(path.join(root, 'src'));
const seed = path.join(root, '../api/src/database/seed.ts');
for (const f of [seed, path.join(root, '../api/src/modules/games/engines/index.ts')]) if (fs.existsSync(f)) files.push(f);

const pascal = (k) => k.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());
const names = new Set(['circle', 'inbox']);
for (const f of files) {
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!/icon|name=/i.test(line)) continue;
    for (const m of line.matchAll(/['"]([a-z][a-z0-9]*(?:-[a-z0-9]+)*)['"]/g)) if (lucide[pascal(m[1])]?.$$typeof || typeof lucide[pascal(m[1])] === 'object') names.add(m[1]);
  }
}
const list = [...names].filter((n) => lucide[pascal(n)]).sort();
const out = `// ================================================================
// icons.generated.ts — Registri ikon statis rod_game (${list.length} ikon)
// ================================================================
// Jangan edit manual: \`npm run icons\` (scripts/gen-icons.mjs). Hanya ikon yang dipakai yang ikut bundle.
// ================================================================

import {
  type LucideIcon,
${[...new Set(list.map(pascal))].map((p) => `  ${p},`).join('\n')}
} from 'lucide-react';

export const ICONS: Record<string, LucideIcon> = {
${list.map((n) => `  ${JSON.stringify(n)}: ${pascal(n)},`).join('\n')}
};

export const FALLBACK_ICON: LucideIcon = Circle;
`;
fs.writeFileSync(path.join(root, 'src/components/ui/icons.generated.ts'), out);
console.log(`${list.length} ikon`);
