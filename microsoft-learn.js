/* Microsoft Learn: leave machine-translated pages for the original English page.
   Learn picks a locale from the browser language and marks machine-translated
   pages with <meta name="ms.translationtype" content="MT">. Human-translated
   pages (HT) and pages without the marker are left alone.
   Add #keep-translation to stay on translated pages in this tab. */
(() => {
  'use strict';
  if (location.hostname !== 'learn.microsoft.com' || window.__agOriginalLearnInstalled) return;
  window.__agOriginalLearnInstalled = true;
  /* @include lib/debug.js */

  const keepKey = 'agKeepTranslation';
  const keepsTranslation = () => {
    const marked = location.hash.includes('keep-translation');
    try {
      if (marked) sessionStorage.setItem(keepKey, '1');
      return marked || sessionStorage.getItem(keepKey) === '1';
    } catch (_) { return marked; }
  };

  const originalUrl = () => {
    const type = document.querySelector('meta[name="ms.translationtype"]')?.content || '';
    if (!/^MT/i.test(type.trim())) return null;
    const match = location.pathname.match(/^\/([a-z]{2}(?:-[a-z0-9]{2,4}){0,2})(\/.*)?$/i);
    if (!match || match[1].toLowerCase() === 'en-us') return null;
    return location.origin + '/en-us' + (match[2] || '/') + location.search + location.hash;
  };

  const run = () => {
    if (keepsTranslation()) { agDebug('microsoft-learn: translation kept'); return; }
    const target = originalUrl();
    if (!target) return;
    agDebug('microsoft-learn: leaving machine-translated page', target);
    location.replace(target);
  };
  // The meta tag is in <head>, so it is there by DOMContentLoaded at the latest.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true });
  else run();
})();
