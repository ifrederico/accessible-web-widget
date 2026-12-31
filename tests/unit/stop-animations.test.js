import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coreFeatureMethods } from '../../src/features/core.js';

class FakeCSSAnimation {}
class FakeCSSTransition {}

/**
 * A stand-in for Animation that tracks its play state.
 * @param {string} playState
 * @param {{ inWidget?: boolean, shadowHostId?: string }} [target]
 */
const fakeAnimation = (playState, { inWidget = false, shadowHostId = '' } = {}) => ({
  playState,
  effect: {
    target: {
      closest: () => (inWidget ? {} : null),
      getRootNode: () => (shadowHostId ? { host: { id: shadowHostId } } : {})
    }
  },
  pause() { this.playState = 'paused'; },
  play() { this.playState = 'running'; }
});

/**
 * Installs document.getAnimations() and the CSSAnimation/CSSTransition
 * classes for one test.
 * @param {import('node:test').TestContext} t
 * @param {object[]} animations What getAnimations() returns.
 */
const installAnimations = (t, animations) => {
  const saved = Object.fromEntries(['document', 'CSSAnimation', 'CSSTransition']
    .map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, {
    document: { getAnimations: () => animations },
    CSSAnimation: FakeCSSAnimation,
    CSSTransition: FakeCSSTransition
  });
  t.after(() => {
    Object.entries(saved).forEach(([key, descriptor]) => {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    });
  });
};

const widget = () => ({ ...coreFeatureMethods });

test('Stop Animations pauses running script animations and leaves CSS ones to the stylesheet', (t) => {
  const scripted = fakeAnimation('running');
  const cssAnimation = Object.assign(new FakeCSSAnimation(), fakeAnimation('running'));
  const cssTransition = Object.assign(new FakeCSSTransition(), fakeAnimation('running'));
  installAnimations(t, [scripted, cssAnimation, cssTransition]);
  const w = widget();
  w.pauseWebAnimations();
  assert.equal(scripted.playState, 'paused');
  assert.equal(cssAnimation.playState, 'running');
  assert.equal(cssTransition.playState, 'running');
});

test('Stop Animations leaves the widget UI and finished or paused animations alone', (t) => {
  const inMenu = fakeAnimation('running', { inWidget: true });
  const inShadow = fakeAnimation('running', { shadowHostId: 'acc-widget-host' });
  const pausedByPage = fakeAnimation('paused');
  const finished = fakeAnimation('finished');
  installAnimations(t, [inMenu, inShadow, pausedByPage, finished]);
  const w = widget();
  w.pauseWebAnimations();
  assert.equal(inMenu.playState, 'running');
  assert.equal(inShadow.playState, 'running');
  assert.deepEqual(w.pausedWebAnimations, []);
});

test('switching off resumes only the animations Stop Animations paused', (t) => {
  const scripted = fakeAnimation('running');
  const pausedByPage = fakeAnimation('paused');
  installAnimations(t, [scripted, pausedByPage]);
  const w = widget();
  w.pauseWebAnimations();
  w.resumeScriptedAnimations();
  assert.equal(scripted.playState, 'running');
  assert.equal(pausedByPage.playState, 'paused');
  assert.deepEqual(w.pausedWebAnimations, []);
});

test('switching off does not restart an animation the page cancelled meanwhile', (t) => {
  const scripted = fakeAnimation('running');
  installAnimations(t, [scripted]);
  const w = widget();
  w.pauseWebAnimations();
  scripted.playState = 'idle';
  w.resumeScriptedAnimations();
  assert.equal(scripted.playState, 'idle');
});

test('a script animation with an end is finished, not paused, and is not resumed later', (t) => {
  const finite = fakeAnimation('running');
  finite.effect.getComputedTiming = () => ({ endTime: 300 });
  finite.finish = function () { this.playState = 'finished'; };
  const endless = fakeAnimation('running');
  endless.effect.getComputedTiming = () => ({ endTime: Infinity });
  installAnimations(t, [finite, endless]);
  const w = widget();

  w.pauseWebAnimations();
  assert.equal(finite.playState, 'finished');
  assert.equal(endless.playState, 'paused');
  assert.deepEqual(w.pausedWebAnimations, [endless]);

  w.resumeScriptedAnimations();
  assert.equal(finite.playState, 'finished');
  assert.equal(endless.playState, 'running');
});

test('Stop Animations does nothing where document.getAnimations is missing', (t) => {
  installAnimations(t, []);
  globalThis.document = {};
  const w = widget();
  assert.doesNotThrow(() => w.pauseWebAnimations());
});

test('SVG SMIL animations are paused once and resumed only if Stop Animations paused them', () => {
  /** @param {boolean} paused */
  const fakeSvg = (paused) => ({
    paused,
    isConnected: true,
    closest: () => null,
    animationsPaused() { return this.paused; },
    pauseAnimations() { this.paused = true; },
    unpauseAnimations() { this.paused = false; }
  });
  const running = fakeSvg(false);
  const pausedByPage = fakeSvg(true);
  const w = widget();
  w.pauseSvgAnimations(running);
  w.pauseSvgAnimations(running);
  w.pauseSvgAnimations(pausedByPage);
  assert.deepEqual(w.pausedSvgRoots, [running]);
  w.resumeScriptedAnimations();
  assert.equal(running.paused, false);
  assert.equal(pausedByPage.paused, true);
});
