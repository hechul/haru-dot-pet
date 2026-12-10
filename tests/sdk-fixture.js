// Only resolved by the browser test server.
export const Storage = {
  getItem: key => window.testRead(key),
  setItem: (key, value) => window.testWrite(key, value),
};
export const getTossShareLink = path => window.testLink(path);
export const Share = {
  async sendMessage({ message }) { await window.testShare(message); },
};
