// Runs real steps in a real local browser against the demo shop.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { runSteps } from '../lib/engine.js';
import { parseSteps } from '../lib/steps.js';
import { isPrivateAddress, addressProblem } from '../lib/safety.js';
import { startShop } from './shop-server.js';

let shop;
before(async () => {
  shop = await startShop();
});
after(() => shop.close());

const go = (lines, options = {}) => {
  const { steps, problem } = parseSteps(lines.join('\n').replaceAll('SHOP', shop.url));
  assert.equal(problem, undefined);
  return runSteps(steps, { allowLocal: true, ...options });
};

test('reproduces the NaN total after the last item is removed', async () => {
  const out = await go([
    'open SHOP/shop',
    'click "Add to cart" number 1',
    'click "Cart (1)"',
    'click "Remove"',
    'bug if text "NaN"',
  ]);
  assert.equal(out.verdict, 'reproduced');
  assert.match(out.summary, /Reproduced/);
  assert.ok(out.screen.controls.some((line) => line.startsWith('link "Checkout"')));
});

test('says not reproduced when the page behaves correctly', async () => {
  const out = await go([
    'open SHOP/shop/checkout',
    'click "Place order"',
    'bug if text "Order placed"',
  ]);
  assert.equal(out.verdict, 'not-reproduced');
  assert.match(out.screen.text, /Please enter your full name/);
});

test('stops at a control that is not there and lists what is', async () => {
  const out = await go(['open SHOP/shop/cart', 'click "Delete item"', 'bug if text "NaN"']);
  assert.equal(out.verdict, 'could-not-run');
  assert.equal(out.steps.at(-1).n, 2);
  assert.match(out.summary, /nothing on the page is named "Delete item"/);
  assert.match(out.summary, /button "Apply"/);
  assert.equal(out.stepsNotRun, 1);
});

test('refuses to guess between controls with the same name', async () => {
  const out = await go(['open SHOP/shop', 'click "Add to cart"']);
  assert.equal(out.verdict, 'could-not-run');
  assert.match(out.summary, /matches 4 things/);
});

test('types, selects and reads values', async () => {
  const out = await go([
    'open SHOP/shop/checkout',
    'type "Ada Obi" into "Full name"',
    'select "Lagos" in "State"',
    'bug if text "Delivery to Abuja"',
    'click "Place order"',
    'bug if text "A receipt was sent to ."',
  ]);
  assert.equal(out.verdict, 'reproduced');
  assert.ok(out.screen.controls.includes('textbox "Full name" value "Ada Obi"'));
});

test('a run with no check is only recorded', async () => {
  const out = await go(['open SHOP/shop', 'type "pen" into "Search products"', 'press Enter']);
  assert.equal(out.verdict, 'recorded');
  assert.match(out.screen.text, /No products found for "pen"/);
});

test('private addresses are refused', async () => {
  for (const address of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '192.168.1.5', '::1', 'fd00::1', '::ffff:10.0.0.1']) {
    assert.equal(isPrivateAddress(address), true, address);
  }
  assert.equal(isPrivateAddress('93.184.216.34'), false);
  assert.match(await addressProblem('http://localhost:3000/'), /not a public address/);
  assert.match(await addressProblem('file:///etc/passwd'), /only http and https/);
  const { steps } = parseSteps('open http://127.0.0.1:9/');
  const out = await runSteps(steps);
  assert.equal(out.verdict, 'could-not-run');
});

test('a run that reaches its time limit stops and says at which step', async () => {
  const out = await go(['open SHOP/shop', 'wait 5', 'wait 5', 'click "Add to cart" number 1', 'bug if text "Cart (1)"'], {
    budgetMs: 3000,
  });
  assert.equal(out.verdict, 'could-not-run');
  assert.match(out.summary, /time limit of 3 seconds/);
  assert.ok(out.stepsNotRun >= 1);
  assert.ok(out.seconds < 8, `took ${out.seconds} s`);
});

