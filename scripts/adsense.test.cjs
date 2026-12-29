// Run with node --test scripts/adsense.test.cjs. No network or ad requests.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const html = read('index.html').replace(/<!--[\s\S]*?-->/g, '');
const publisher = 'pub-9419624407917113';
const client = 'ca-' + publisher;

test('one AdSense script with the expected client in the head', () => {
  const scripts = html.match(/<script\b[^>]*\bsrc=["']https:\/\/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js[^"']*["'][^>]*>/gi) || [];
  assert.equal(scripts.length, 1);
  assert.ok(html.split(/<\/head>/i)[0].includes(scripts[0]));
  const src = scripts[0].match(/\bsrc=["']([^"']+)["']/i)[1];
  assert.deepEqual(new URL(src).searchParams.getAll('client'), [client]);
});

test('site verification identifies the same account', () => {
  const tags = html.match(/<meta\b[^>]*\bname=["']google-adsense-account["'][^>]*>/gi) || [];
  assert.equal(tags.length, 1);
  assert.equal(tags[0].match(/\bcontent=["']([^"']+)["']/i)?.[1], client);
});

test('ads.txt authorizes direct Google sales for this publisher', () => {
  const entries = read('ads.txt').split(/\r?\n/).map(line =>
    line.split('#')[0].trim().split(/\s*,\s*/).join(','));
  assert.ok(entries.includes('google.com,' + publisher + ',DIRECT,f08c47fec0942fa0'));
});
