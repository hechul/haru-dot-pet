import { getTossShareLink, Share, Storage } from '@apps-in-toss/web-framework';

export { Storage };

export async function sharePet(message: string) {
  const path = 'intoss://haru-dot-pet';
  let link = path;
  try {
    link = await getTossShareLink(path) || path;
  } catch { /* Keep the registered deep link. */ }
  const text = message + '\n' + link;
  try {
    await Share.sendMessage({ message: text });
    return { via: 'toss', text };
  } catch {
    try {
      await navigator.clipboard.writeText(text);
      return { via: 'clipboard', text };
    } catch {
      return { via: 'manual', text };
    }
  }
}
