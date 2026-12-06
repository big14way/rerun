// Builds RESULTS.md from the reports, their expected results and what Rerun
// said. Run: node proof/table.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const here = new URL('.', import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, here)));
const sets = [
  { title: 'Demo shop reports (we planted the bugs and wrote the reports)', reports: 'shop-reports.json', results: 'shop-results.json' },
  { title: 'Public reports filed by other people', reports: 'real-reports.json', results: 'real-results.json' },
].filter((set) => existsSync(new URL(set.reports, here)) && existsSync(new URL(set.results, here)));

const WORDS = {
  reproduced: 'Reproduced',
  'not-reproduced': 'Not reproduced',
  'could-not-run': 'Could not run',
  'asks-for-address': 'Asked for the address',
  recorded: 'Recorded, not checked',
  'no-result': 'No result',
};
const cell = (text) => String(text ?? '').replaceAll('|', '\\|').replaceAll('\n', ' ');

let right = 0;
let total = 0;
const wrong = [];
const notes = [];
const parts = [];
for (const set of sets) {
  const reports = read(set.reports);
  const run = read(set.results);
  const byId = new Map(run.results.map((result) => [result.id, result]));
  const rows = reports.map((report) => {
    const got = byId.get(report.id) ?? { result: 'no-result' };
    // A result that matches for a reason that proves nothing is not counted.
    const matched = got.result === report.expected;
    const ok = matched && got.sound !== false;
    total += 1;
    if (ok) right += 1;
    else wrong.push({ report, got, matched });
    if (got.note) notes.push(`- **${report.id}** (${got.workItem}): ${got.note}`);
    const how = report.style ?? `public report, ${report.tracker.replace('https://github.com/', '').replace('/issues/', ' #')}`;
    return `| ${report.id} | ${cell(report.summary)} | ${cell(how)} | ${WORDS[report.expected]} | ${WORDS[got.result] ?? got.result} | ${ok ? 'yes' : matched ? '**not counted**' : '**no**'} | ${got.seconds ?? ''} |`;
  });
  parts.push(
    `## ${set.title}\n\nRun on ${run.ranOn}, ${run.site}. Each report was run ${run.runsPerReport === 1 ? 'once' : `${run.runsPerReport} times`}.\n\n` +
      '| Id | Report | How it was written | Expected | Rerun said | Right | Seconds |\n|---|---|---|---|---|---|---|\n' +
      rows.join('\n'),
  );
}

const later = sets.flatMap((set) => read(set.results).afterFix ?? []);

const worst = wrong.filter(({ report, got }) => got.result === 'reproduced' && report.expected !== 'reproduced');
const lines = [
  '# Results',
  '',
  `**Right on ${right} of ${total} reports.**`,
  '',
  `"Reproduced" on a bug that is not there: ${worst.length}.`,
  '',
  ...parts,
  '',
  '## Every result that is wrong or not counted',
  '',
  wrong.length === 0 ? 'None.' : '',
  ...wrong.map(
    ({ report, got, matched }) =>
      `- **${report.id} ${report.summary}** (${got.workItem ?? 'no work item'}). Expected "${WORDS[report.expected]}", Rerun said "${WORDS[got.result] ?? got.result}"${matched ? ' (matches, not counted)' : ''}.\n` +
      `  Steps the agent wrote: ${(got.steps ?? []).map((step) => `\`${step}\``).join(', ') || 'none'}.\n` +
      `  Rerun's comment: ${got.comment ?? 'none'}\n` +
      (got.why ? `  Why it went wrong: ${got.why}\n` : ''),
  ),
  '',
  '## Things that happened during the runs',
  '',
  notes.length === 0 ? 'Nothing to note.' : '',
  ...notes,
  '',
  '## Runs made again after a fix (not counted above)',
  '',
  later.length === 0 ? 'None.' : '',
  ...later.map(
    (run) =>
      `- **${run.id}** run again on ${run.ranOn} (${run.workItem}): ${WORDS[run.result] ?? run.result}. ${run.fix}\n` +
      `  Steps the agent wrote: ${run.steps.map((step) => `\`${step}\``).join(', ')}.\n`,
  ),
  '',
  'The reports and expected results are in this folder and were committed before the reports were run.',
  'The steps each run used are in the results files.',
  '',
];
writeFileSync(new URL('RESULTS.md', here), lines.join('\n'));
console.log(`Right on ${right} of ${total}. Wrong: ${wrong.map(({ report }) => report.id).join(', ') || 'none'}.`);
