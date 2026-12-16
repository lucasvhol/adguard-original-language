/* EXPERIMENTAL: replace translated YouTube thumbnails with the uploader's original.
   Idea from YouG-o/YouTube-No-Translation (AGPL-3.0): YouTube serves localized
   thumbnails from i.ytimg.com/vi_lc/... with a language suffix in the file name,
   while the original stays at i.ytimg.com/vi/<id>/hqdefault.jpg. This is an
   independent implementation; no code was copied. */
(() => {
  'use strict';
  if (window.__agExperimentalThumbnailsInstalled) return;
  window.__agExperimentalThumbnailsInstalled = true;
  /* @include lib/debug.js */

  const idPattern = /^[\w-]{11}$/;
  const translated = src => typeof src === 'string' && src.includes('/vi_lc/') && /_[a-z]{2,3}(?:-[a-z0-9]{2,4})?\.(?:jpg|webp)\b/i.test(src);
  const idFromSrc = src => {
    const match = /\/vi_lc\/([\w-]{11})\//.exec(src);
    return match ? match[1] : null;
  };
  const idFromCard = img => {
    const card = img.closest('a[href*="/watch?v="], a[href*="/shorts/"]') ||
      img.closest('ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, ' +
        'yt-lockup-view-model, ytm-shorts-lockup-view-model, ytm-video-with-context-renderer')
        ?.querySelector('a[href*="/watch?v="], a[href*="/shorts/"]');
    if (!card) return null;
    try {
      const url = new URL(card.getAttribute('href'), location.href);
      const id = url.pathname.startsWith('/shorts/') ? url.pathname.split('/')[2] : url.searchParams.get('v');
      return idPattern.test(id || '') ? id : null;
    } catch (_) { return null; }
  };

  // A failed original (rare) restores the translated image instead of a blank box,
  // and that element is not touched again.
  const failed = new WeakSet();
  const restore = img => {
    if (failed.has(img)) return;
    const src = img.getAttribute('src');
    if (!translated(src)) return;
    const id = idFromSrc(src) || idFromCard(img);
    if (!id) return;
    const original = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
    img.addEventListener('error', () => {
      if (img.getAttribute('src') !== original) return;
      failed.add(img);
      img.setAttribute('src', src);
    }, { once: true });
    img.removeAttribute('srcset');
    img.setAttribute('src', original);
    agDebug('thumbnails: original restored', id);
  };

  const scan = root => {
    if (root.nodeType !== 1) return;
    if (root.tagName === 'IMG') restore(root);
    for (const img of root.querySelectorAll('img[src*="/vi_lc/"]')) restore(img);
  };
  // Runs from document-start, so images are swapped before they are painted.
  new MutationObserver(mutations => {
    for (const mutation of mutations) {
      if (mutation.type === 'attributes') restore(mutation.target);
      else for (const node of mutation.addedNodes) scan(node);
    }
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  scan(document.documentElement);
})();
