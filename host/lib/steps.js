// The step language. The agent writes one step per line; this turns the text
// into a list the browser engine can run, or says which line it cannot read.

export const GRAMMAR = [
  'open https://example.com/page',
  'click "Name of a button or link"',
  'click "Add to cart" number 2',
  'type "some text" into "Field name"',
  'select "Option" in "Field name"',
  'press Enter',
  'wait 2',
  'bug if text "words shown only when the bug happens"',
  'bug if no text "words that are missing when the bug happens"',
  'bug if "Name of a tab, filter or menu item" is selected',
  'bug if "Name of a tab, filter or menu item" is not selected',
].join('\n');

export const MAX_STEPS = 20;

const Q = '"([^"]*)"';
const ORDINAL = '(?:\\s+number\\s+(\\d+))?';
const RULES = [
  [new RegExp(`^open\\s+"?(\\S+?)"?$`, 'i'), (m) => ({ kind: 'open', url: m[1] })],
  [new RegExp(`^click\\s+${Q}${ORDINAL}$`, 'i'), (m) => ({ kind: 'click', name: m[1], nth: num(m[2]) })],
  [
    new RegExp(`^type\\s+${Q}\\s+into\\s+${Q}${ORDINAL}$`, 'i'),
    (m) => ({ kind: 'type', value: m[1], name: m[2], nth: num(m[3]) }),
  ],
  [
    new RegExp(`^select\\s+${Q}\\s+in\\s+${Q}${ORDINAL}$`, 'i'),
    (m) => ({ kind: 'select', value: m[1], name: m[2], nth: num(m[3]) }),
  ],
  [/^press\s+([A-Za-z][A-Za-z0-9]*)$/i, (m) => ({ kind: 'press', key: keyName(m[1]) })],
  [/^wait\s+(\d+(?:\.\d+)?)(?:\s*(?:s|sec|seconds?))?$/i, (m) => ({ kind: 'wait', seconds: Math.min(Number(m[1]), 5) })],
  [
    new RegExp(`^bug\\s+if\\s+${Q}${ORDINAL}\\s+is\\s+(not\\s+)?(?:selected|highlighted|active)$`, 'i'),
    (m) => ({ kind: 'check', state: 'selected', name: m[1], nth: num(m[2]), absent: Boolean(m[3]) }),
  ],
  [new RegExp(`^bug\\s+if\\s+no\\s+text\\s+${Q}$`, 'i'), (m) => ({ kind: 'check', value: m[1], absent: true })],
  [new RegExp(`^bug\\s+if\\s+text\\s+${Q}$`, 'i'), (m) => ({ kind: 'check', value: m[1], absent: false })],
];

const num = (s) => (s ? Number(s) : undefined);

const KEYS = { enter: 'Enter', return: 'Enter', tab: 'Tab', escape: 'Escape', esc: 'Escape', space: 'Space', backspace: 'Backspace', delete: 'Delete', arrowdown: 'ArrowDown', arrowup: 'ArrowUp', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight' };
const keyName = (raw) => KEYS[raw.toLowerCase()] ?? raw;

// Returns { steps } or { problem } naming the first line that is not a step.
export function parseSteps(text) {
  const lines = String(text ?? '')
    .replace(/[“”]/g, '"')
    .replace(/`/g, '')
    .split(/\r?\n|\\n/)
    .map((line) => line.trim().replace(/^(?:\d+[.)]|[-*•])\s+/, '').replace(/[.;]$/, '').trim())
    .filter(Boolean);
  if (lines.length === 0) return { problem: 'There are no steps. Write one step per line.' };
  if (lines.length > MAX_STEPS) return { problem: `Too many lines (${lines.length}). The limit is ${MAX_STEPS}.` };

  const steps = [];
  for (const [index, line] of lines.entries()) {
    let step;
    for (const [pattern, build] of RULES) {
      const match = line.match(pattern);
      if (match) {
        step = build(match);
        break;
      }
    }
    if (!step) return { problem: `Line ${index + 1} is not a step I can run: ${line}` };
    if (step.kind !== 'wait' && step.kind !== 'press' && step.kind !== 'open' && !(step.name ?? step.value)) {
      return { problem: `Line ${index + 1} has an empty name: ${line}` };
    }
    steps.push({ ...step, text: line });
  }
  if (steps[0].kind !== 'open') return { problem: 'The first step must be: open <address>' };
  return { steps };
}
