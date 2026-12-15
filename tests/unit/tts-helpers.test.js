import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ttsMethods } from '../../src/features/tts.js';

const ctx = { ...ttsMethods, nativeTtsConfig: {} };

test('normalizeReadableText collapses whitespace and trims', () => {
  assert.equal(ctx.normalizeReadableText('  Hello \n\t world  '), 'Hello world');
  assert.equal(ctx.normalizeReadableText('a ,b .c'), 'a,b.c');
  assert.equal(ctx.normalizeReadableText(''), '');
  assert.equal(ctx.normalizeReadableText(null), 'null');
});

test('normalizeSpeechLanguage maps known codes to regional tags', () => {
  assert.equal(ctx.normalizeSpeechLanguage('en'), 'en-US');
  assert.equal(ctx.normalizeSpeechLanguage('pt'), 'pt-BR');
  assert.equal(ctx.normalizeSpeechLanguage('AR'), 'ar-SA');
  assert.equal(ctx.normalizeSpeechLanguage('he'), 'he-IL');
  assert.equal(ctx.normalizeSpeechLanguage('ja'), 'ja');
  assert.equal(ctx.normalizeSpeechLanguage(''), 'en-US');
  assert.equal(ctx.normalizeSpeechLanguage(undefined), 'en-US');
});

test('splitLongSpeechSegment keeps short segments whole', () => {
  assert.deepEqual(ctx.splitLongSpeechSegment('short sentence'), ['short sentence']);
  assert.deepEqual(ctx.splitLongSpeechSegment(''), []);
});

test('splitLongSpeechSegment splits long segments under the limit', () => {
  const words = Array.from({ length: 100 }, (_, i) => `word${i}`).join(' ');
  const parts = ctx.splitLongSpeechSegment(words, 240);
  assert.ok(parts.length > 1);
  parts.forEach(part => assert.ok(part.length <= 240));
  assert.equal(parts.join(' ').replace(/\s+/g, ' '), words);
});

test('buildSpeechQueue chunks paragraphs and respects the cap', () => {
  const queue = ctx.buildSpeechQueue('First sentence. Second sentence.\n\nNew paragraph here.');
  assert.ok(queue.length >= 1);
  queue.forEach(chunk => assert.ok(chunk.length <= 240));
  assert.deepEqual(ctx.buildSpeechQueue(''), []);
  const huge = Array.from({ length: 400 }, (_, i) => `Sentence number ${i} is long enough to be its own chunk of text padding padding padding padding padding padding padding padding padding padding padding padding padding padding padding.`).join('\n\n');
  assert.ok(ctx.buildSpeechQueue(huge).length <= 300);
});

test('getNativeTtsRate and getNativeTtsPitch clamp and default', () => {
  const make = (rate, pitch) => ({ ...ttsMethods, nativeTtsConfig: { rate, pitch } });
  assert.equal(make(undefined, undefined).getNativeTtsRate(), 1);
  assert.equal(make(0.1, 0).getNativeTtsRate(), 0.5);
  assert.equal(make(9, 9).getNativeTtsRate(), 2);
  assert.equal(make('1.5', '1.5').getNativeTtsRate(), 1.5);
  assert.equal(make(1, undefined).getNativeTtsPitch(), 1);
  assert.equal(make(1, -3).getNativeTtsPitch(), 0);
  assert.equal(make(1, 9).getNativeTtsPitch(), 2);
});

const speedChoices = [
  { key: 'normal', rate: 1 },
  { key: 'slow', rate: 0.8 },
  { key: 'fast', rate: 1.3 }
];
const speedCtx = (state, rate) => ({
  ...ttsMethods,
  ttsSpeedChoices: speedChoices,
  nativeTtsConfig: { rate },
  retrieveState: () => state
});

test('resolveTtsSpeed maps stored speeds and treats legacy true as normal', () => {
  const ctx = speedCtx();
  assert.equal(ctx.resolveTtsSpeed('slow').key, 'slow');
  assert.equal(ctx.resolveTtsSpeed(true).key, 'normal');
  assert.equal(ctx.resolveTtsSpeed(false), null);
  assert.equal(ctx.resolveTtsSpeed('warp'), null);
  assert.equal(ctx.getTtsSpeedLevel('fast'), 2);
  assert.equal(ctx.getTtsSpeedLevel(true), 0);
  assert.equal(ctx.getTtsSpeedLevel(undefined), -1);
});

