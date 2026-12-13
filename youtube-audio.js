/*
 * YouTube original-audio preference for an AdGuard JavaScript rule.
 * Uses the YouTube player audio-track API, a technique also used by
 * zpix1/yt-anti-translate (MIT), without copying its implementation.
 */
(() => {
  'use strict';
  if (window.__agOriginalAudioInstalled) return;
  if (['studio.youtube.com', 'accounts.youtube.com'].includes(location.hostname)) return;
  window.__agOriginalAudioInstalled = true;
  /* @include lib/debug.js */

  // Translation of the "Original" track label in commonly used UIs.
  const originalLabels = ['original', 'оригинал', 'オリジナル', '原始', '원본',
    'origineel', 'originale', 'oryginał', 'původní', 'αρχικό', 'orijinal',
    '原創', 'gốc', 'asli', 'מקורי', 'أصلي', 'मूल', 'मूळ',
    'ਪ੍ਰਮਾਣਿਕ', 'అసలు', 'மூலம்', 'মূল', 'അസലി', 'ต้นฉบับ'];
  const playerApi = ['getPlayerResponse', 'getAvailableAudioTracks', 'getAudioTrack', 'setAudioTrack'];
  // Tracks can load late, but most videos have no original track to find.
  const giveUpAfterMs = 15000;

  let lastHandledVideoId = null;
  let waitingVideoId = null;
  let waitingSince = 0;
  let busy = false;
  let timer;
  let poll = null;
  let pollStarted = 0;
  let generation = 0;
  let handledPlayer = null;
  let retryRequested = false;

  const startPolling = () => {
    if (poll === null) { pollStarted = Date.now(); poll = setInterval(run, 1800); }
  };
  const stopPolling = () => { if (poll !== null) { clearInterval(poll); poll = null; } };
  const markHandled = (videoId, player) => { lastHandledVideoId = videoId; handledPlayer = player; waitingVideoId = null; stopPolling(); };

  const findPlayer = () => {
    const selectors = location.pathname?.startsWith('/shorts')
      ? ['#shorts-player', '#movie_player']
      : ['#movie_player', '#player-container-id'];
    for (const selector of selectors) {
      const player = document.querySelector(selector);
      if (player && playerApi.every(name => typeof player[name] === 'function')) return player;
    }
    return null;
  };

  const isOriginal = (track) => {
    if (!track || typeof track !== 'object') return false;
    const id = String(track.id || '');
    if (id.includes(';')) {
      try {
        const payload = atob(id.split(';')[1]);
        if (/\boriginal\b/i.test(payload)) return true;
      } catch (_) { /* YouTube can change the track ID representation. */ }
    }
    for (const value of Object.values(track)) {
      if (!value || typeof value.name !== 'string') continue;
      const name = value.name.toLocaleLowerCase();
      if (originalLabels.some(label => name.includes(label))) return true;
    }
    return false;
  };

  async function run() {
    if (poll !== null && Date.now() - pollStarted >= giveUpAfterMs && (busy || !waitingVideoId)) stopPolling();
    if (busy) return;
    const player = findPlayer();
    if (!player) {
      if (poll !== null && Date.now() - pollStarted >= giveUpAfterMs) { waitingVideoId = null; stopPolling(); }
      return;
    }
    const epoch = generation;
    busy = true;
    try {
      const response = await player.getPlayerResponse();
      const videoId = response?.videoDetails?.videoId;
      if (epoch !== generation) return;
      if (!videoId) {
        if (poll !== null && Date.now() - pollStarted >= giveUpAfterMs) { waitingVideoId = null; stopPolling(); }
        return;
      }
      if (videoId === lastHandledVideoId && player === handledPlayer) { stopPolling(); return; }
      if (videoId !== waitingVideoId) {
        waitingVideoId = videoId;
        waitingSince = Date.now();
        startPolling();
        pollStarted = waitingSince;
      }
      const tracks = await player.getAvailableAudioTracks();
      const selected = await player.getAudioTrack();
      if (epoch !== generation || findPlayer() !== player ||
        (await player.getPlayerResponse())?.videoDetails?.videoId !== videoId || epoch !== generation || findPlayer() !== player) return;
      const original = Array.isArray(tracks) && selected ? tracks.find(isOriginal) : null;
      if (!original) {
        if (Date.now() - waitingSince >= giveUpAfterMs) markHandled(videoId, player);
        return;
      }
      if (selected.id !== original.id) {
        await player.setAudioTrack(original);
        agDebug('youtube-audio: switched to original track', videoId);
      }
      // Set at most once per video to avoid overriding later manual changes.
      if (epoch === generation) markHandled(videoId, player);
    } catch (_) {
      if (poll !== null && Date.now() - pollStarted >= giveUpAfterMs) stopPolling();
    } finally {
      busy = false;
      if (retryRequested) { retryRequested = false; schedule(); }
    }
  }

  const schedule = (delay = 350) => {
    if (timer) return;
    timer = setTimeout(() => { timer = null; run(); }, delay);
  };
  // Once the current video is resolved, page activity (the time display, comments)
  // only needs an occasional check for a video changed without a navigation event.
  const onMutation = () => schedule(lastHandledVideoId && poll === null ? 2000 : 350);
  document.addEventListener('yt-navigate-finish', () => {
    generation++;
    if (timer) { clearTimeout(timer); timer = null; }
    waitingVideoId = null;
    if (busy) retryRequested = true;
    stopPolling();
    startPolling();
    schedule();
  });
  if (document.documentElement) {
    new MutationObserver(onMutation).observe(document.documentElement,
      { childList: true, subtree: true });
  }
  // Some player updates do not produce DOM mutations. Stops once the video is resolved.
  startPolling();
  agDebug('youtube-audio: active');
  schedule();
})();
