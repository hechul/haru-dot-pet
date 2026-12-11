import test from 'node:test';
import assert from 'node:assert/strict';
import { createRewardAdController } from '../src/reward-ad.js';

// No ad service, external request, local wall clock or real wait is involved.
function time() {
  let now = 100, seq = 0;
  const jobs = new Map();
  return {
    now: () => now,
    after: (fn, delay) => { const id = ++seq; jobs.set(id, {at: now + delay, fn}); return id; },
    clear: (id) => jobs.delete(id),
    tick(ms) {
      const end = now + ms;
      for (;;) {
        const next = [...jobs].sort(([, a], [, b]) => a.at - b.at)[0];
        if (!next || next[1].at > end) break;
        const [id, {at, fn}] = next;
        now = at; jobs.delete(id); fn();
      }
      now = end;
    },
    jobs,
  };
}
function fixture(overrides = {}) {
  const clock = time(), loads = [], shows = [], statuses = [], removals = [];
  let rewards = 0, failures = 0;
  function method(all, name) {
    const fn = (params) => {
      assert.equal(params.options.adGroupId, 'ait-ad-test-rewarded-id');
      all.push(params);
      return () => removals.push(name);
    };
    fn.isSupported = () => true;
    return fn;
  }
  const sdk = { loadFullScreenAd: method(loads, 'load'), showFullScreenAd: method(shows, 'show'), ...overrides };
  const control = createRewardAdController({ sdk, clock, adGroupId: 'ait-ad-test-rewarded-id',
    onState: value => statuses.push(value), onReward: () => { rewards++; }, onShowFailure: () => { failures++; } });
  return { clock, loads, shows, statuses, removals, control, sdk,
    get rewards() { return rewards; }, get failures() { return failures; }, get state() { return statuses.at(-1); } };
}
const event = (request, type, data = undefined) => request.onEvent({type, data});
function opened(f) {
  f.control.mount();
  event(f.loads[0], 'loaded');
  assert.equal(f.control.show(), true);
  return f.shows[0];
}
test('preload is not show, repeated mount/tap loads and opens only once; reward amount cannot override the ledger', async () => {
  const f = fixture();
  f.control.mount(); f.control.mount();
  assert.equal(f.state, 'loading');
  assert.equal(f.loads.length, 1); assert.equal(f.shows.length, 0);
  assert.equal(f.control.show(), false);
  event(f.loads[0], 'loaded'); event(f.loads[0], 'loaded');
  assert.equal(f.state, 'ready');
  assert.equal(f.control.show(), true); assert.equal(f.control.show(), false);
  const s = f.shows[0];
  for (const name of ['requested', 'impression', 'show', 'clicked']) event(s, name);
  assert.equal(f.rewards, 0);
  event(s, 'userEarnedReward', {unitAmount: 99999}); event(s, 'userEarnedReward', {unitAmount: -15});
  assert.equal(f.rewards, 1); assert.equal(f.loads.length, 1); assert.equal(f.state, 'showing');
  event(s, 'dismissed');
  await Promise.resolve();
  assert.equal(f.loads.length, 2); assert.equal(f.shows.length, 1);
  assert.deepEqual(f.removals, ['load', 'show']);
  f.control.unmount();
});
test('dismissed/failedToShow/load event never earns coins; late and duplicate callbacks are ignored', async () => {
  const f = fixture(), first = opened(f);
  event(first, 'dismissed'); event(first, 'userEarnedReward'); event(first, 'dismissed');
  await Promise.resolve();
  assert.equal(f.loads.length, 2);
  event(f.loads[1], 'userEarnedReward'); event(f.loads[1], 'loaded');
  f.control.show();
  event(f.shows[1], 'failedToShow'); event(f.shows[1], 'userEarnedReward');
  event(first, 'userEarnedReward');
  await Promise.resolve();
  assert.equal(f.rewards, 0); assert.equal(f.loads.length, 3); assert.equal(f.shows.length, 2);
  f.control.unmount();
});
test('1003 clears waiting and allows one spaced automatic retry, not repeated requests', () => {
  const f = fixture();
  f.control.mount();
  f.loads[0].onError(Object.assign(new Error('no fill'), {code: '1003'}));
  assert.equal(f.state, 'retry');
  f.control.show(); f.clock.tick(14_999);
  assert.equal(f.loads.length, 1); assert.equal(f.shows.length, 0);
  f.clock.tick(1); assert.equal(f.loads.length, 2); assert.equal(f.state, 'loading');
  f.loads[1].onError({code: 1003});
  f.clock.tick(120_000); assert.equal(f.loads.length, 2); assert.equal(f.state, 'retry');
  assert.equal(f.control.show(), false);
  assert.equal(f.loads.length, 3); assert.equal(f.shows.length, 0);
  event(f.loads[2], 'loaded'); assert.equal(f.state, 'ready');
  f.control.unmount();
});
test('1005 from load or show hides the placement and cannot trigger a later preload or reward', async () => {
  for (const source of ['load', 'show', 'failedToShow']) {
    const f = fixture();
    if (source === 'load') {
      f.control.mount(); f.loads[0].onError({code: 1005}); event(f.loads[0], 'loaded');
    } else {
      const req = opened(f);
      if (source === 'show') req.onError({code: '1005'});
      else event(req, 'failedToShow', {error: {code: '1005'}});
      event(req, 'userEarnedReward'); event(req, 'dismissed');
    }
    await Promise.resolve();
    assert.equal(f.state, 'restricted'); assert.equal(f.rewards, 0);
    assert.equal(f.control.show(), false); f.clock.tick(600_000);
    assert.equal(f.loads.length, 1); assert.equal(f.clock.jobs.size, 0);
    f.control.unmount(); f.control.mount();
    assert.equal(f.state, 'restricted'); assert.equal(f.loads.length, 1);
    f.control.unmount();
  }
});
test('an in-flight last reward can mark the controller capped until the next local day without another preload', async () => {
  const f = fixture(), s = opened(f);
  event(s, 'userEarnedReward'); f.control.setCapped(true);
  assert.equal(f.state, 'capped');
  event(s, 'userEarnedReward'); event(s, 'dismissed'); await Promise.resolve();
  assert.equal(f.rewards, 1); assert.equal(f.control.show(), false);
  assert.equal(f.loads.length, 1); assert.equal(f.clock.jobs.size, 0);
  f.control.setCapped(false); assert.equal(f.state, 'loading'); assert.equal(f.loads.length, 2);
  f.control.unmount();
});
test('mounting with a persisted cap does not request even a test ad', () => {
  const f = fixture();
  f.control.setCapped(true); f.control.mount();
  assert.equal(f.state, 'capped'); assert.equal(f.loads.length, 0);
  f.control.setCapped(false); assert.equal(f.loads.length, 1); f.control.setCapped(true);
  event(f.loads[0], 'loaded'); assert.equal(f.state, 'capped');
  assert.equal(f.clock.jobs.size, 0); f.control.unmount();
});
test('missing bridge, unsupported check and throwing native function are non-fatal', () => {
  for (const fn of [undefined, Object.assign(() => {}, {isSupported: () => false}),
    Object.assign(() => {}, {isSupported: () => { throw Error('no WebView constants'); }})]) {
    const f = fixture({showFullScreenAd: fn});
    assert.doesNotThrow(() => f.control.mount());
    assert.equal(f.state, 'unsupported'); assert.equal(f.control.show(), false);
    assert.equal(f.loads.length, 0); f.control.unmount();
  }
  const f = fixture({loadFullScreenAd: () => { throw Error('native bridge gone'); }});
  assert.doesNotThrow(() => f.control.mount()); assert.equal(f.state, 'retry');
  assert.equal(f.rewards, 0); f.control.unmount();
});
test('if callbacks arrive synchronously, all listeners are released exactly once and load still follows show', async () => {
  const sequence = [];
  const f = fixture({
    loadFullScreenAd: (p) => { sequence.push('load'); event(p, 'loaded'); return () => sequence.push('off(load)'); },
    showFullScreenAd: (p) => {
      sequence.push('show'); event(p, 'userEarnedReward'); event(p, 'dismissed');
      return () => sequence.push('off(show)');
    },
  });
  f.control.mount(); assert.equal(f.state, 'ready'); f.control.show(); await Promise.resolve();
  assert.deepEqual(sequence, ['load', 'off(load)', 'show', 'off(show)', 'load', 'off(load)']);
  assert.equal(f.rewards, 1); assert.equal(f.clock.jobs.size, 0); f.control.unmount();
});
test('unmount invalidates native callbacks and pending reloads; silent SDK has a finite wait', async () => {
  const f = fixture(), first = opened(f);
  event(first, 'dismissed'); f.control.unmount(); event(first, 'userEarnedReward');
  await Promise.resolve();
  assert.equal(f.loads.length, 1); assert.equal(f.rewards, 0);
  f.control.mount(); const req = f.loads[1];
  f.clock.tick(20_000); assert.equal(f.state, 'retry'); event(req, 'loaded');
  assert.equal(f.state, 'retry'); assert.equal(f.clock.jobs.size, 0);
  f.clock.tick(15_000); f.control.show(); event(f.loads[2], 'loaded'); f.control.show();
  f.control.unmount(); event(f.shows[1], 'userEarnedReward');
  assert.equal(f.rewards, 0); assert.equal(f.clock.jobs.size, 0);
  assert.deepEqual(f.removals, ['load', 'show', 'load', 'load', 'show']);
});

