// Runs a list of steps in a headless browser and reports what happened.
// Controls are found through the browser's accessibility tree, so the names
// the agent sees in a "look" are exactly the names a step can use.
import puppeteer from 'puppeteer-core';
import { Recorder } from './recorder.js';
import { addressProblem, isPublicHost } from './safety.js';

const VIEWPORT = { width: 1280, height: 720, deviceScaleFactor: 1 };
const CONTROL_ROLES = new Set([
  'button', 'link', 'textbox', 'searchbox', 'combobox', 'listbox', 'checkbox', 'radio', 'switch', 'tab',
  'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'slider', 'spinbutton', 'treeitem',
]);
const EDIT_ROLES = new Set(['textbox', 'searchbox', 'combobox', 'spinbutton']);
const CHOICE_ROLES = new Set(['combobox', 'listbox']);
const SKIP_ROLES = new Set(['RootWebArea', 'InlineTextBox', 'LineBreak', 'none', 'generic']);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

// A step that could not be carried out, with a reason a person can act on.
class StepError extends Error {}

export async function launchBrowser() {
  if (process.env.LOCAL_CHROME) {
    return puppeteer.launch({ executablePath: process.env.LOCAL_CHROME, headless: true, defaultViewport: VIEWPORT });
  }
  const { default: chromium } = await import('@sparticuz/chromium');
  return puppeteer.launch({
    executablePath: await chromium.executablePath(),
    args: chromium.args,
    headless: true,
    defaultViewport: VIEWPORT,
  });
}

// Every node of the page's accessibility tree that is exposed to a user, in
// reading order.
async function readTree(client) {
  const { nodes } = await client.send('Accessibility.getFullAXTree');
  const byId = new Map(nodes.map((node) => [node.nodeId, node]));
  const root = nodes.find((node) => !node.parentId) ?? nodes[0];
  const out = [];
  const stack = root ? [root] : [];
  while (stack.length) {
    const node = stack.pop();
    const role = node.role?.value ?? '';
    if (!node.ignored && !SKIP_ROLES.has(role)) {
      const flag = (name) => node.properties?.find((p) => p.name === name)?.value?.value;
      // A control the page gave no name still has to be reachable, so it is
      // called "unnamed <role>"; several of them are told apart by number.
      const given = String(node.name?.value ?? '').replace(/\s+/g, ' ').trim();
      const unnamed = !given && CONTROL_ROLES.has(role) && role !== 'option';
      out.push({
        role,
        unnamed,
        name: unnamed ? `unnamed ${role}` : given,
        value: node.value?.value === undefined ? undefined : String(node.value.value),
        disabled: flag('disabled') === true,
        checked: flag('checked'),
        selected: flag('selected') === true || flag('pressed') === 'true' || flag('pressed') === true,
        backendId: node.backendDOMNodeId,
      });
    }
    const children = (node.childIds ?? []).map((id) => byId.get(id)).filter(Boolean);
    for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
  }
  const named = new Set(out.filter((node) => !node.unnamed && CONTROL_ROLES.has(node.role)).map((node) => norm(node.name)));
  await borrowLabels(client, out.filter((node) => node.unnamed && node.backendId).slice(0, 40), named);
  const chosen = await chosenIds(client);
  for (const node of out) if (node.backendId && chosen.has(node.backendId)) node.selected = true;
  return out;
}

// The elements a page shows as the chosen one of a group: the current tab,
// filter or menu item. Pages say this in different ways, so this reads the
// standard marks and the class names almost everyone uses. Runs inside the
// page.
function chosenElements() {
  const marked = document.querySelectorAll(
    '[aria-current]:not([aria-current="false"]), [aria-selected="true"], [aria-pressed="true"], ' +
      '.selected, .active, .current, .is-selected, .is-active, .is-current',
  );
  const out = [];
  for (const el of marked) {
    if (out.length >= 40) break;
    if (typeof el.checkVisibility === 'function' && !el.checkVisibility()) continue;
    out.push(el);
    // The mark is often on the list item around the link or button.
    if (el.matches('li, [role="presentation"], [role="none"]')) {
      const inner = el.querySelector(':scope > a, :scope > button, :scope > [role="tab"], :scope > [role="link"]');
      if (inner) out.push(inner);
    }
  }
  return out;
}

