// One controller owns one rewarded placement. Only show(), called by a tap,
// opens a native ad. A reward notification is not a dismissal.
const RETRY_MS = 15_000;
const LOAD_TIMEOUT = 20_000;
const SHOW_TIMEOUT = 5 * 60_000;
const systemClock = {
  now: () => Date.now(),
  after: (callback, ms) => setTimeout(callback, ms),
  clear: (id) => clearTimeout(id),
};

function errorCode(error) {
  const raw = error?.code ?? error?.error?.code ?? error?.data?.code ??
    error?.data?.error?.code ?? error;
  return typeof raw === 'string' || typeof raw === 'number' ? Number(raw) : NaN;
}

function supported(fn) {
  return typeof fn === 'function' && (typeof fn.isSupported !== 'function' || !!fn.isSupported());
}

export function createRewardAdController({ sdk, adGroupId, onState, onReward, onShowFailure, clock = systemClock }) {
  let mounted = false, capped = false, restricted = false;
  let status, op = null, retryTimer = null, retryAfter = 0, autoRetry = true;
  let epoch = 0;

  function publish(value) {
    if (!mounted || status === value) return;
    status = value;
    onState(value);
  }
  function cancelRetry() {
    if (retryTimer !== null) clock.clear(retryTimer);
    retryTimer = null;
  }
  function active(token) { return mounted && op === token; }
  function unsubscribe(fn) {
    try { if (typeof fn === 'function') fn(); } catch { /* Old WebViews may already be gone. */ }
  }
  function release() {
    const previous = op;
    op = null; // A native unsubscribe can synchronously dispatch a final event.
    if (!previous) return;
    clock.clear(previous.timer);
    unsubscribe(previous.off);
  }
  function retry(noFill) {
    retryAfter = clock.now() + RETRY_MS;
    publish('retry');
    if (!mounted || !noFill || !autoRetry || capped || restricted) return;
    autoRetry = false;
    retryTimer = clock.after(() => {
      retryTimer = null;
      if (mounted && status === 'retry') preload();
    }, RETRY_MS);
  }
  function fail(token, error, reloadOnGeneric = false) {
    if (!active(token)) return;
    release();
    // Loading is opportunistic: only an explicitly opened, unrewarded show
    // can produce user-facing feedback. Duplicate/stale callbacks exit above.
    if (token.kind === 'show' && !token.earned && !capped) onShowFailure?.();
    const code = errorCode(error);
    if (code === 1005) restricted = true;
    if (restricted) return publish('restricted');
    if (capped) return publish('capped');
    if (reloadOnGeneric && code !== 1003) return preloadSoon();
    retry(code === 1003);
  }
  function preloadSoon() {
    // Let even a synchronous show() return its unsubscribe before loading again.
    const expected = epoch;
    publish('loading');
    queueMicrotask(() => {
      if (mounted && expected === epoch && !op) preload();
    });
  }
  function start(kind, method, listener, timeout) {
    cancelRetry();
    release();
    const token = { kind, earned: false, off: null, timer: null };
    op = token;
    token.timer = clock.after(() => fail(token), timeout);
    publish(kind === 'load' ? 'loading' : 'showing');
    if (!active(token)) return;
    let off;
    try {
      off = method({
        options: { adGroupId },
        onEvent: (event) => { if (active(token)) listener(token, event); },
        onError: (error) => fail(token, error),
      });
    } catch (error) {
      fail(token, error);
      return;
    }
    if (active(token)) token.off = off;
    else unsubscribe(off);
  }
  function preload() {
    if (!mounted || op) return;
    if (restricted) return publish('restricted');
    if (capped) return publish('capped');
    try {
      if (!supported(sdk?.loadFullScreenAd) || !supported(sdk?.showFullScreenAd)) {
        return publish('unsupported');
      }
    } catch { return publish('unsupported'); } // No injected constants in an ordinary browser.
    start('load', sdk.loadFullScreenAd, (token, event) => {
      if (event?.type !== 'loaded') return;
      release();
      retryAfter = 0;
      publish('ready');
    }, LOAD_TIMEOUT);
  }
  function show() {
    if (!mounted || capped || restricted) return false;
    if (status === 'retry') {
      if (clock.now() >= retryAfter) {
        autoRetry = true;
        preload(); // The retry tap loads only; another explicit tap opens a ready ad.
      }
      return false;
    }
    if (status !== 'ready' || op) return false;
    autoRetry = true;
    start('show', sdk.showFullScreenAd, (token, event) => {
      if (event?.type === 'userEarnedReward') {
        if (token.earned || capped) return;
        token.earned = true;
        onReward(); // The ledger grants its fixed +10, never the SDK's unitAmount.
      } else if (event?.type === 'dismissed') {
        release();
        if (capped) publish('capped'); else preloadSoon();
      } else if (event?.type === 'failedToShow') {
        fail(token, event, true);
      }
    }, SHOW_TIMEOUT);
    return true;
  }
  function setCapped(value) {
    if (capped === !!value) return;
    capped = !!value;
    if (!mounted) return;
    if (capped) {
      cancelRetry();
      // Keep the open ad's terminal callback for orderly cleanup.
      if (op?.kind !== 'show') release();
      publish(restricted ? 'restricted' : 'capped');
    } else if (!op) {
      autoRetry = true;
      preload();
    } else if (op.kind === 'show') publish('showing');
  }
  function mount() {
    if (mounted) return;
    mounted = true;
    if (!restricted && !capped && retryAfter > clock.now()) {
      // Remounts must not bypass a no-fill cooldown.
      status = undefined;
      publish('retry');
      const delay = retryAfter - clock.now();
      retryTimer = clock.after(() => {
        retryTimer = null;
        if (mounted && status === 'retry') preload();
      }, Math.max(1, delay));
    } else preload();
  }
  function unmount() {
    if (!mounted) return;
    mounted = false;
    epoch++;
    cancelRetry();
    release();
    status = undefined;
  }
  return { mount, unmount, show, setCapped };
}
