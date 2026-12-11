import assert from 'node:assert/strict';
import test from 'node:test';
import { LIVE_AD_GROUP_ID, TEST_AD_GROUP_ID, resolveAdGroupId } from '../src/ads-config.js';

test('a release build ships the live placement, never the test one', () => {
  assert.notEqual(LIVE_AD_GROUP_ID, TEST_AD_GROUP_ID);
  assert.ok(LIVE_AD_GROUP_ID === '' || /^[A-Za-z0-9._~-]+$/.test(LIVE_AD_GROUP_ID));
  assert.equal(resolveAdGroupId(undefined), LIVE_AD_GROUP_ID);
});

test('the dev and review override wins over the live default', () => {
  assert.equal(resolveAdGroupId(TEST_AD_GROUP_ID), TEST_AD_GROUP_ID);
  assert.equal(resolveAdGroupId('  ' + TEST_AD_GROUP_ID + ' '), TEST_AD_GROUP_ID);
  assert.equal(resolveAdGroupId('ca-app-pub-1~2'), 'ca-app-pub-1~2');
});

test('a missing or blank override falls back to the live default', () => {
  assert.equal(resolveAdGroupId(undefined), LIVE_AD_GROUP_ID);
  assert.equal(resolveAdGroupId('   '), LIVE_AD_GROUP_ID);
  assert.equal(resolveAdGroupId(null, 'live-id'), 'live-id');
});

test('an unconfigured release hides the shelf instead of showing a test ad', () => {
  assert.equal(resolveAdGroupId('', ''), '');
});
