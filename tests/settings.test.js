import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_AUDIO, cleanAudio, cleanPrefs, isNeutral, isRestrictedUrl, parseImport, siteName }
  from '../extension/lib/settings.js';

test('values outside the range are limited', () => {
  assert.equal(cleanAudio({ volume: 9999 }).volume, 600);
  assert.equal(cleanAudio({ volume: -5 }).volume, 0);
  assert.equal(cleanAudio({ volume: 500 }, 300).volume, 300);
  assert.equal(cleanAudio({ bass: 99 }).bass, 15);
});

test('invalid data is replaced with defaults', () => {
  const bad = [null, undefined, 'abc', 42, [], { volume: NaN }, { volume: '' }, { volume: null }, { volume: Infinity }];
  for (const value of bad) assert.deepEqual(cleanAudio(value), DEFAULT_AUDIO);
  assert.equal(cleanAudio({ mono: 'yes' }).mono, false);
  assert.equal(cleanPrefs({ step: 'x' }).step, 10);
});

test('neutral settings', () => {
  assert.ok(isNeutral(cleanAudio({})));
  assert.ok(!isNeutral(cleanAudio({ bass: 1 })));
});

test('site names and restricted pages', () => {
  assert.equal(siteName('https://WWW.Example.com/a?b=1'), 'www.example.com');
  assert.equal(siteName('file:///tmp/a.mp3'), null);
  assert.equal(siteName('nonsense'), null);
  assert.ok(isRestrictedUrl('chrome://extensions'));
  assert.ok(isRestrictedUrl('https://chromewebstore.google.com/detail/x'));
  assert.ok(!isRestrictedUrl('https://example.com'));
});

test('import rejects invalid files and entries', () => {
  assert.throws(() => parseImport('not json'), /JSON/);
  assert.throws(() => parseImport('[1]'), /sites/);
  const { sites, skipped } = parseImport(JSON.stringify({ sites: {
    'a.com': { volume: 900, muted: true }, 'bad host/': { volume: 100 }, 'b.com': { volume: 'x' }, 'c.com': null
  } }));
  assert.deepEqual(sites, { 'a.com': { volume: 600, bass: 0, voice: 0, mono: false, muted: false } });
  assert.equal(skipped, 3);
});
