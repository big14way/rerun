import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hostsWritten, openTargets, unlistedHost } from '../src/guard.js';

const report = 'Cart total is wrong\nShop: https://rerunhq.vercel.app/shop then go to the cart. See also www.example.org/help.';

test('finds the hosts a list of steps would open', () => {
  const { hosts, bad } = openTargets('open https://rerunhq.vercel.app/shop\nclick "Cart (1)"\n3. open `https://Example.org/x`');
  assert.deepEqual(hosts, ['rerunhq.vercel.app', 'example.org']);
  assert.equal(bad, null);
});

test('flags a target that is not a web address', () => {
  assert.equal(openTargets('open <redacted URL>').bad, '<redacted URL>');
  assert.equal(openTargets('open the shop').bad, 'the shop');
  assert.equal(openTargets('open file:///etc/passwd').bad, 'file:///etc/passwd');
  assert.equal(openTargets('open javascript:alert(1)').bad, 'javascript:alert(1)');
});

test('reads host names out of free text', () => {
  assert.deepEqual([...hostsWritten(report)].sort(), ['rerunhq.vercel.app', 'www.example.org']);
  assert.equal(hostsWritten('no address here. Just words.').size, 0);
});

test('a host in the report is allowed, with or without www', () => {
  assert.equal(unlistedHost(['rerunhq.vercel.app'], report), null);
  assert.equal(unlistedHost(['example.org'], report), null);
  assert.equal(unlistedHost(['www.rerunhq.vercel.app'], report), null);
});

test('a host that is only part of a written one is refused', () => {
  assert.equal(unlistedHost(['cel.app'], report), 'cel.app');
  assert.equal(unlistedHost(['vercel.app'], report), 'vercel.app');
  assert.equal(unlistedHost(['evil.rerunhq.vercel.app'], report), 'evil.rerunhq.vercel.app');
  assert.equal(unlistedHost(['rerunhq.vercel.app.evil.com'], report), 'rerunhq.vercel.app.evil.com');
});

test('an invented host is refused', () => {
  assert.equal(unlistedHost(['bug-repro-app.vercel.app'], report), 'bug-repro-app.vercel.app');
  assert.equal(unlistedHost(['rerunhq.vercel.app', 'example.com'], report), 'example.com');
});