async function chosenIds(client) {
  const ids = new Set();
  try {
    const { result } = await client.send('Runtime.evaluate', {
      expression: `(${chosenElements.toString()})()`,
      objectGroup: 'rerun-chosen',
    });
    if (!result?.objectId) return ids;
    const { result: props } = await client.send('Runtime.getProperties', { objectId: result.objectId, ownProperties: true });
    await Promise.all(
      props
        .filter((prop) => /^\d+$/.test(prop.name) && prop.value?.objectId)
        .map(async (prop) => {
          const { node } = await client.send('DOM.describeNode', { objectId: prop.value.objectId });
          if (node?.backendNodeId) ids.add(node.backendNodeId);
        }),
    );
  } catch {
    // Without the marks the run still works; only "is selected" checks need them.
  } finally {
    await client.send('Runtime.releaseObjectGroup', { objectGroup: 'rerun-chosen' }).catch(() => {});
  }
  return ids;
}

// The label a person would read as belonging to a control the page left
// without a name. Runs inside the page, with the control as `this`.
function labelNearby() {
  if (!(this instanceof Element)) return { label: '' };
  const read = (el) => (el.innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();
  // A label the page points at something inside this control: widgets often
  // wrap the real field and hide it.
  const ids = [...this.querySelectorAll('[id]')].map((el) => el.id).filter(Boolean).slice(0, 20);
  for (const id of ids) {
    const label = document.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (label && read(label)) return { label: read(label), via: id };
  }
  // A label wrapped around it.
  const around = this.closest('label');
  if (around && read(around)) return { label: read(around) };
  // A label right beside it that points at nothing else.
  const free = (el) => el && el.tagName === 'LABEL' && !el.htmlFor && read(el);
  return { label: free(this.nextElementSibling) || free(this.previousElementSibling) || '' };
}

// Gives unnamed controls the name of the label that visibly belongs to them,
// so "Cities" can be clicked even when the page never tied the two together.
// The rest stay "unnamed <role>".
async function borrowLabels(client, nodes, named) {
  const found = await Promise.all(
    nodes.map(async (node) => {
      try {
        const { object } = await client.send('DOM.resolveNode', { backendNodeId: node.backendId });
        const { result } = await client.send('Runtime.callFunctionOn', {
          objectId: object.objectId,
          functionDeclaration: labelNearby.toString(),
          returnByValue: true,
        });
        return result?.value ?? null;
      } catch {
        // The node went away while we were reading; it keeps its plain name.
        return null;
      }
    }),
  );
  // A widget is often several nested controls around one field. Only the
  // outermost takes the field's label, and none does when the field itself
  // already answers to that name, or the name would match twice.
  const taken = new Set();
  for (const [i, node] of nodes.entries()) {
    const label = String(found[i]?.label ?? '').replace(/\s+/g, ' ').trim();
    const via = found[i]?.via;
    if (!label || (via && (taken.has(via) || named.has(norm(label))))) continue;
    if (via) taken.add(via);
    node.name = label.slice(0, 80);
  }
}

const describe = (node) => `${node.role} "${node.name}"`;

function listControls(tree, limit = 120) {
  const controls = tree.filter((node) => CONTROL_ROLES.has(node.role) && node.role !== 'option');
  const seen = new Map();
  const total = new Map();
  for (const node of controls) total.set(describe(node), (total.get(describe(node)) ?? 0) + 1);
  return controls.slice(0, limit).map((node) => {
    const key = describe(node);
    const index = (seen.get(key) ?? 0) + 1;
    seen.set(key, index);
    let line = key;
    if (total.get(key) > 1) line += ` number ${index}`;
    if (node.value !== undefined && node.value !== '' && EDIT_ROLES.has(node.role)) line += ` value "${node.value}"`;
    if (node.checked === 'true' || node.checked === true) line += ' (checked)';
    if (node.selected) line += ' (selected)';
    if (node.disabled) line += ' (disabled)';
    return line;
  });
}

// Picks the node a step names. Exact name first, then a name containing the
// words; controls before plain text. More than one match is an error unless
// the step says which one.
function pick(tree, wanted, { roles, nth, allowText = false }) {
  const want = norm(wanted);
  const named = tree.filter((node) => node.backendId && node.name);
  const tiers = [
    named.filter((node) => roles.has(node.role) && norm(node.name) === want),
    named.filter((node) => roles.has(node.role) && norm(node.name).includes(want)),
    named.filter((node) => CONTROL_ROLES.has(node.role) && norm(node.name) === want),
    named.filter((node) => CONTROL_ROLES.has(node.role) && norm(node.name).includes(want)),
  ];
  if (allowText) {
    const text = named.filter((node) => node.role === 'StaticText');
    tiers.push(text.filter((node) => norm(node.name) === want), text.filter((node) => norm(node.name).includes(want)));
  }
  const hits = tiers.find((tier) => tier.length > 0);
  if (!hits) {
    const names = listControls(tree, 25);
    throw new StepError(
      `nothing on the page is named "${wanted}". Controls on the page: ${names.length ? names.join('; ') : 'none'}`,
    );
  }
  if (nth !== undefined) {
    if (nth < 1 || nth > hits.length) {
      throw new StepError(`"${wanted}" matches ${hits.length} on the page, so there is no number ${nth}`);
    }
    return hits[nth - 1];
  }
  if (hits.length > 1) {
    const shown = hits.slice(0, 6).map((node, i) => `number ${i + 1}: ${describe(node)}`).join('; ');
    throw new StepError(`"${wanted}" matches ${hits.length} things on the page (${shown}). Add "number N" to pick one`);
  }
  return hits[0];
}

async function centreOf(client, node) {
  await client.send('DOM.scrollIntoViewIfNeeded', { backendNodeId: node.backendId }).catch(() => {});
  const { quads } = await client
    .send('DOM.getContentQuads', { backendNodeId: node.backendId })
    .catch(() => ({ quads: [] }));
  if (!quads?.length) throw new StepError(`${describe(node)} is on the page but is not visible`);
  const [x1, y1, x2, y2, x3, y3, x4, y4] = quads[0];
  return { x: (x1 + x2 + x3 + x4) / 4, y: (y1 + y2 + y3 + y4) / 4 };
}

async function callOn(client, node, fn, ...args) {
  const { object } = await client.send('DOM.resolveNode', { backendNodeId: node.backendId });
  const { result } = await client.send('Runtime.callFunctionOn', {
    objectId: object.objectId,
    functionDeclaration: fn.toString(),
    arguments: args.map((value) => ({ value })),
    returnByValue: true,
  });
  return result.value;
}

// The caption bar and click marker drawn over the page for the recording.
// It lives in a shadow root on <html>, hidden from the accessibility tree, so
// it can never be matched by a step or read by a check.
async function overlay(page, { caption, tone, ping } = {}) {
  await page
    .evaluate(
      ({ caption, tone, ping }) => {
        let host = document.getElementById('rerun-overlay');
        if (!host) {
          host = document.createElement('div');
          host.id = 'rerun-overlay';
          host.setAttribute('aria-hidden', 'true');
          host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none';
          const root = host.attachShadow({ mode: 'open' });
          const bar = document.createElement('div');
          bar.className = 'bar';
          bar.style.cssText =
            'position:absolute;left:0;right:0;bottom:0;padding:12px 20px;font:600 17px/1.3 system-ui,sans-serif;' +
            'color:#fff;background:#172b4d;border-top:3px solid #4c9aff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
          root.appendChild(bar);
          document.documentElement.appendChild(host);
        }
        const root = host.shadowRoot;
        const bar = root.querySelector('.bar');
        if (caption !== undefined) {
          bar.textContent = caption;
          bar.style.display = caption ? 'block' : 'none';
          bar.style.background = tone === 'bad' ? '#ae2e24' : tone === 'good' ? '#1f845a' : '#172b4d';
          bar.style.borderTopColor = tone ? '#fff' : '#4c9aff';
        }
        root.querySelector('.ping')?.remove();
        if (ping) {
          const dot = document.createElement('div');
          dot.className = 'ping';
          dot.style.cssText =
            `position:absolute;left:${ping.x - 16}px;top:${ping.y - 16}px;width:32px;height:32px;border-radius:50%;` +
            'background:rgba(255,86,48,.45);border:2px solid #ff5630';
          root.appendChild(dot);
        }
      },
      { caption, tone, ping },
    )
    .catch(() => {});
}

// Waits for the page to come to rest after an action, but never longer than
// `maxMs`: a page that keeps loading must not eat the whole run.
async function settle(page, maxMs = 6000) {
  const end = Date.now() + Math.max(300, maxMs);
  await sleep(120);
  while (Date.now() < end) {
    const state = await page.evaluate(() => document.readyState).catch(() => 'loading');
    if (state === 'complete') break;
    await sleep(100);
  }
  const idle = Math.min(2500, end - Date.now());
  if (idle > 250) await page.waitForNetworkIdle({ idleTime: 200, timeout: idle }).catch(() => {});
}

// The words a person could read on the page right now, block by block. Text
// that is in the page but hidden (a closed menu, the options of a select, a
// see-through element) is left out: a check must not pass on words nobody
// can see. Runs inside the page.
function visibleText() {
  const shown = (el) =>
    typeof el.checkVisibility === 'function' ? el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : true;
  const blockOf = (el) => {
    for (let at = el; at; at = at.parentElement) {
      if (!getComputedStyle(at).display.startsWith('inline')) return at;
    }
    return null;
  };
  const parts = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(document.body ?? document.documentElement, NodeFilter.SHOW_TEXT);
  let lastBlock = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.nodeValue.trim()) continue;
    const el = node.parentElement;
    if (!el || el.closest('script, style, noscript, template, option, optgroup, title')) continue;
    if (!shown(el)) continue;
    range.selectNodeContents(node);
    if (range.getClientRects().length === 0) continue;
    const block = blockOf(el);
    if (block !== lastBlock && parts.length) parts.push('\n');
    parts.push(node.nodeValue);
    lastBlock = block;
  }
  for (const el of document.querySelectorAll('input, textarea, select')) {
    if (el.type === 'password' || el.type === 'hidden' || !shown(el)) continue;
    const value = el.tagName === 'SELECT' ? (el.selectedOptions[0]?.text ?? '') : el.value;
    if (value) parts.push('\n', value);
  }
  return parts.join('');
}

