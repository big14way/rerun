import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSteps } from '../lib/steps.js';

test('reads every kind of step', () => {
  const { steps, problem } = parseSteps(
    [
      'open https://example.com/shop',
      '2. click "Add to cart" number 2',
      '- type "2" into "Quantity"',
      'select "Lagos" in "State".',
      'press enter',
      'wait 2 seconds',
      'bug if text “Total: NaN”',
      'bug if no text "Order placed"',
    ].join('\n'),
  );
  assert.equal(problem, undefined);
  assert.deepEqual(
    steps.map(({ text, ...rest }) => rest),
    [
      { kind: 'open', url: 'https://example.com/shop' },
      { kind: 'click', name: 'Add to cart', nth: 2 },
      { kind: 'type', value: '2', name: 'Quantity', nth: undefined },
      { kind: 'select', value: 'Lagos', name: 'State', nth: undefined },
      { kind: 'press', key: 'Enter' },
      { kind: 'wait', seconds: 2 },
      { kind: 'check', value: 'Total: NaN', absent: false },
      { kind: 'check', value: 'Order placed', absent: true },
    ],
  );
});

test('accepts steps joined by a written-out \\n', () => {
  const { steps } = parseSteps('open https://example.com\\nclick "Go"');
  assert.equal(steps.length, 2);
});

test('names the line it cannot read', () => {
  assert.match(parseSteps('open https://example.com\nhover over the menu').problem, /Line 2 is not a step/);
});

test('needs an address first', () => {
  assert.match(parseSteps('click "Go"').problem, /first step must be/);
  assert.match(parseSteps('').problem, /no steps/);
});

test('reads checks on which tab or filter is selected', () => {
  const { steps } = parseSteps('open https://example.com\nbug if "All" is selected\nbug if "Completed" number 2 is not selected');
  assert.deepEqual(
    steps.slice(1).map(({ text, ...rest }) => rest),
    [
      { kind: 'check', state: 'selected', name: 'All', nth: undefined, absent: false },
      { kind: 'check', state: 'selected', name: 'Completed', nth: 2, absent: true },
    ],
  );
});
