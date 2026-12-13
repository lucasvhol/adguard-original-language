/* OPTIONAL and experimental. Best effort: click clearly labeled 'Show original'
   controls on social sites. Enable separately, after testing in your locale. */
(() => {
  'use strict';
  if (window.__agSocialOriginalsInstalled) return;
  const onHost = (...domains) => domains.some(domain => location.hostname === domain || location.hostname.endsWith('.' + domain));
  // Only known post containers qualify; unrelated page controls must not be clicked.
  const site = onHost('x.com', 'twitter.com') ? { posts: 'article[data-testid="tweet"]' }
    : onHost('linkedin.com') ? { posts: '.feed-shared-update-v2, .occludable-update' }
    : onHost('facebook.com') ? { posts: '[role="article"]' }
    : onHost('instagram.com') ? { posts: 'article' }
    : onHost('threads.net', 'threads.com') ? { posts: '[data-pressable-container]' }
    : null;
  if (!site) return;
  window.__agSocialOriginalsInstalled = true;
  /* @include lib/debug.js */

  const exact = new Set([
    'show original', 'see original', 'view original', 'show original text',
    'ver original', 'ver el original', 'mostrar original', 'mostrar el original',
    'mostrar o original', 'mostrar texto original', 'exibir original', 'ver texto original',
    "voir l'original", "afficher l'original", 'original anzeigen', 'original ansehen',
    'mostra originale', 'visualizza originale', 'показать оригинал',
    '原文を表示', '显示原文', '顯示原文', '원문 보기', 'orijinali göster',
    'pokaż oryginał', 'zobacz oryginał', 'toon origineel', 'origineel weergeven',
    'visa original', 'vis original', 'näytä alkuperäinen', 'xem bản gốc', 'lihat asli',
  ]);
  const normalize = value => (value || '').trim().toLocaleLowerCase().replace(/\s+/g, ' ').replace(/’/g, "'");
  const near = el => {
    const rect = el.getBoundingClientRect();
    return rect.bottom >= -400 && rect.top <= innerHeight + 1200;
  };
  // Only controls that act in place: a real link would navigate away from the page.
  const navigates = el => el.tagName === 'A' && Boolean(el.getAttribute('href')) && el.getAttribute('href') !== '#';

  // Posts near the viewport, tracked by an IntersectionObserver where available,
  // so long feeds cost no layout read per post on every scroll or DOM change.
  const nearPosts = new Set();
  const seenPosts = new WeakSet();
  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
    let added = false;
    for (const entry of entries) {
      if (entry.isIntersecting) { nearPosts.add(entry.target); added = true; } else nearPosts.delete(entry.target);
    }
    if (added) schedule();
  }, { rootMargin: '1200px 0px 400px 0px' }) : null;
  // Posts away from the viewport cost nothing, so long feeds cannot use up the budget.
  const postsToCheck = () => {
    const posts = document.querySelectorAll(site.posts);
    if (!io) return Array.from(posts).filter(near);
    for (const post of posts) if (!seenPosts.has(post)) { seenPosts.add(post); io.observe(post); }
    for (const post of nearPosts) if (!post.isConnected) { nearPosts.delete(post); io.unobserve(post); }
    return [...nearPosts];
  };

  const clicked = new WeakSet();
  const run = () => {
    if (document.hidden) return;
    let checked = 0;
    for (const scope of postsToCheck()) {
      for (const el of scope.querySelectorAll('button,[role="button"],a:not([href])')) {
        if (clicked.has(el) || (!io && !near(el)) || el.disabled || el.hidden ||
          el.getAttribute('aria-disabled') === 'true' || el.closest?.('[hidden],[aria-hidden="true"]') ||
          (el.tagName === 'BUTTON' && el.type === 'submit' && el.form)) continue;
        if (++checked > 700) return;
        if (!exact.has(normalize(el.textContent)) && !exact.has(normalize(el.getAttribute('aria-label')))) continue;
        if (navigates(el)) continue;
        clicked.add(el);
        el.click();
        agDebug('social-originals: showed original');
      }
    }
  };
  let timer;
  const schedule = () => {
    if (timer) return;
    timer = setTimeout(() => { timer = null; run(); }, 180);
  };
  if (document.documentElement) new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', schedule, { once: true });
  document.addEventListener('visibilitychange', schedule);
  if (!io) addEventListener('scroll', schedule, { passive: true });
  agDebug('social-originals: active');
  schedule();
})();
