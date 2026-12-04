import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveNativeBackAction } from './nativeBackNavigation';

test('native back follows SPA history even when WebView reports no back stack', () => {
  assert.equal(
    resolveNativeBackAction({ pathname: '/discover', historyLength: 2, webViewCanGoBack: false }),
    'back',
  );
});

test('native back on a direct deep link returns to the CineScope home route', () => {
  assert.equal(
    resolveNativeBackAction({ pathname: '/movie/title-id', historyLength: 1, webViewCanGoBack: false }),
    'home',
  );
});

test('native back exits only from the root route with no history', () => {
  assert.equal(
    resolveNativeBackAction({ pathname: '/', historyLength: 1, webViewCanGoBack: false }),
    'exit',
  );
});
