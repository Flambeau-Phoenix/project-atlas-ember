import fs from 'node:fs';

const paths = [
  '.next/server/app/page.js.nft.json',
  '.next/server/app/api/workspace/[[...segments]]/route.js.nft.json',
  '.next/server/app/api/health/route.js.nft.json',
  '.next/next-server.js.nft.json',
];

const sensitive = (f) =>
  /\.env|ember-preview|scratch|credentials|release[/\\]|Ember_Forge_Redesign_Packet/i.test(f);

for (const p of paths) {
  if (!fs.existsSync(p)) {
    console.log(`${p}: missing`);
    continue;
  }
  const files = JSON.parse(fs.readFileSync(p, 'utf8')).files ?? [];
  const bad = files.filter(sensitive);
  const sample = files.filter((f) => /sample-workspace/.test(f));
  console.log(`${p}: total=${files.length} sample=${sample.length} sensitive=${bad.length}`);
  bad.slice(0, 8).forEach((f) => console.log(`  ${f}`));
}