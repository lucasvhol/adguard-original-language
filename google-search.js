/* Conservative Google Search original-language restoration.
   Based on MIT-licensed research by EstebanAlpha:
   https://greasyfork.org/en/scripts/570066-google-search-no-auto-translate */
(() => {
  'use strict';
  if (window.__agOriginalGoogleSearchInstalled) return;
  const isSearch = () => {
    const url = new URL(location.href);
    return (url.pathname === '/search' || (url.pathname === '/' && url.searchParams.has('q'))) &&
      !url.searchParams.getAll('udm').includes('50') && !url.searchParams.has('tbm');
  };
  if (!isSearch()) return;
  window.__agOriginalGoogleSearchInstalled = true;
  /* @include lib/debug.js */
  /* @include lib/translated-url.js */

  const roots = '#search, #rso';
  const cards = '.MjjYud, [data-dsrp]';
  // AI Overview containers. folsrch is the async AI Overview block that AdGuard's
  // Other annoyances filter also targets.
  const protectedSelectors = '#m-x-content, [data-attrid*="ai_overview"], [data-attrid*="ai-overview"], ' +
    '[id^="folsrch"], [data-async-type="folsrch"], ' +
    '[role="dialog"], [role="complementary"], #rhs, #kp-wp-tab-overview';
  const protectedNode = el => {
    if (!el || el.closest(protectedSelectors)) return true;
    return Boolean(el.closest('[data-hveid]')?.querySelector('#m-x-content'));
  };
  const eligible = card => Boolean(card?.closest(roots)) &&
    !protectedNode(card) && !card.querySelector(protectedSelectors);
  const titleLink = block => {
    const links = Array.from(block.querySelectorAll('a[href]')).filter(a =>
      a.querySelector('h3') || a.closest('h3'));
    return links.length === 1 ? links[0] : null;
  };
  const directUrl = href => {
    try {
      const url = new URL(href);
      return isSafeOriginal(url) ? url.href : null;
    } catch (_) { return null; }
  };

  // Current layout (verified Dec 2026): both versions are rendered in the card,
  // both title links already point at the original page, and Google shows a
  // "Translated by Google · See original" toggle pair. Clicking Google's own
  // toggle switches title and snippet together and keeps "Show translation" usable.
  const shown = el => {
    if (typeof el.checkVisibility === 'function') return el.checkVisibility();
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      if (node.hidden || getComputedStyle(node).display === 'none') return false;
    }
    return true;
  };
  const toggledCards = new WeakSet();
  const showOriginal = card => {
    if (toggledCards.has(card)) return true; // Once per card, so the user can switch back.
    const toggles = Array.from(card.querySelectorAll('span[jsaction][role="button"]')).filter(el =>
      el.closest(cards) === card && !protectedNode(el) &&
      (el.previousElementSibling?.textContent || '').includes('Google'));
    if (toggles.length !== 2) return false;
    if (!shown(toggles[0]) || shown(toggles[1])) return false;
    const titles = Array.from(card.querySelectorAll('a[href]')).filter(a => a.querySelector('h3'));
    if (titles.length !== 2 || titles[0].href !== titles[1].href || !directUrl(titles[0].href)) return false;
    toggledCards.add(card);
    toggles[0].click();
    agDebug('google-search: clicked see original');
    return true;
  };

  // Reddit machine-translates threads itself and serves them at ?tl=<lang> URLs
  // with hreflang alternates, so Google indexes the translated copy and shows it
  // to users in that language. The title and snippet are Reddit's translation,
  // not Google's, so no "See original" toggle exists and the original text is
  // not in the page. Two steps:
  //  1. Strip tl from organic Reddit result links (hover, copy and click).
  //  2. Search again once with Google's -inurl:?tl= operator, which drops the
  //     translated copies so Google shows the original-language thread instead.
  //     Done once per query per tab: deleting the operator keeps it deleted.
  const redditToken = '-inurl:?tl=';
  const isReddit = host => host === 'reddit.com' || host.endsWith('.reddit.com');
  // Google sometimes wraps result links in /url?q=<target>.
  const target = href => {
    const url = new URL(href, location.href);
    if (!/^www\.google\./.test(url.hostname) || url.pathname !== '/url') return url;
    return new URL(url.searchParams.get('q') || url.searchParams.get('url') || '');
  };
  const translatedReddit = href => {
    try {
      const url = target(href);
      if (!['http:', 'https:'].includes(url.protocol) || !isReddit(url.hostname) || !url.searchParams.has('tl')) return null;
      url.searchParams.delete('tl');
      return url.href;
    } catch (_) { return null; }
  };
  // Google can also link the plain thread URL while showing the translated
  // title (seen on google.com.br, Dec 2026). Reddit's URL slug is built from
  // the original title, so a title that shares few words with its own slug is
  // a translation. Short slugs (e.g. non-Latin titles) give no signal.
  const words = text => text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(word => word.length >= 3);
  const translatedTitle = link => {
    try {
      const url = target(link.href);
      const slug = isReddit(url.hostname) && url.pathname.match(/^\/r\/[^/]+\/comments\/[a-z0-9]+\/([^/]+)/i);
      if (!slug) return false;
      const slugWords = new Set(words(decodeURIComponent(slug[1]).replace(/_/g, ' ')));
      const title = ((link.querySelector('h3') || link.closest('h3'))?.textContent || '').trim();
      const cut = /(?:\.\.\.|…)$/.test(title);
      const titleWords = words(title.replace(/(?:\.\.\.|…)$/, ''));
      if (cut) titleWords.pop(); // The last word may be cut off.
      const unique = new Set(titleWords);
      if (slugWords.size < 3 || unique.size < 3) return false;
      const shared = [...unique].filter(word => slugWords.has(word)).length;
      return shared / Math.min(slugWords.size, unique.size) < 0.6;
    } catch (_) { return false; }
  };
  const fixRedditLinks = card => {
    let found = false;
    for (const link of card.querySelectorAll('a[href*="reddit.com"]')) {
      if (protectedNode(link)) continue;
      const original = translatedReddit(link.href);
      if (original) { found = true; link.href = original; }
      if ((link.querySelector('h3') || link.closest('h3')) && translatedTitle(link)) found = true;
    }
    return found;
  };
  const refineKey = 'agOriginalRedditRefined';
  // Only right after load: never reload under a user who is already scrolling
  // through results or has opened more of them.
  const refineUntil = Date.now() + 3000;
  const refineSearch = () => {
    if (Date.now() > refineUntil) return;
    const url = new URL(location.href);
    const q = url.searchParams.get('q');
    if (!q || q.includes(redditToken)) return;
    let refined = [];
    try {
      refined = JSON.parse(sessionStorage.getItem(refineKey) || '[]');
      if (!Array.isArray(refined)) refined = [];
      if (refined.includes(q)) return; // Already refined once; the user removed it.
      refined = [...refined, q].slice(-50);
      sessionStorage.setItem(refineKey, JSON.stringify(refined));
    } catch (_) { return; } // Without the guard, never risk a reload loop.
    url.searchParams.set('q', q + ' ' + redditToken);
    url.searchParams.delete('start'); // Results shift once translated copies drop out.
    agDebug('google-search: excluding Reddit machine translations');
    location.replace(url.href);
  };

  // Restore only our own changes when a result disappears or is reused.
  const applied = new Map();
  const snapshot = el => ({ display: el.style.getPropertyValue('display'),
    priority: el.style.getPropertyPriority('display'), hidden: el.hidden });
  const same = (a, b) => a.display === b.display && a.priority === b.priority && a.hidden === b.hidden;
  const originalState = el => {
    const entry = applied.get(el);
    const now = snapshot(el);
    return entry && same(now, entry.after) ? entry.before : now;
  };
  const wasHidden = el => {
    const state = originalState(el);
    return state.hidden || state.display === 'none';
  };
  const setState = (el, state) => {
    if (state.display) el.style.setProperty('display', state.display, state.priority);
    else el.style.removeProperty('display');
    if (el.hidden !== state.hidden) el.hidden = state.hidden;
  };
  const reconcile = desired => {
    for (const [el, entry] of applied) {
      if (desired.has(el)) continue;
      if (same(snapshot(el), entry.after)) setState(el, entry.before);
      applied.delete(el);
    }
    for (const [el, hide] of desired) {
      const before = originalState(el);
      const after = hide ? { ...before, display: 'none', priority: 'important' }
        : { ...before, hidden: false, display: before.display === 'none' ? '' : before.display,
            priority: before.display === 'none' ? '' : before.priority };
      if (!same(snapshot(el), after)) setState(el, after);
      if (!same(before, after)) applied.set(el, { before, after });
      else applied.delete(el);
    }
  };

  const restore = () => {
    const desired = new Map();
    if (!isSearch()) { reconcile(desired); return; }
    let count = 0;
    let reddit = false;
    for (const card of document.querySelectorAll('#search .MjjYud, #search [data-dsrp], #rso .MjjYud, #rso [data-dsrp]')) {
      if (!eligible(card)) continue;
      if (fixRedditLinks(card)) reddit = true;
      if (showOriginal(card)) { count++; continue; }
      const parents = new Set(Array.from(card.querySelectorAll('.uIV6Ge'))
        .filter(block => block.closest(cards) === card && !protectedNode(block))
        .map(block => block.parentElement));
      const verified = [];
      for (const parent of parents) {
        const blocks = Array.from(parent.children).filter(el => el.classList.contains('uIV6Ge'));
        if (blocks.length !== 2) continue;
        const entries = blocks.map(block => ({ block, link: titleLink(block) }));
        if (entries.some(e => !e.link || protectedNode(e.link))) continue;
        const translated = entries.filter(e => getOriginalUrl(e.link.href));
        if (translated.length !== 1) continue;
        const original = entries.find(e => e !== translated[0]);
        if (directUrl(original.link.href) !== getOriginalUrl(translated[0].link.href)) continue;
        if (!wasHidden(original.block) || wasHidden(translated[0].block)) continue;
        verified.push({ translated: translated[0].block, original: original.block });
      }
      if (verified.length !== 1) continue;
      const pair = verified[0];
      desired.set(pair.translated, true);
      desired.set(pair.original, false);
      const wrappers = Array.from(card.querySelectorAll('.VwiC3b'))
        .filter(el => el.closest(cards) === card && !protectedNode(el));
      if (wrappers.length === 1) {
        const snippets = Array.from(wrappers[0].querySelectorAll('.Pa9Ggf'));
        if (snippets.length === 2 && snippets.every(el => !protectedNode(el)) &&
          !wasHidden(snippets[0]) && wasHidden(snippets[1])) {
          desired.set(snippets[0], true);
          desired.set(snippets[1], false);
        }
      }
      // Keep explicit translation controls usable.
      count++;
    }
    reconcile(desired);
    if (count) agDebug('google-search: verified organic results', count);
    if (reddit) refineSearch();
  };

  // Only rewrite an identified organic title on activation, never citation links.
  const fixLink = event => {
    if (!isSearch()) return;
    const link = event.target?.closest?.('a[href]');
    const card = link?.closest(cards);
    if (link && card && eligible(card) && !protectedNode(link)) {
      const reddit = translatedReddit(link.href);
      if (reddit) { link.href = reddit; return; }
    }
    const block = link?.closest('.uIV6Ge');
    if (!block || titleLink(block) !== link || !eligible(block.closest(cards)) || protectedNode(link)) return;
    const original = getOriginalUrl(link.href);
    if (original) link.href = original;
  };
  document.addEventListener('click', fixLink, true);
  document.addEventListener('auxclick', fixLink, true);

  let pending = false;
  const schedule = () => {
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; restore(); }, 120);
  };
  const relevant = mutation => {
    const el = mutation.target.nodeType === 1 ? mutation.target : mutation.target.parentElement;
    if (el?.closest(roots) && !protectedNode(el)) return true;
    return mutation.type === 'childList' &&
      [...mutation.addedNodes, ...mutation.removedNodes].some(node => node.nodeType === 1 &&
        (node.matches(roots) || node.querySelector(roots) || node.matches('#m-x-content') || node.querySelector('#m-x-content')));
  };
  const start = () => {
    restore();
    const root = document.body || document.documentElement;
    if (!root) return;
    new MutationObserver(mutations => {
      if (!isSearch() ? applied.size > 0 : mutations.some(relevant)) schedule();
    }).observe(root, { childList: true, subtree: true, attributes: true,
      attributeFilter: ['style', 'hidden', 'href', 'class', 'id', 'data-attrid'] });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
  window.addEventListener('pageshow', schedule);
  window.addEventListener('popstate', schedule);
})();
