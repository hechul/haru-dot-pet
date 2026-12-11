// The rewarded placement used by the room shelf lives in one place.
// Console: 앱인토스 > kari(112329) > 하루몽글(구 하루도트펫) > 인앱 광고 > `방꾸미기_별조각_리워드`
// (created 2026-12-11, reward 별조각 10).
//
// Dev and the browser tests get the test placement from `.env.development`, so a
// real ad is never requested while developing or reviewing. A release build has
// no override and ships LIVE_AD_GROUP_ID; while that is empty the shelf stays
// hidden, so a release can never show a test ad.
export const TEST_AD_GROUP_ID = 'ait-ad-test-rewarded-id';
export const LIVE_AD_GROUP_ID = 'ait.v2.live.d242d1cccc484b7e';

export function resolveAdGroupId(override, live = LIVE_AD_GROUP_ID) {
  const value = typeof override === 'string' ? override.trim() : '';
  return value || live;
}
