import { fresh, restore } from './state.js';

const stateKey = 'harupet.state.v1';
const notifyKey = 'harupet.notify.v1';

export function createStore(storage, readTimeout = 4000) {
  const writable = new Set();
  let pending = Promise.resolve();

  async function read(key) {
    let timer;
    try {
      const value = await Promise.race([
        storage.getItem(key),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('Storage read timed out')), readTimeout);
        }),
      ]);
      writable.add(key);
      return value;
    } catch {
      // Preserve an unread record while allowing play in memory.
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async load() {
      const [raw, notify] = await Promise.all([read(stateKey), read(notifyKey)]);
      let state;
      try { state = restore(raw); } catch { writable.delete(stateKey); state = fresh(); }
      state.notify = notify !== '0';
      return state;
    },
    save(state) {
      const snapshot = [[stateKey, JSON.stringify(state)], [notifyKey, state.notify ? '1' : '0']];
      pending = pending.then(async () => {
        let saved = writable.has(stateKey);
        for (const [key, value] of snapshot) {
          if (!writable.has(key)) continue;
          try { await storage.setItem(key, value); } catch { if (key === stateKey) saved = false; }
        }
        return saved;
      });
      return pending;
    },
  };
}