// Everything a person could read on the page, for the checks.
async function readableText(page, dialogs) {
  const text = await page.evaluate(visibleText).catch(() => '');
  const title = await page.title().catch(() => '');
  return norm(`${title}\n${text}\n${dialogs.join('\n')}`);
}

async function describeScreen(page, client) {
  const tree = await readTree(client).catch(() => []);
  const text = await page.evaluate(visibleText).catch(() => '');
  return {
    title: await page.title().catch(() => ''),
    address: page.url(),
    headings: tree.filter((node) => node.role === 'heading' && node.name).slice(0, 12).map((node) => node.name),
    controls: listControls(tree),
    text: text.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim().slice(0, 3000),
  };
}

// Runs the steps. With record on, also returns an MP4 and a picture of the
// last screen. The verdict is worked out here from what the browser did.
export async function runSteps(steps, { record = false, allowLocal = false, budgetMs = 60000, ffmpegPath } = {}) {
  const started = Date.now();
  // Milliseconds still available for steps. Whoever called us has its own
  // limit, so a run must stop and report rather than be cut off mid-way.
  const left = () => budgetMs - (Date.now() - started);
  const results = [];
  const dialogs = [];
  const pageErrors = [];
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    const client = await page.createCDPSession();
    page.on('dialog', async (dialog) => {
      dialogs.push(dialog.message());
      await dialog.accept().catch(() => {});
    });
    const noteError = (message) => {
      const line = String(message).split('\n')[0].slice(0, 200);
      if (line && pageErrors.length < 5 && !pageErrors.includes(line)) pageErrors.push(line);
    };
    page.on('pageerror', (error) => noteError(error?.message ?? error));
    page.on('console', (message) => message.type() === 'error' && noteError(message.text()));
    if (!allowLocal) {
      await page.setRequestInterception(true);
      page.on('request', async (request) => {
        let ok = true;
        try {
          const url = new URL(request.url());
          if (url.protocol === 'http:' || url.protocol === 'https:') ok = await isPublicHost(url.hostname);
        } catch {
          ok = false;
        }
        (ok ? request.continue() : request.abort('blockedbyclient')).catch(() => {});
      });
    }

    const recorder = record ? new Recorder(client) : null;
    if (recorder) await recorder.start();

    let baseline = null;
    let actedSinceOpen = false;
    const perform = async (step) => {
      if (!['open', 'check', 'wait'].includes(step.kind)) actedSinceOpen = true;
      if (step.kind === 'open') {
        const problem = await addressProblem(step.url, { allowLocal });
        if (problem) throw new StepError(`cannot open ${step.url}: ${problem}`);
        let response;
        try {
          response = await page.goto(step.url, { waitUntil: 'load', timeout: Math.max(3000, Math.min(15000, left())) });
        } catch (error) {
          throw new StepError(`could not open ${step.url}: ${String(error?.message ?? error).split('\n')[0]}`);
        }
        if (response && response.status() >= 400) throw new StepError(`${step.url} answered ${response.status()}`);
        await settle(page, Math.min(6000, left()));
        // What the page showed before anything was done to it. A check that
        // was already true here proves little.
        if (baseline === null) baseline = await readableText(page, dialogs);
        actedSinceOpen = false;
        return `opened "${await page.title()}"`;
      }
      if (step.kind === 'wait') {
        await sleep(Math.max(0, Math.min(step.seconds * 1000, left())));
        return `waited ${step.seconds} s`;
      }
      if (step.kind === 'press') {
        try {
          await page.keyboard.press(step.key);
        } catch {
          throw new StepError(`"${step.key}" is not a key I can press`);
        }
        await settle(page, Math.min(6000, left()));
        return `pressed ${step.key}`;
      }
      if (step.kind === 'check' && step.state === 'selected') {
        // Is the named tab, filter or menu item the one shown as chosen?
        const deadline = Date.now() + 1500;
        let chosen;
        for (;;) {
          const node = pick(await readTree(client), step.name, { roles: CONTROL_ROLES, nth: step.nth });
          chosen = node.selected === true || node.checked === 'true' || node.checked === true;
          if (chosen !== step.absent || Date.now() >= deadline) break;
          await sleep(200);
        }
        return {
          bugSeen: step.absent ? !chosen : chosen,
          already: false,
          note: chosen ? `"${step.name}" is selected` : `"${step.name}" is not selected`,
        };
      }
      if (step.kind === 'check') {
        const want = norm(step.value);
        const deadline = Date.now() + (step.absent ? 1200 : 2500);
        let shown = (await readableText(page, dialogs)).includes(want);
        while (Date.now() < deadline && shown === step.absent) {
          await sleep(200);
          shown = (await readableText(page, dialogs)).includes(want);
        }
        const bugSeen = step.absent ? !shown : shown;
        const already = !step.absent && shown && actedSinceOpen && (baseline ?? '').includes(want);
        return {
          bugSeen,
          already,
          note: shown ? `the page shows "${step.value}"` : `the page does not show "${step.value}"`,
        };
      }

      const tree = await readTree(client);
      if (step.kind === 'click') {
        const node = pick(tree, step.name, { roles: CONTROL_ROLES, nth: step.nth, allowText: true });
        if (node.disabled) throw new StepError(`${describe(node)} is disabled`);
        const point = await centreOf(client, node);
        if (recorder) {
          await overlay(page, { ping: point });
          await recorder.hold(0.35);
          await overlay(page, {});
        }
        await page.mouse.click(point.x, point.y);
        await settle(page, Math.min(6000, left()));
        return `clicked ${describe(node)}`;
      }
      if (step.kind === 'type') {
        const node = pick(tree, step.name, { roles: EDIT_ROLES, nth: step.nth });
        if (node.disabled) throw new StepError(`${describe(node)} is disabled`);
        await centreOf(client, node);
        await callOn(client, node, function () {
          this.focus();
          if (typeof this.select === 'function') this.select();
        });
        if (step.value === '') await page.keyboard.press('Backspace');
        else await page.keyboard.type(step.value, { delay: 15 });
        await settle(page, Math.min(6000, left()));
        return `typed "${step.value}" into ${describe(node)}`;
      }
      if (step.kind === 'select') {
        const node = pick(tree, step.name, { roles: CHOICE_ROLES, nth: step.nth });
        if (node.disabled) throw new StepError(`${describe(node)} is disabled`);
        await centreOf(client, node);
        const outcome = await callOn(
          client,
          node,
          function (wanted) {
            if (this.tagName !== 'SELECT') return 'not-a-select';
            const tidy = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();
            const options = [...this.options];
            const option =
              options.find((o) => tidy(o.text) === tidy(wanted)) ?? options.find((o) => tidy(o.text).includes(tidy(wanted)));
            if (!option) return `missing:${options.map((o) => o.text.trim()).join(' | ')}`;
            this.value = option.value;
            this.dispatchEvent(new Event('input', { bubbles: true }));
            this.dispatchEvent(new Event('change', { bubbles: true }));
            return 'ok';
          },
          step.value,
        );
        if (outcome === 'not-a-select') {
          const point = await centreOf(client, node);
          await page.mouse.click(point.x, point.y);
          await settle(page, Math.min(6000, left()));
          const option = pick(await readTree(client), step.value, { roles: new Set(['option', 'menuitem']) });
          const at = await centreOf(client, option);
          await page.mouse.click(at.x, at.y);
        } else if (String(outcome).startsWith('missing:')) {
          throw new StepError(`${describe(node)} has no option "${step.value}". Its options: ${outcome.slice(8)}`);
        }
        await settle(page, Math.min(6000, left()));
        return `chose "${step.value}" in ${describe(node)}`;
      }
      throw new StepError('this kind of step is not supported');
    };

    let failed = null;
    for (const [index, step] of steps.entries()) {
      const n = index + 1;
      if (left() <= 0) {
        failed = { n, reason: `the run reached its time limit of ${Math.round(budgetMs / 1000)} seconds before this step` };
        results.push({ n, text: step.text, ok: false, note: failed.reason });
        break;
      }
      if (recorder && step.kind !== 'open') {
        await overlay(page, { caption: `${n}. ${step.text}` });
        await recorder.hold(step.kind === 'click' ? 0.35 : 0.6);
      }
      try {
        const done = await perform(step);
        if (step.kind === 'check') {
          results.push({ n, text: step.text, ok: true, check: true, bugSeen: done.bugSeen, already: done.already, note: done.note });
          if (recorder) {
            await overlay(page, { caption: `${n}. Check: ${done.note}`, tone: done.bugSeen ? 'bad' : 'good' });
            await recorder.hold(1.1);
          }
        } else {
          results.push({ n, text: step.text, ok: true, note: done });
          if (recorder) {
            await overlay(page, { caption: `${n}. ${step.text}` });
            await recorder.hold(0.6);
          }
        }
      } catch (error) {
        if (!(error instanceof StepError)) throw error;
        failed = { n, reason: error.message };
        results.push({ n, text: step.text, ok: false, note: error.message });
        break;
      }
    }

    const checks = results.filter((r) => r.check);
    let verdict;
    let summary;
    let caution = null;
    if (failed) {
      verdict = 'could-not-run';
      summary = `Could not run step ${failed.n} (${steps[failed.n - 1].text}): ${failed.reason}.`;
    } else if (checks.length === 0) {
      verdict = 'recorded';
      summary = `Ran all ${steps.length} steps. There was no check, so a person needs to watch the recording.`;
    } else if (checks.every((c) => c.bugSeen)) {
      verdict = 'reproduced';
      summary = `Reproduced. After step ${checks.at(-1).n - 1}, ${checks.at(-1).note}.`;
      // Every check was already true when the page first opened: say so.
      if (checks.every((c) => c.already)) {
        caution =
          'Caution: those words were already on the page before any step was run, so this result does not ' +
          'show that the steps caused them. Watch the recording.';
        summary += ` ${caution}`;
      }
    } else {
      const miss = checks.find((c) => !c.bugSeen);
      verdict = 'not-reproduced';
      summary = `Not reproduced. All steps ran, but ${miss.note}.`;
    }

    const screen = await describeScreen(page, client);
    const out = {
      ok: true,
      verdict,
      summary,
      caution,
      steps: results.map(({ check, already, ...rest }) => rest),
      stepsNotRun: steps.length - results.length,
      screen,
      pageErrors,
      alerts: dialogs.slice(0, 5),
    };
    if (recorder) {
      const tone = verdict === 'reproduced' ? 'bad' : verdict === 'not-reproduced' ? 'good' : '';
      await overlay(page, { caption: summary, tone });
      const captured = await recorder.finish(page, ffmpegPath);
      out.video = captured.video;
      out.screenshot = captured.screenshot;
    }
    out.seconds = Math.round((Date.now() - started) / 100) / 10;
    return out;
  } finally {
    await browser.close().catch(() => {});
  }
}
