import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const solo = readFileSync('src/styles/solo.css', 'utf8');
const site = readFileSync('src/screens/site/site-page.css', 'utf8');

function rule(sheet: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = sheet.match(new RegExp('(?:^|\\n)' + escaped + '\\s*\\{([^}]*)\\}', 'm'));
  assert.ok(match, 'Missing typography rule: ' + selector);
  return match[1];
}

test('solo headings balance while takeaway sentences keep natural line flow', () => {
  for (const selector of ['.solo-topics__title', '.solo-closing__score', '.solo-closing__takeaways h2']) {
    assert.match(rule(solo, selector), /text-wrap:\s*balance;/);
  }
  for (const selector of ['.solo-topics__how', '.solo-closing__takeaway-copy']) {
    assert.match(rule(solo, selector), /text-wrap:\s*pretty;/);
  }
  assert.match(rule(solo, '.solo-closing__takeaway-copy'), /min-width:\s*0;/,
    'highlighted text must remain a single shrinkable flowing grid child');
});

test('site headings balance and legal copy and citation lists wrap naturally', () => {
  for (const selector of ['.site-page-title', '.site-page-body h2']) {
    assert.match(rule(site, selector), /text-wrap:\s*balance;/);
  }
  for (const selector of ['.site-page-lede', '.site-page-body p', '.site-page-body li']) {
    assert.match(rule(site, selector), /text-wrap:\s*pretty;/);
  }
});
