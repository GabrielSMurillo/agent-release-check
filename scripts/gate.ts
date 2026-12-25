/** Release gate for the terminal and CI: exits with 1 if any test call breaks. */
import { parseArgs } from 'node:util';
import { DEFECTS, type Defect } from '../src/engine/agent.ts';
import { CHANGES } from '../src/engine/changes.ts';
import { failed, runAll } from '../src/engine/check.ts';

const { values } = parseArgs({
  options: { change: { type: 'string' }, coverage: { type: 'boolean' } },
});

if (values.coverage) {
  const defects = Object.keys(DEFECTS) as Defect[];
  const count = { conversation: 0, records: 0 };
  console.log(
    '| Planted mistake | Reading the conversation | Checking the records |\n|---|---|---|',
  );
  for (const d of defects) {
    const results = runAll([d]);
    const cells = (['conversation', 'records'] as const).map((mode) => {
      const found = results.some((r) => failed(r, mode));
      count[mode] += Number(found);
      return found ? 'Found' : 'Missed';
    });
    console.log(`| ${DEFECTS[d]} | ${cells.join(' | ')} |`);
  }
  const n = defects.length;
  console.log(`| **Total** | **${count.conversation} of ${n}** | **${count.records} of ${n}** |`);
  if (count.records < n) process.exitCode = 1;
} else {
  const change = CHANGES.find((c) => c.id === values.change);
  if (values.change && !change) {
    console.error(`Unknown change. Use one of: ${CHANGES.map((c) => c.id).join(', ')}`);
    process.exit(2);
  }
  const results = runAll(change?.breaks);
  for (const r of results) {
    console.log(`${failed(r) ? 'FAIL' : 'pass'}  ${r.call.title}`);
    for (const p of r.problems) console.log(`      ${p.text}`);
  }
  const bad = results.filter((r) => failed(r)).length;
  console.log(
    `\n${bad ? 'Do not release' : 'Ready to release'}: ${results.length - bad} of ${results.length} calls passed.`,
  );
  if (bad) process.exitCode = 1;
}