test('controls the page gave no name can still be used', async () => {
  const out = await go([
    'open SHOP/pages/unnamed',
    'select "Blue" in "unnamed combobox"',
    'type "hello" into "unnamed textbox" number 2',
    'click "unnamed button"',
    'bug if text "Chose Blue, wrote hello"',
  ]);
  assert.equal(out.verdict, 'reproduced', out.summary);
  assert.ok(out.screen.controls.includes('textbox "unnamed textbox" number 1'), out.screen.controls.join('; '));
});

test('words that are in the page but hidden do not count as shown', async () => {
  const hidden = await go(['open SHOP/pages/hidden', 'type "x" into "City"', 'bug if text "Leeds"']);
  assert.equal(hidden.verdict, 'not-reproduced', hidden.summary);
  const invisible = await go(['open SHOP/pages/hidden', 'bug if text "Bradford"']);
  assert.equal(invisible.verdict, 'not-reproduced', invisible.summary);
  const opened = await go(['open SHOP/pages/hidden', 'click "Open list"', 'bug if text "Leeds"']);
  assert.equal(opened.verdict, 'reproduced', opened.summary);
  assert.equal(opened.caution, null);
});

test('a check that was already true before the steps carries a caution', async () => {
  const out = await go(['open SHOP/pages/hidden', 'click "Open list"', 'bug if text "Sheffield"']);
  assert.equal(out.verdict, 'reproduced');
  assert.match(out.summary, /Caution: those words were already on the page/);
  const plain = await go(['open SHOP/pages/hidden', 'bug if text "Sheffield"']);
  assert.equal(plain.caution, null, 'a bug visible on opening the page needs no caution');
});

test('text split across inline elements still reads as one phrase', async () => {
  const out = await go(['open SHOP/pages/hidden', 'bug if text "Always here: Sheffield."']);
  assert.equal(out.verdict, 'reproduced', out.summary);
});

test('an unnamed control takes the name of the label that belongs to it', async () => {
  const widget = await go(['open SHOP/pages/labels', 'click "Cities"', 'bug if text "Cities was opened"']);
  assert.equal(widget.verdict, 'reproduced', widget.summary);
  const box = await go(['open SHOP/pages/labels', 'click "walk the dog"', 'bug if text "Ticked walk the dog"']);
  assert.equal(box.verdict, 'reproduced', box.summary);
  const controls = box.screen.controls.join('; ');
  assert.ok(controls.includes('combobox "Cities"'), controls);
  assert.ok(controls.includes('checkbox "buy milk"'), controls);
  assert.ok(controls.includes('button "unnamed button"'), controls);
  // The field inside this widget already answers to "Town": one match, not two.
  assert.equal(box.screen.controls.filter((line) => line.includes('"Town"')).length, 1, controls);
});

test('a check can ask which tab or filter is selected', async () => {
  const stays = await go(['open SHOP/pages/tabs', 'click "Completed"', 'bug if "All" is selected']);
  assert.equal(stays.verdict, 'not-reproduced', stays.summary);
  assert.match(stays.summary, /"All" is not selected/);
  const jumps = await go(['open SHOP/pages/tabs', 'click "Completed"', 'click "Clear completed"', 'bug if "All" is selected']);
  assert.equal(jumps.verdict, 'reproduced', jumps.summary);
  const other = await go(['open SHOP/pages/tabs', 'click "Completed"', 'click "Clear completed"', 'bug if "Completed" is not selected']);
  assert.equal(other.verdict, 'reproduced', other.summary);
  const controls = stays.screen.controls.join('; ');
  assert.ok(controls.includes('link "Completed" (selected)'), controls);
  assert.ok(controls.includes('link "Home" (selected)'), controls);
  assert.ok(controls.includes('link "Blog" (selected)'), controls);
  assert.ok(!controls.includes('link "Docs" (selected)'), controls);
  const missing = await go(['open SHOP/pages/tabs', 'bug if "Archive" is selected']);
  assert.equal(missing.verdict, 'could-not-run', missing.summary);
});
