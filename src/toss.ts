import { getTossShareLink, Share, Storage } from '@apps-in-toss/web-framework';
import { sendPetNews } from './share.js';

export { Storage };

export function sharePet(message: string) {
  return sendPetNews(message, {
    makeLink: () => getTossShareLink('intoss://haru-dot-pet'),
    sendMessage: (options: { message: string }) => Share.sendMessage(options),
    copy: (text: string) => navigator.clipboard.writeText(text),
  });
}
