import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('mobile and APK toast stays compact and dismisses on tap', () => {
  const css = readFileSync('www/css/platform.css', 'utf8');
  const html = readFileSync('www/index.html', 'utf8');
  const app = readFileSync('www/js/app.js', 'utf8');
  const mobile = css.match(/\.platform-web-mobile \.toast,\s*\.platform-apk \.toast\s*\{([^}]*)}/)?.[1] ?? '';
  assert.match(mobile, /top:\s*auto/);
  assert.match(mobile, /bottom:\s*calc\(16px \+ var\(--safe-area-bottom\)\)/);
  const toast = html.match(/\.toast\s*\{([^}]*)}/)?.[1] ?? '';
  assert.match(toast, /top:\s*20px/);
  assert.match(toast, /max-height:\s*40vh/);
  assert.match(toast, /overflow-y:\s*auto/);
  assert.match(html, /\.toast\.show\s*\{[^}]*pointer-events:\s*auto/);
  assert.ok(/getElementById\('toast'\)\?\.addEventListener\('click', hideToast\)/.test(app));
});