test('getTtsSpeechRate scales the site rate by the chosen speed', () => {
  assert.equal(speedCtx('normal').getTtsSpeechRate(), 1);
  assert.equal(speedCtx('slow').getTtsSpeechRate(), 0.8);
  assert.equal(speedCtx('fast').getTtsSpeechRate(), 1.3);
  assert.equal(speedCtx(true).getTtsSpeechRate(), 1);
  // A configured ttsRate is the normal speed.
  assert.equal(speedCtx('normal', 0.9).getTtsSpeechRate(), 0.9);
  assert.equal(speedCtx('slow', 0.9).getTtsSpeechRate(), 0.72);
  // The result stays within the supported range.
  assert.equal(speedCtx('fast', 1.8).getTtsSpeechRate(), 2);
  assert.equal(speedCtx('slow', 0.5).getTtsSpeechRate(), 0.5);
});

/**
 * Remove Intl.Segmenter for one test, as in Firefox before 125.
 * @param {import('node:test').TestContext} t
 * @returns {void}
 */
const withoutSegmenter = (t) => {
  const descriptor = Object.getOwnPropertyDescriptor(Intl, 'Segmenter');
  delete Intl.Segmenter;
  t.after(() => Object.defineProperty(Intl, 'Segmenter', descriptor));
};

test('splitIntoSentences keeps punctuation without Intl.Segmenter', (t) => {
  withoutSegmenter(t);
  assert.equal(typeof Intl.Segmenter, 'undefined');
  assert.deepEqual(
    ctx.splitIntoSentences('First sentence. Second one! Third? Fourth'),
    ['First sentence.', 'Second one!', 'Third?', 'Fourth']
  );
  assert.deepEqual(ctx.splitIntoSentences('Version 1.5 is out. Yes'), ['Version 1.5 is out.', 'Yes']);
  assert.deepEqual(ctx.splitIntoSentences('Wait... what?!  Really'), ['Wait...', 'what?!', 'Really']);
  assert.deepEqual(ctx.splitIntoSentences('No break here'), ['No break here']);
  assert.deepEqual(ctx.splitIntoSentences(''), []);
});

test('splitIntoSentences without Intl.Segmenter matches the old lookbehind split', (t) => {
  withoutSegmenter(t);
  // The old pattern, built from a string so this file parses anywhere.
  const lookbehind = new RegExp('(?<=[.!?])\\s+');
  const samples = [
    'One. Two. Three.',
    '. Leading mark',
    'Trailing space. ',
    'Mixed!? marks.\tTab and\nnewline? End',
    'e.g. an abbreviation. Then more',
    '...',
    'a.b.c d!e f'
  ];
  samples.forEach((sample) => {
    assert.deepEqual(ctx.splitIntoSentences(sample), sample.split(lookbehind).filter(Boolean), sample);
  });
});

test('splitIntoSentences uses Intl.Segmenter with the speech language', (t) => {
  if (typeof Intl.Segmenter !== 'function') {
    t.skip('this Node has no Intl.Segmenter');
    return;
  }
  // CJK full stops are not followed by whitespace; only the segmenter splits there.
  assert.deepEqual(ctx.splitIntoSentences('今日は晴れです。明日は雨です。', 'ja'), ['今日は晴れです。', '明日は雨です。']);
  assert.deepEqual(ctx.splitIntoSentences('First one. Second one!', 'en-US'), ['First one.', 'Second one!']);

  const seen = [];
  const descriptor = Object.getOwnPropertyDescriptor(Intl, 'Segmenter');
  const Spy = class extends descriptor.value {
    /**
     * @param {string} locale
     * @param {{ granularity?: string }} options
     */
    constructor(locale, options) {
      super(locale, options);
      seen.push({ locale, granularity: options?.granularity });
    }
  };
  Object.defineProperty(Intl, 'Segmenter', { ...descriptor, value: Spy });
  t.after(() => Object.defineProperty(Intl, 'Segmenter', descriptor));
  ctx.buildSpeechQueue('Hallo Welt. Wie geht es?', 'de-DE');
  assert.deepEqual(seen, [{ locale: 'de-DE', granularity: 'sentence' }]);
});

test('splitIntoSentences falls back when Intl.Segmenter rejects the language', () => {
  assert.deepEqual(ctx.splitIntoSentences('One. Two', 'not a tag!'), ['One.', 'Two']);
});

test('no source file under src/ uses a regex lookbehind (Safari < 16.4 cannot parse it)', () => {
  const root = fileURLToPath(new URL('../../src/', import.meta.url));
  const files = readdirSync(root, { recursive: true }).filter((name) => /\.(js|mjs)$/.test(String(name)));
  assert.ok(files.length > 0);
  const offenders = files.filter((name) => /\(\?<[=!]/.test(readFileSync(join(root, String(name)), 'utf8')));
  assert.deepEqual(offenders, []);
});
