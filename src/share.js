// A journal entry stays on the device. Callers only pass public pet progress.
export async function sendPetNews(message, { makeLink, sendMessage, copy }) {
  const path = 'intoss://haru-dot-pet';
  let link = path;
  try { link = await makeLink(path) || path; } catch { /* Use the app deep link. */ }
  const text = message + '\n' + link;
  try {
    await sendMessage({ message: text });
    return { via: 'toss', text };
  } catch {
    try {
      await copy(text);
      return { via: 'clipboard', text };
    } catch {
      return { via: 'manual', text };
    }
  }
}
