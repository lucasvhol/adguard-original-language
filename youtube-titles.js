/*
 * YouTube original-title restoration for an AdGuard JavaScript rule.
 * Requests YouTube's own oEmbed metadata (the approach used by
 * zpix1/yt-anti-translate). No third-party servers or API keys.
 * Desktop www.youtube.com only: mobile/embedded contexts have CORS limits.
 */
(() => {
  'use strict';
  if (location.hostname !== 'www.youtube.com' || window.__agOriginalTitlesInstalled) return;
  window.__agOriginalTitlesInstalled = true;
  /* @include lib/debug.js */

  // Links whose own text is the title.
  const linkSelector = [
    'ytd-rich-grid-media a#video-title-link',
    'ytd-rich-grid-media a#video-title',
    'ytd-video-renderer a#video-title',
    'ytd-grid-video-renderer a#video-title',
    'ytd-compact-video-renderer a#video-title',
    'ytd-playlist-video-renderer a#video-title',
    'ytd-playlist-panel-video-renderer a#video-title',
    'yt-lockup-view-model a.yt-lockup-metadata-view-model__title',
    'yt-lockup-view-model a.ytLockupMetadataViewModelTitle',
    'yt-lockup-view-model a.yt-lockup-metadata-view-model-wiz__title',
    // Shorts shelves on Home, Search and channel pages.
    'a.shortsLockupViewModelHostOutsideMetadataEndpoint',
    'a.ytp-title-link',
  ].join(',');
  // Player end-screen links, which hold the title in a child element.
  const cardSelector = [
    'a.ytp-videowall-still', 'a.ytp-ce-covering-overlay',
    'a.ytp-suggestion-link', 'a.ytp-autonav-endscreen-link-container',
  ].join(',');
  const cardTitleSelector = [
    'span.ytp-videowall-still-info-title', 'span.ytp-modern-videowall-still-info-title',
    'div.ytp-ce-video-title', 'div.ytp-suggestion-title', 'div.ytp-autonav-endscreen-upnext-title',
  ].join(',');
  // Titles of the video on the current page.
  const pageTitleSelector = [
    '#title h1 yt-formatted-string',
    'yt-shorts-video-title-view-model > h1.ytShortsVideoTitleViewModelShortsVideoTitle',
    'yt-shorts-video-title-view-model > h2 > span',
  ].join(',');
  const miniplayerSelector = 'ytd-miniplayer-info-bar .ytdMiniplayerInfoBarTitle';

  const maxRetries = 3;
  const cache = new Map(); // id -> original title, or null when there is none to restore.
  const failures = new Map();
  const queued = new Set();
  const queue = [];
  const parsedLinks = new WeakMap();
  const lastWritten = new WeakMap();
  const maxCachedTitles = 2000;
  let inFlight = 0;
  let timer;
  let pumpTimer;
  const recentRequests = [];
  const requestWindowMs = 60000;
  const requestsPerWindow = 60;
  const maxInFlight = 4;

  // Titles persist in localStorage (this origin only), so reloads, new tabs and
  // repeat visits render the original before the first paint instead of waiting
  // one oEmbed round-trip per video. Temporary failures are never stored.
  const storageKey = 'agOriginalTitles';
  const titleTtlMs = 7 * 86400000;
  const missingTtlMs = 86400000;
  const stored = new Map(); // id -> [title or null, savedAt]
  const validEntry = (id, entry, now) => /^[a-zA-Z0-9_-]{11}$/.test(id) && Array.isArray(entry) &&
    (entry[0] === null || typeof entry[0] === 'string') && typeof entry[1] === 'number' &&
    entry[1] <= now && now - entry[1] < (entry[0] === null ? missingTtlMs : titleTtlMs);
  const readStore = () => {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey) || '{}');
      return data && typeof data === 'object' ? data : {};
    } catch (_) { return {}; } // Storage can be blocked or hold foreign data.
  };
  const load = () => {
    const now = Date.now();
    const entries = Object.entries(readStore()).filter(([id, entry]) => validEntry(id, entry, now))
      .sort((a, b) => a[1][1] - b[1][1]).slice(-maxCachedTitles);
    for (const [id, entry] of entries) { stored.set(id, entry); cache.set(id, entry[0]); }
  };
  let saveTimer = null;
  const save = () => {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    if (!stored.size) return;
    // Merge with what other tabs saved meanwhile, newest entries win.
    const now = Date.now();
    const merged = new Map(Object.entries(readStore()).filter(([id, entry]) => validEntry(id, entry, now)));
    for (const [id, entry] of stored) if (!merged.has(id) || merged.get(id)[1] <= entry[1]) merged.set(id, entry);
    const kept = [...merged].sort((a, b) => a[1][1] - b[1][1]).slice(-maxCachedTitles);
    try { localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(kept))); } catch (_) { /* Quota or blocked storage. */ }
  };
  const remember = (id, title, persist = true) => {
    // Bound memory on long browsing sessions.
    cache.delete(id);
    cache.set(id, title);
    if (cache.size > maxCachedTitles) cache.delete(cache.keys().next().value);
    if (!persist) return;
    stored.delete(id);
    stored.set(id, [title, Date.now()]);
    if (stored.size > maxCachedTitles) stored.delete(stored.keys().next().value);
    if (!saveTimer) saveTimer = setTimeout(save, 2000);
  };
  load();

  // Until a title is known, keep its text invisible (layout is kept) for a short
  // while, so the translation is not painted first and then swapped. Titles that
  // have no original, fail, or take too long are revealed unchanged.
  const pendingAttr = 'data-ag-original-pending';
  const maxPendingMs = 1000;
  const pendingSince = new Map(); // element -> time it was hidden
  const pendingFor = new WeakMap(); // element -> id it was hidden for, hidden at most once per id
  let revealTimer = null;
  const reveal = el => {
    if (!pendingSince.delete(el)) return;
    el.removeAttribute(pendingAttr);
  };
  const revealExpired = () => {
    revealTimer = null;
    const now = Date.now();
    for (const [el, since] of pendingSince) if (!el.isConnected || now - since >= maxPendingMs) reveal(el);
    if (pendingSince.size) revealTimer = setTimeout(revealExpired, 100);
  };
  const hideUntilKnown = (el, id) => {
    if (pendingFor.get(el) === id || pendingSince.has(el) || typeof el.setAttribute !== 'function') return;
    pendingFor.set(el, id);
    pendingSince.set(el, Date.now());
    el.setAttribute(pendingAttr, '');
    if (!revealTimer) revealTimer = setTimeout(revealExpired, 100);
  };
  if (typeof document.createElement === 'function') {
    const style = document.createElement('style');
    style.textContent = `[${pendingAttr}]{visibility:hidden!important}`;
    (document.head || document.documentElement)?.append?.(style);
  }

  const getId = (href) => {
    try {
      const url = new URL(href, location.href);
      if (!/(^|\.)youtube\.com$/.test(url.hostname)) return null;
      if (url.pathname === '/watch') {
        const id = url.searchParams.get('v');
        return /^[a-zA-Z0-9_-]{11}$/.test(id || '') ? id : null;
      }
      const match = url.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{11})/);
      return match ? match[1] : null;
    } catch (_) { return null; }
  };
  // YouTube reuses row elements, so a remembered id is only valid for the same href.
  const idOfLink = (el) => {
    const known = parsedLinks.get(el);
    if (known && known.href === el.href) return known.id;
    const id = getId(el.href);
    parsedLinks.set(el, { href: el.href, id });
    return id;
  };

  // YouTube owns its title components. Never flatten their child DOM structure.
  // Restore a title only when one existing text node contains the whole title.
  const putTitle = (el, title) => {
    if (!el.isConnected || typeof title !== 'string' || !title.trim()) return;
    const node = el.matches('a')
      ? (el.querySelector('yt-formatted-string, .yt-core-attributed-string, .ytAttributedStringHost') || el)
      : el;
    const current = node.textContent?.trim();
    if (!current || current === title) return;
    const walker = node.ownerDocument?.createTreeWalker?.(node, 4); // SHOW_TEXT
    if (!walker) return;
    let leaf = null;
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (!text.nodeValue?.trim()) continue;
      if (leaf) return; // Multiple title runs: leave complex markup untouched.
      leaf = text;
    }
    if (!leaf || leaf.nodeValue.trim() !== current) return;
    leaf.nodeValue = title;
    lastWritten.set(leaf, title);
    if (el.matches('a')) el.title = title;
    agDebug('youtube-titles: restored', title);
  };

  const nearViewport = (el) => {
    const rect = el.getBoundingClientRect();
    return rect.bottom >= -200 && rect.top <= innerHeight + 800;
  };

  const fail = (id) => {
    const count = (failures.get(id)?.count || 0) + 1;
    if (count >= maxRetries) { remember(id, null, false); failures.delete(id); return; }
    const delay = 5000 * 2 ** count;
    failures.delete(id);
    failures.set(id, { count, retryAt: Date.now() + delay });
    if (failures.size > maxCachedTitles) failures.delete(failures.keys().next().value);
    setTimeout(schedule, delay);
  };

  const pump = () => {
    if (document.hidden) return;
    while (recentRequests.length && Date.now() - recentRequests[0] >= requestWindowMs) recentRequests.shift();
    while (inFlight < maxInFlight && queue.length) {
      if (recentRequests.length >= requestsPerWindow) {
        if (!pumpTimer) pumpTimer = setTimeout(() => { pumpTimer = null; pump(); }, Math.max(1, requestWindowMs - (Date.now() - recentRequests[0])));
        return;
      }
      const id = queue.shift();
      recentRequests.push(Date.now());
      inFlight++;
      const url = '/oembed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id) + '&format=json';
      const controller = new AbortController();
      const deadline = setTimeout(() => controller.abort(), 10000);
      fetch(url, { credentials: 'same-origin', signal: controller.signal })
        .then(response => {
          if (response.ok) return response.json();
          // 401/403/404 are final for this video; rate limits and 5xx are temporary.
          if ([401, 403, 404].includes(response.status)) { remember(id, null); failures.delete(id); return null; }
          fail(id);
          return null;
        })
        .then(data => {
          if (!data) return;
          if (typeof data.title === 'string' && data.title.trim()) remember(id, data.title.trim()); else remember(id, null);
          failures.delete(id);
          schedule();
        })
        .catch(() => fail(id))
        .finally(() => { clearTimeout(deadline); queued.delete(id); inFlight--; pump(); });
    }
  };
  const request = (id) => {
    if (!id || cache.has(id) || queued.has(id)) return;
    if (Date.now() < (failures.get(id)?.retryAt || 0)) return;
    if (queued.size >= 80) return; // Bound initial concurrent-list workload.
    queued.add(id);
    queue.push(id);
    pump();
  };

  // Applies what is already known, without layout reads, so it can run inside the
  // MutationObserver callback, before the browser paints the translated text.
  const applyKnown = (id, target) => {
    if (!id) return false;
    if (!cache.has(id)) { hideUntilKnown(target, id); return false; }
    const title = cache.get(id);
    if (typeof title === 'string') putTitle(target, title);
    reveal(target);
    return true;
  };
  // Known titles apply anywhere on the page; only unknown ones near the viewport are fetched.
  const apply = (el, id, target) => {
    if (!applyKnown(id, target) && id && nearViewport(el)) request(id);
  };

  const scan = () => {
    if (document.hidden) return;
    const pageId = getId(location.href);
    if (pageId) {
      request(pageId);
      for (const el of document.querySelectorAll(pageTitleSelector)) applyKnown(pageId, el);
      const title = cache.get(pageId);
      if (typeof title === 'string') {
        // The document title is browser tab text, not part of the video metadata.
        const suffix = ' - YouTube';
        const unread = /^\(\d+\+?\) /.exec(document.title)?.[0] || '';
        const wanted = unread + title + suffix;
        if (document.title && document.title.endsWith(suffix) && document.title !== wanted) document.title = wanted;
      }
    }
    for (const el of document.querySelectorAll(linkSelector)) apply(el, idOfLink(el), el);
    for (const el of document.querySelectorAll(cardSelector)) {
      const target = el.querySelector(cardTitleSelector);
      if (target) apply(el, idOfLink(el), target);
    }
    const mini = document.querySelector(miniplayerSelector);
    if (mini) {
      const id = document.querySelector('#movie_player')?.getVideoData?.()?.video_id;
      if (id) { request(id); apply(mini, id, mini); }
    }
  };
  const schedule = () => { if (timer) return; timer = setTimeout(() => { timer = null; scan(); }, 100); };
  document.addEventListener('yt-navigate-finish', () => {
    for (const id of queue.splice(0)) queued.delete(id);
    schedule();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) save();
    else { pump(); schedule(); }
  });
  addEventListener('pagehide', save);
  // Only title-related changes schedule scans. Ignore our own text edits.
  const observedTitles = [linkSelector, cardSelector, pageTitleSelector, miniplayerSelector].join(',');
  const titleHosts = [
    'ytd-rich-grid-media', 'ytd-video-renderer', 'ytd-grid-video-renderer',
    'ytd-compact-video-renderer', 'ytd-playlist-video-renderer',
    'ytd-playlist-panel-video-renderer', 'yt-lockup-view-model',
    'ytd-watch-metadata', 'yt-shorts-video-title-view-model',
    'ytd-miniplayer-info-bar', '.ytp-title', 'ytm-shorts-lockup-view-model',
  ].join(',');
  const titleMutation = mutation => {
    if (mutation.type === 'characterData') {
      const text = mutation.target;
      return lastWritten.get(text) !== text.nodeValue &&
        Boolean(text.parentElement?.closest?.(observedTitles));
    }
    if (mutation.type === 'attributes') return Boolean(mutation.target.matches?.(linkSelector + ',' + cardSelector));
    if (mutation.type !== 'childList' || !mutation.addedNodes.length) return false;
    if (mutation.target.nodeType === 1 &&
        mutation.target.closest?.(observedTitles)) return true;
    return Array.from(mutation.addedNodes).some(node =>
      node.nodeType === 1 &&
      (node.matches?.(observedTitles) || node.matches?.(titleHosts) ||
        Boolean(node.querySelector?.(observedTitles))));
  };
  // Synchronous pass over only the changed title subtrees.
  const within = (root, selector) => {
    const found = root.matches?.(selector) ? [root] : [];
    return root.querySelectorAll ? found.concat(Array.from(root.querySelectorAll(selector))) : found;
  };
  const applyKnownIn = root => {
    for (const el of within(root, linkSelector)) applyKnown(idOfLink(el), el);
    const card = root.closest?.(cardSelector);
    for (const el of card ? [card] : within(root, cardSelector)) {
      const target = el.querySelector(cardTitleSelector);
      if (target) applyKnown(idOfLink(el), target);
    }
    const pageId = getId(location.href);
    if (pageId) for (const el of within(root, pageTitleSelector)) applyKnown(pageId, el);
  };
  const changedRoots = mutations => {
    const roots = new Set();
    for (const mutation of mutations) {
      if (!titleMutation(mutation)) continue;
      const target = mutation.type === 'characterData' ? mutation.target.parentElement : mutation.target;
      const owner = target?.closest?.(observedTitles);
      if (owner) roots.add(owner);
      else if (mutation.type === 'childList') {
        for (const node of mutation.addedNodes) if (node.nodeType === 1) roots.add(node);
      } else if (target) roots.add(target);
    }
    return roots;
  };
  if (document.documentElement) {
    new MutationObserver(mutations => {
      const roots = changedRoots(mutations);
      if (!roots.size) return;
      for (const root of roots) applyKnownIn(root);
      schedule();
    }).observe(document.documentElement, {
      childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['href'],
    });
  }
  addEventListener('scroll', schedule, { passive: true });
  agDebug('youtube-titles: active');
  schedule();
})();
