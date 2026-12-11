import React, { useEffect, useRef, useState } from 'react';
import { AdShelf } from './shop.jsx';
import { adsUsed, AD_LIMIT } from './economy.js';
import { rewardedAds } from './toss';
import { resolveAdGroupId } from './ads-config.js';
import { createRewardAdController } from './reward-ad.js';

const adGroupId = resolveAdGroupId(import.meta.env.VITE_ADMOB_REWARDED_ID);
const NOTICE_MS = 6000;
const failureMessage = '지금은 준비되지 않았어요 · 잠시 후 다시 시도해 주세요';
const offscreen = {
  position: 'absolute', width: 1, height: 1, padding: 0, margin: 0,
  overflow: 'hidden', clipPath: 'inset(50%)',
};

export function TodayAds({ s, date, active, onReward }) {
  const [status, transition] = useState('loading');
  const [showNotice, setNotice] = useState(false);
  const timer = useRef(null);
  const reward = useRef(onReward);
  reward.current = onReward;
  const [controller] = useState(() => createRewardAdController({
    sdk: rewardedAds, adGroupId, onState: transition,
    onReward: () => reward.current(),
    onShowFailure: () => {
      clearTimeout(timer.current);
      setNotice(true);
      timer.current = setTimeout(() => { timer.current = null; setNotice(false); }, NOTICE_MS);
    },
  }));
  const used = adsUsed(s, date);
  const capped = used >= AD_LIMIT;
  useEffect(() => { controller.setCapped(capped); }, [controller, capped]);
  useEffect(() => {
    if (!active || !adGroupId) return;
    controller.mount();
    return () => {
      controller.unmount();
      clearTimeout(timer.current);
      timer.current = null;
      setNotice(false);
      transition('loading');
    };
  }, [controller, active]);
  if (!active || !adGroupId) return null;

  return (
    <>
      {/* Keep the polite live region mounted in advance, with no empty layout space. */}
      <p role="status" aria-live="polite" aria-atomic="true"
        className={showNotice ? 'ad-notice ad-message' : undefined}
        style={showNotice ? undefined : offscreen}>
        {showNotice ? failureMessage : ''}
      </p>
      {!showNotice && <AdShelf s={s} state={status} used={used} show={controller.show} />}
    </>
  );
}