test('passive errors are silent; failed user attempt notifies once, then recovers without auto-showing', async () => {
  const f = fixture();
  f.control.mount();
  f.loads[0].onError({code: 1003});
  assert.equal(f.failures, 0);
  f.clock.tick(15_000); event(f.loads[1], 'loaded');
  assert.equal(f.state, 'ready');
  f.control.show();
  const first = f.shows[0];
  event(first, 'failedToShow'); first.onError({code: 1005});
  assert.equal(f.failures, 1);
  assert.equal(f.rewards, 0);
  await Promise.resolve();
  event(f.loads[2], 'loaded');
  assert.equal(f.state, 'ready');
  assert.equal(f.shows.length, 1, 'recovering only preloads, never opens the ad');
  f.control.show();
  event(f.shows[1], 'userEarnedReward');
  f.shows[1].onError({code: 1003});
  assert.equal(f.failures, 1, 'an already-rewarded watch is not a failed attempt');
  assert.equal(f.rewards, 1);
  f.control.unmount();
});
test('passive restricted placement and ordinary dismissal never emit failed-attempt feedback', async () => {
  const restricted = fixture();
  restricted.control.mount(); restricted.loads[0].onError({code: 1005});
  assert.equal(restricted.state, 'restricted'); assert.equal(restricted.failures, 0);
  restricted.control.unmount();
  const f = fixture();
  event(opened(f), 'dismissed'); await Promise.resolve();
  assert.equal(f.failures, 0); f.control.unmount();
});
