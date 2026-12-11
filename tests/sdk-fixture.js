// Only resolved by the browser test server.
export const Storage = {
  getItem: key => window.testRead(key),
  setItem: (key, value) => window.testWrite(key, value),
};
export const getTossShareLink = path => window.testLink(path);
export const Share = {
  async sendMessage({ message }) { await window.testShare(message); },
};

function load({ options, onEvent, onError }) {
  const mock = window.rewardFixture;
  mock.calls.push(['load', options.adGroupId]);
  let active = true;
  queueMicrotask(() => {
    if (!active) return;
    if (mock.mode === 'restricted') onError({ code: 1005 });
    else if (mock.mode === 'no-fill') onError({ code: 1003 });
    else onEvent({ type: 'loaded' });
  });
  return () => { active = false; };
}

function show({ options, onEvent }) {
  const mock = window.rewardFixture;
  mock.calls.push(['show', options.adGroupId]);
  let active = true;
  queueMicrotask(() => {
    if (!active) return;
    if (mock.mode === 'show-failure') onEvent({ type: 'failedToShow' });
    else {
      onEvent({ type: 'show' });
      if (mock.mode !== 'dismiss-only') {
        onEvent({ type: 'userEarnedReward', data: { unitAmount: 999, unitType: 'SDK fixture' } });
        onEvent({ type: 'userEarnedReward', data: { unitAmount: 999, unitType: 'duplicate' } });
      }
      onEvent({ type: 'dismissed' });
    }
  });
  return () => { active = false; };
}

export const loadFullScreenAd = Object.assign(load, { isSupported: () => true });
export const showFullScreenAd = Object.assign(show, { isSupported: () => true });
