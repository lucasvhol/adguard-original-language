// Behaviour tests for the compiled rules, using a real DOM from jsdom.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const { read, code } = require('./helpers.cjs');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const page = (html, url) => new JSDOM(`<!doctype html><html><body>${html}</body></html>`, { url, runScripts: 'outside-only', pretendToBeVisual: true });
const place = (el, top) => { el.getBoundingClientRect = () => ({ top, bottom: top + 20 }); };

// Runs the redirect rule against a URL and reports where it navigated.
function proxyRedirect(href, storage) {
  let redirected = null;
  const url = new URL(href);
  const location = { hostname: url.hostname, pathname: url.pathname, href, replace: value => { redirected = value; } };
  vm.runInNewContext(code.proxy(), { location, URL, ...(storage ? { sessionStorage: storage } : {}) });
  return redirected;
}

function testGooDecoding() {
  for (const [href, expected] of [
    // Hyphen rules from Google's published decoding steps.
    ['https://foo-example-com.translate.goog/', 'https://foo.example.com/'],
    ['https://foo--example-com.translate.goog/', 'https://foo-example.com/'],
    ['https://www-example-co-uk.translate.goog/a/b?x=1&_x_tr_sl=en&_x_tr_tl=pt&_x_tr_hl=pt-BR&_x_tr_pto=wapp#top', 'https://www.example.co.uk/a/b?x=1#top'],
    ['https://example-com.translate.goog/?q=a%20b&_x_tr_sl=en', 'https://example.com/?q=a%20b'],
    ['https://example-com.translate.goog/?_x_tr_sch=http&_x_tr_sl=en', 'http://example.com/'],
    ['https://0-mnchen--3ya-de.translate.goog/?_x_tr_enc=0', 'https://xn--mnchen-3ya.de/'],
    ['https://1-example-com.translate.goog/?_x_tr_enc=1', 'https://example.com/'],
    ['https://example-com.translate.goog/?_x_tr_hp=www-', 'https://www.example.com/'],
    // Cannot be decoded with confidence, so the page is left alone.
    ['https://nodots.translate.goog/', null],
    ['https://0-example-com.translate.goog/?_x_tr_enc=0', null], // Invalid punycode.
    ['https://translate-goog.translate.goog/', null],
  ]) assert.equal(proxyRedirect(href), expected, href);
}

function testKeepTranslation() {
  const translated = 'https://example-com.translate.goog/?_x_tr_sl=en';
  assert.equal(proxyRedirect(`${translated}#keep-translation`), null);
  assert.equal(proxyRedirect('https://translate.google.com/translate?u=https%3A%2F%2Fexample.com#keep-translation'), null);
  const values = new Map();
  const storage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
  assert.equal(proxyRedirect(`${translated}#keep-translation`, storage), null);
  assert.equal(proxyRedirect('https://example-com.translate.goog/next?_x_tr_sl=en', storage), null, 'Choice lasts for the tab');
}

async function testSearchGoo() {
  const proxy = 'https://example-com.translate.goog/a?_x_tr_sl=en';
  const pair = (id, original = 'https://example.com/a') =>
    '<div class="MjjYud" id="' + id + '"><div>' +
    '<div class="uIV6Ge"><a href="' + proxy + '"><h3>traduzido</h3></a></div>' +
    '<div class="uIV6Ge" style="display:none"><a href="' + original + '"><h3>original</h3></a></div>' +
    '</div><div class="VwiC3b"><span class="Pa9Ggf">traduzido</span><span class="Pa9Ggf" hidden>original</span></div>' +
    '<button class="nlNnsd">Translate</button></div>';
  const dom = page('<div id="search"><div id="rso">' + pair('organic') +
    pair('mismatch', 'https://other.org/a') +
    '<div data-hveid="ai"><div id="m-x-content"></div>' + pair('ai') + '</div>' +
    '<div role="dialog">' + pair('dialog') + '</div>' +
    '<div data-async-type="folsrch">' + pair('folsrch') + '</div>' +
    '<div class="MjjYud"><div class="uIV6Ge"><a id="fallback" href="' + proxy + '"><h3>only translated</h3></a></div></div>' +
    '</div></div><a id="lone" href="' + proxy + '">citation</a>', 'https://www.google.de/search?q=demo');
  const { document } = dom.window;
  dom.window.eval(code.search());
  await sleep(300);
  const blocks = id => document.querySelectorAll('#' + id + ' .uIV6Ge');
  assert.equal(blocks('organic')[0].style.display, 'none');
  assert.equal(blocks('organic')[1].style.display, '');
  assert.equal(document.querySelector('#organic .Pa9Ggf').style.display, 'none');
  assert.equal(document.querySelectorAll('#organic .Pa9Ggf')[1].hidden, false);
  assert.equal(document.querySelector('#organic button').style.display, '');
  for (const id of ['mismatch', 'ai', 'dialog', 'folsrch']) {
    assert.equal(blocks(id)[0].style.display, '', id);
    assert.equal(blocks(id)[1].style.display, 'none', id);
    assert.equal(blocks(id)[0].querySelector('a').href, proxy, id);
  }
  const lone = document.querySelector('#lone');
  lone.addEventListener('click', e => e.preventDefault());
  lone.click();
  assert.equal(lone.href, proxy);
  const fallback = document.querySelector('#fallback');
  fallback.addEventListener('click', e => e.preventDefault());
  fallback.click();
  assert.equal(fallback.href, 'https://example.com/a');
  document.querySelector('#organic .uIV6Ge + .uIV6Ge a').href = 'https://different.org/';
  await sleep(300);
  assert.equal(blocks('organic')[0].style.display, '');
  assert.equal(blocks('organic')[1].style.display, 'none');
  document.querySelector('#rso').insertAdjacentHTML('beforeend', pair('late'));
  await sleep(300);
  assert.equal(blocks('late')[0].style.display, 'none');
  dom.window.history.pushState({}, '', '/search?q=demo&udm=50');
  dom.window.dispatchEvent(new dom.window.PopStateEvent('popstate'));
  await sleep(300);
  assert.equal(blocks('late')[0].style.display, '');
  dom.window.close();
  const ai = page('<div id="search">' + pair('ai-mode') + '</div>', 'https://www.google.com/search?q=x&udm=50');
  ai.window.eval(code.search());
  await sleep(200);
  assert.equal(ai.window.document.querySelector('.uIV6Ge').style.display, '');
  assert.equal(ai.window.__agOriginalGoogleSearchInstalled, undefined);
  ai.window.close();
}

// Layout seen live on google.com.br in Dec 2026: both versions in the card, both
// title links to the original page, and a "Translated by Google · See original" toggle pair.
async function testSearchToggle() {
  const card = (id, label = 'Traduzido pelo Google · ', href2 = 'https://example.com/a') =>
    `<div class="MjjYud" id="${id}"><span><a href="https://example.com/a"><h3>traduzido</h3></a></span>` +
    `<span style="display:none"><a href="${href2}"><h3>original</h3></a></span>` +
    `<div class="t"><div class="on"><span>${label}</span><span jsaction="x" role="button">Ver original (English)</span></div>` +
    `<div class="off" style="display:none"><span>${label}</span><span jsaction="x" role="button">Mostrar tradução</span></div></div></div>`;
  const dom = page('<div id="search"><div id="rso">' + card('ok') + card('nolabel', 'Patrocinado · ') +
    card('mismatch', 'Traduzido pelo Google · ', 'https://other.org/') +
    '<div data-async-type="folsrch">' + card('ai') + '</div></div></div>', 'https://www.google.com.br/search?q=demo');
  const { document } = dom.window;
  const clicks = {};
  for (const button of document.querySelectorAll('[role="button"]')) {
    button.addEventListener('click', () => {
      const id = button.closest('.MjjYud').id;
      clicks[id] = (clicks[id] || 0) + 1;
      const box = button.closest('.t');
      box.querySelector('.on').style.display = 'none';
      box.querySelector('.off').style.display = '';
    });
  }
  dom.window.eval(code.search());
  await sleep(300);
  assert.deepEqual(clicks, { ok: 1 }, 'Only a verified organic translated card is toggled');
  // The user switches back to the translation: do not undo their choice.
  const box = document.querySelector('#ok .t');
  box.querySelector('.on').style.display = '';
  box.querySelector('.off').style.display = 'none';
  document.querySelector('#rso').append(document.createElement('div'));
  await sleep(300);
  assert.deepEqual(clicks, { ok: 1 });
  dom.window.close();
}

// Reddit serves its own machine translations at ?tl=<lang>, and Google indexes them
// (seen on google.com.br, Dec 2026: r/pcgaming 1qavor1 with a pt-BR title).
async function testSearchReddit() {
  const thread = 'https://www.reddit.com/r/pcgaming/comments/1qavor1/tim_sweeney/';
  const html = '<div id="search"><div id="rso">' +
    `<div class="MjjYud" id="direct"><a href="${thread}?tl=pt-br"><h3>Tim Sweeney Tenta Esclarecer</h3></a></div>` +
    `<div class="MjjYud" id="wrapped"><a href="/url?q=${encodeURIComponent(thread + '?tl=pt-br&utm=x')}&sa=U"><h3>t</h3></a></div>` +
    `<div class="MjjYud" id="other"><a href="https://example.com/?tl=pt-br"><h3>t</h3></a></div>` +
    `<div data-async-type="folsrch"><div class="MjjYud" id="ai"><a href="${thread}?tl=pt-br">cite</a></div></div>` +
    '</div></div>';
  const run = async (q, storage, body = html) => {
    const dom = page(body, 'https://www.google.com.br/search?q=' + encodeURIComponent(q) + '&start=10');
    if (storage) for (const [k, v] of storage) dom.window.sessionStorage.setItem(k, v);
    dom.window.eval(code.search());
    await sleep(200);
    const refined = JSON.parse(dom.window.sessionStorage.getItem('agOriginalRedditRefined') || '[]');
    const hrefs = Object.fromEntries([...dom.window.document.querySelectorAll('.MjjYud')].map(c => [c.id, c.querySelector('a').href]));
    dom.window.close();
    return { refined, hrefs };
  };
  const first = await run('tim sweeney grok');
  assert.deepEqual(first.refined, ['tim sweeney grok'], 'Searches again once with -inurl:?tl=');
  assert.equal(first.hrefs.direct, thread);
  assert.equal(first.hrefs.wrapped, thread + '?utm=x');
  assert.equal(first.hrefs.other, 'https://example.com/?tl=pt-br', 'Only Reddit links are touched');
  assert.equal(first.hrefs.ai, thread + '?tl=pt-br', 'AI citations are left alone');
  const again = await run('tim sweeney grok', [['agOriginalRedditRefined', JSON.stringify(first.refined)]]);
  assert.deepEqual(again.refined, ['tim sweeney grok'], 'The user removed the operator: do not add it back');
  assert.equal(again.hrefs.direct, thread, 'Links are still cleaned');
  const done = await run('tim sweeney grok -inurl:?tl=');
  assert.deepEqual(done.refined, [], 'Already refined');
  // Google linking the plain thread URL but showing Reddit's translated title.
  const only = title => '<div id="search"><div id="rso">' +
    `<div class="MjjYud" id="direct"><a href="${thread.replace('tim_sweeney', 'tim_sweeney_tries_to_clarify_grok_comments')}"><h3>${title}</h3></a></div></div></div>`;
  const plain = await run('tim sweeney csam', null, only('Tim Sweeney Tenta Esclarecer Comentários Sobre Grok ...'));
  assert.deepEqual(plain.refined, ['tim sweeney csam'], 'A title that does not match its slug is a translation');
  const english = await run('tim sweeney csam', null, only('Tim Sweeney tries to clarify Grok comments after ...'));
  assert.deepEqual(english.refined, [], 'Original titles do not trigger a new search');
  const short = await run('x', null, only('Pergunta rápida'));
  assert.deepEqual(short.refined, [], 'Too few words: no signal');
}

function titlesPage(count, url = 'https://www.youtube.com/') {
  const rows = Array.from({ length: count }, (_, i) => {
    const id = `vid${String(i).padStart(8, '0')}`;
    return `<ytd-video-renderer><a id="video-title" href="/watch?v=${id}">traduzido ${i}</a></ytd-video-renderer>`;
  });
  return page(rows.join(''), url);
}
const oembed = requests => async url => {
  const id = decodeURIComponent(url).match(/v=([\w-]{11})/)[1];
  requests.push(id);
  return { ok: true, status: 200, json: async () => ({ title: `Original ${id}` }) };
};

async function testLongFeed() {
  const dom = titlesPage(200);
  const requests = [];
  const links = [...dom.window.document.querySelectorAll('a#video-title')];
  links.forEach((link, i) => place(link, i < 190 ? -5000 : 100)); // Scrolled past 190 rows.
  dom.window.fetch = oembed(requests);
  dom.window.eval(code.titles());
  await sleep(500);
  assert.equal(links[195].textContent, 'Original vid00000195', 'Titles after row 160 must be restored');
  assert.equal(requests.length, 10, 'Only rows near the viewport are fetched');
  const before = requests.length;
  dom.window.document.body.append(dom.window.document.createElement('div'));
  await sleep(350);
  assert.equal(requests.length, before, 'Repeated scans must not refetch');
}

async function testFetchRetry() {
  const dom = titlesPage(1);
  const link = dom.window.document.querySelector('a#video-title');
  place(link, 100);
  let calls = 0;
  const realNow = dom.window.Date.now;
  let offset = 0;
  dom.window.Date.now = () => realNow() + offset;
  dom.window.fetch = async () => {
    calls++;
    if (calls === 1) return { ok: false, status: 429 };
    return { ok: true, status: 200, json: async () => ({ title: 'Recovered' }) };
  };
  dom.window.eval(code.titles());
  await sleep(300);
  assert.equal(calls, 1);
  dom.window.document.body.append(dom.window.document.createElement('div'));
  await sleep(300);
  assert.equal(calls, 1, 'Backoff must hold back the retry');
  offset = 60000;
  // A relevant title change must wake the observer, unlike unrelated DOM additions.
  link.firstChild.nodeValue = 'Título atualizado';
  await sleep(600);
  assert.equal(calls, 2);
  assert.equal(link.textContent, 'Recovered', 'A temporary failure must not be permanent');
}

async function testTitleStructurePreserved() {
  const dom = page(`<ytd-rich-grid-media>
    <a id="video-title-link" href="/watch?v=abcdefghijk">
      <yt-formatted-string><span class="yt-core-attributed-string">
        <span role="text" id="nested-title">Título traduzido</span>
      </span></yt-formatted-string><span id="badge">BADGE</span>
    </a>
  </ytd-rich-grid-media>
  <ytd-video-renderer><a id="video-title" href="/watch?v=zzzzzzzzzzz">
    <yt-formatted-string><span id="part1">Título</span><span id="part2"> traduzido</span></yt-formatted-string>
  </a></ytd-video-renderer>
  <div id="unrelated"></div>`, 'https://www.youtube.com/');
  const { document } = dom.window;
  const link = document.querySelector('#video-title-link');
  const nested = document.querySelector('#nested-title');
  const badge = document.querySelector('#badge');
  const complex = document.querySelector('ytd-video-renderer yt-formatted-string');
  const parts = Array.from(complex.children);
  place(link, 100);
  place(document.querySelector('ytd-video-renderer a'), 100);
  let clicks = 0;
  nested.addEventListener('click', () => clicks++);
  dom.window.fetch = oembed([]);
  dom.window.eval(code.titles());
  await sleep(450);
  assert.equal(nested.textContent, 'Original abcdefghijk');
  assert.equal(document.querySelector('#nested-title'), nested, 'Original element must survive');
  assert.equal(document.querySelector('#badge'), badge, 'Badge must survive');
  assert.equal(badge.textContent, 'BADGE');
  nested.click();
  assert.equal(clicks, 1, 'Existing event handlers must survive');
  assert.equal(complex.textContent.trim(), 'Título traduzido', 'Multi-span titles must be left intact');
  assert.equal(complex.children[0], parts[0]);
  assert.equal(complex.children[1], parts[1]);
}

async function testTitleRerenderAndReusedLink() {
  const dom = page(`<ytd-video-renderer>
    <a id="video-title" href="/watch?v=abcdefghijk">
      <yt-formatted-string><span id="leaf">Traduzido</span></yt-formatted-string>
    </a>
  </ytd-video-renderer>`, 'https://www.youtube.com/');
  const { document } = dom.window;
  const link = document.querySelector('a#video-title');
  const leaf = document.querySelector('#leaf');
  place(link, 100);
  const requests = [];
  dom.window.fetch = oembed(requests);
  dom.window.eval(code.titles());
  await sleep(450);
  assert.equal(leaf.textContent, 'Original abcdefghijk');
  link.href = '/watch?v=zzzzzzzzzzz'; // YouTube recycles feed components.
  leaf.firstChild.nodeValue = 'Outro título traduzido';
  await sleep(500);
  assert.equal(leaf.textContent, 'Original zzzzzzzzzzz');
  assert.deepEqual(requests, ['abcdefghijk', 'zzzzzzzzzzz']);
  assert.equal(document.querySelector('#leaf'), leaf);
}

async function testTitlesExtras() {
  const dom = page(`<div class="ytp-title"><a class="ytp-title-link" href="https://www.youtube.com/watch?v=abcdefghijk">traduzido</a></div>
    <a class="ytp-videowall-still" href="/watch?v=zzzzzzzzzzz"><span class="ytp-videowall-still-info-title">traduzido</span></a>`, 'https://www.youtube.com/watch?v=abcdefghijk');
  dom.window.document.title = '(3) traduzido - YouTube';
  dom.window.fetch = oembed([]);
  dom.window.eval(code.titles());
  await sleep(600);
  const { document } = dom.window;
  assert.equal(document.title, '(3) Original abcdefghijk - YouTube', 'Unread count prefix is kept');
  assert.equal(document.querySelector('.ytp-title-link').textContent, 'Original abcdefghijk');
  assert.equal(document.querySelector('.ytp-videowall-still-info-title').textContent, 'Original zzzzzzzzzzz');
}

async function testShortsShelfTitle() {
  const dom = page(`<ytm-shorts-lockup-view-model><h3><a class="shortsLockupViewModelHostOutsideMetadataEndpoint" href="/shorts/shortsid000"><span class="ytAttributedStringHost">traduzido</span></a></h3></ytm-shorts-lockup-view-model>`, 'https://www.youtube.com/');
  dom.window.fetch = oembed([]);
  dom.window.eval(code.titles());
  await sleep(500);
  const span = dom.window.document.querySelector('.ytAttributedStringHost');
  assert.equal(span.textContent, 'Original shortsid000', 'Shorts shelf titles are restored');
  assert.ok(span.isConnected, 'The attributed string element is kept');
  dom.window.close();
}

async function testTitlesPersistentCache() {
  const now = Date.now();
  const dom = titlesPage(0);
  const { window } = dom;
  window.localStorage.setItem('agOriginalTitles', JSON.stringify({
    abcdefghijk: ['Stored original', now - 1000],
    zzzzzzzzzzz: ['Expired original', now - 8 * 86400000],
  }));
  const requests = [];
  window.fetch = oembed(requests);
  window.eval(code.titles());
  const row = window.document.createElement('ytd-video-renderer');
  row.innerHTML = '<a id="video-title" href="/watch?v=abcdefghijk">Título traduzido</a>';
  window.document.body.append(row);
  await Promise.resolve(); // Observer callbacks run as microtasks, before the next paint.
  const link = row.querySelector('a');
  assert.equal(link.textContent, 'Stored original', 'Stored titles apply before paint');
  assert.equal(link.hasAttribute('data-ag-original-pending'), false);
  const expired = window.document.createElement('ytd-video-renderer');
  expired.innerHTML = '<a id="video-title" href="/watch?v=zzzzzzzzzzz">Outro traduzido</a>';
  window.document.body.append(expired);
  await Promise.resolve();
  const pendingLink = expired.querySelector('a');
  assert.equal(pendingLink.hasAttribute('data-ag-original-pending'), true, 'Unknown titles stay hidden until known');
  place(pendingLink, 100);
  await sleep(300);
  assert.deepEqual(requests, ['zzzzzzzzzzz'], 'Expired entries are fetched again, stored ones are not');
  assert.equal(pendingLink.textContent, 'Original zzzzzzzzzzz');
  assert.equal(pendingLink.hasAttribute('data-ag-original-pending'), false, 'Revealed once restored');
  window.dispatchEvent(new window.Event('pagehide'));
  const saved = JSON.parse(window.localStorage.getItem('agOriginalTitles'));
  assert.equal(saved.zzzzzzzzzzz[0], 'Original zzzzzzzzzzz');
  assert.equal(saved.abcdefghijk[0], 'Stored original');
  dom.window.close();
}

async function testTitlesPendingTimeout() {
  const dom = titlesPage(1);
  const link = dom.window.document.querySelector('a#video-title');
  place(link, 100);
  let calls = 0;
  dom.window.fetch = async () => { calls++; return { ok: false, status: 503 }; };
  dom.window.eval(code.titles());
  link.firstChild.nodeValue = 'traduzido de novo';
  await Promise.resolve();
  assert.equal(link.hasAttribute('data-ag-original-pending'), true);
  await sleep(1300);
  assert.equal(link.hasAttribute('data-ag-original-pending'), false, 'Never hidden for long');
  assert.equal(link.textContent, 'traduzido de novo');
  assert.ok(calls >= 1);
  dom.window.dispatchEvent(new dom.window.Event('pagehide'));
  assert.equal(dom.window.localStorage.getItem('agOriginalTitles'), null, 'Temporary failures are not stored');
  dom.window.close();
}

async function audioRun({ tracks, selector = '#movie_player', pathname = '/watch', advance = 0 }) {
  let interval;
  let cleared = 0;
  let time = 1000;
  let reads = 0;
  const player = {
    getPlayerResponse: () => ({ videoDetails: { videoId: 'abcdefghijk' } }),
    getAvailableAudioTracks: () => { reads++; return tracks; },
    getAudioTrack: () => tracks[0],
    setAudioTrack: track => { player.chosen = track; },
  };
  const context = { window: {}, atob, location: { hostname: 'www.youtube.com', pathname },
    document: { querySelector: s => s === selector ? player : null, addEventListener() {}, documentElement: {} },
    Date: { now: () => time }, MutationObserver: class { observe() {} }, setTimeout: () => 1,
    setInterval: fn => { interval = fn; return 1; }, clearInterval: () => { cleared++; } };
  vm.runInNewContext(code.audio(), context);
  await interval();
  time += advance;
  await interval();
  return { player, cleared, reads, tick: interval };
}

async function testAudioShorts() {
  const dubbed = { id: 'd', display: { name: 'Português' } };
  const original = { id: 'o', display: { name: 'English (Original)' } };
  const { player, cleared } = await audioRun({ tracks: [dubbed, original], selector: '#shorts-player', pathname: '/shorts/abcdefghijk' });
  assert.equal(player.chosen, original, 'Shorts player must be handled');
  assert.equal(cleared, 1, 'Polling stops once resolved');
}

async function testAudioGivesUp() {
  const run = await audioRun({ tracks: [{ id: 'x', display: { name: 'English' } }], advance: 20000 });
  assert.equal(run.cleared, 1, 'Polling stops for a video with no original track');
  const reads = run.reads;
  await run.tick();
  assert.equal(run.reads, reads, 'No more work after giving up');
  const early = await audioRun({ tracks: [{ id: 'x', display: { name: 'English' } }], advance: 1000 });
  assert.equal(early.cleared, 0, 'Tracks that load late still get a chance');
}

async function testAudioNoPlayer() {
  let tick, cleared = 0, now = 0;
  const ctx = { window: {}, location: { hostname: 'www.youtube.com', pathname: '/' },
    document: { querySelector: () => null, addEventListener() {}, documentElement: {} },
    Date: { now: () => now }, MutationObserver: class { observe() {} }, setTimeout: () => 1,
    setInterval: fn => { tick = fn; return 1; }, clearInterval: () => { cleared++; } };
  vm.runInNewContext(code.audio(), ctx);
  await tick();
  now = 16000;
  await tick();
  assert.equal(cleared, 1, 'Polling must end even when a player never appears');
}

async function testAudioNavigationRace() {
  let tick, navigate, resolveTracks, switched = 0;
  let video = 'abcdefghijk';
  const original = { id: 'o', display: { name: 'Original' } };
  const dubbed = { id: 'd', display: { name: 'Português' } };
  const player = { getPlayerResponse: () => ({ videoDetails: { videoId: video } }),
    getAvailableAudioTracks: () => new Promise(resolve => { resolveTracks = resolve; }),
    getAudioTrack: () => dubbed, setAudioTrack: () => { switched++; } };
  const ctx = { window: {}, location: { hostname: 'www.youtube.com', pathname: '/watch' },
    document: { querySelector: () => player, documentElement: {},
      addEventListener: (event, fn) => { if (event === 'yt-navigate-finish') navigate = fn; } },
    MutationObserver: class { observe() {} }, setTimeout: () => 1,
    setInterval: fn => { tick = fn; return 1; }, clearInterval() {}, atob };
  vm.runInNewContext(code.audio(), ctx);
  const pending = tick();
  await sleep(0);
  video = 'zzzzzzzzzzz';
  navigate();
  resolveTracks([dubbed, original]);
  await pending;
  assert.equal(switched, 0, 'Stale audio response must not change the next video');
}

function testAudioSkipsStudio() {
  const window = {};
  vm.runInNewContext(code.audio(), { window, location: { hostname: 'studio.youtube.com' } });
  assert.equal(window.__agOriginalAudioInstalled, undefined);
}

async function testDetails() {
  const dom = page(`<div id="movie_player"></div>
    <ytd-watch-metadata><ytd-video-owner-renderer><ytd-channel-name><a href="/@x">Canal traduzido</a></ytd-channel-name></ytd-video-owner-renderer></ytd-watch-metadata>
    <div id="description-inline-expander"><yt-attributed-string>Descrição traduzida</yt-attributed-string></div>`, 'https://www.youtube.com/watch?v=abcdefghijk');
  const { document } = dom.window;
  const player = document.querySelector('#movie_player');
  const seeks = [];
  player.seekTo = seconds => seeks.push(seconds);
  player.getPlayerResponse = () => ({ videoDetails: { videoId: 'abcdefghijk', author: 'Real Channel',
    shortDescription: 'Original text <b>bold</b>\nSee https://example.com/a at 1:05 now' } });
  dom.window.eval(code.details());
  await sleep(600);
  const description = document.querySelector('yt-attributed-string');
  assert.ok(description.textContent.startsWith('Original text <b>bold</b>'));
  assert.equal(description.querySelector('b'), null, 'Description text is never parsed as HTML');
  const [url, stamp] = description.querySelectorAll('a');
  assert.equal(url.href, 'https://example.com/a');
  assert.equal(url.rel, 'noopener noreferrer');
  stamp.click();
  assert.deepEqual(seeks, [65], 'Timestamps stay clickable');
  assert.equal(document.querySelector('ytd-channel-name a').textContent, 'Real Channel');

  // An untranslated description keeps YouTube's own links.
  const same = page(`<div id="movie_player"></div><div id="description-inline-expander"><yt-attributed-string><a href="/hashtag/x">Same text here</a></yt-attributed-string></div>`, 'https://www.youtube.com/watch?v=abcdefghijk');
  same.window.document.querySelector('#movie_player').getPlayerResponse = () => ({ videoDetails: { videoId: 'abcdefghijk', shortDescription: 'Same text here' } });
  same.window.eval(code.details());
  await sleep(600);
  assert.equal(same.window.document.querySelector('yt-attributed-string a').getAttribute('href'), '/hashtag/x');
}

async function testSocialLongFeed() {
  const posts = Array.from({ length: 1500 }, (_, i) => `<div class="feed-shared-update-v2"><button>Curtir ${i}</button><button class="o">${i === 1499 ? 'Ver original' : 'Comentar'}</button></div>`);
  const dom = page(`<main>${posts.join('')}</main>`, 'https://www.linkedin.com/feed/');
  const { document } = dom.window;
  const all = [...document.querySelectorAll('.feed-shared-update-v2')];
  all.forEach((post, i) => { place(post, i < 1490 ? -9000 : 100); post.querySelectorAll('button').forEach(b => place(b, i < 1490 ? -9000 : 100)); });
  let clicks = 0;
  all[1499].querySelector('.o').addEventListener('click', () => clicks++);
  dom.window.eval(code.social());
  await sleep(400);
  assert.equal(clicks, 1, 'Posts deep in a long feed must be reached');
}

async function testSocialNoNavigation() {
  const dom = page(`<article data-testid="tweet">
    <a id="link" role="button" href="/somewhere">Show original</a>
    <button id="ok">Mostrar O  Original</button>
    <button id="label" aria-label="Voir l’original">x</button>
    <button id="other">Show originality</button>
  </article>`, 'https://mobile.x.com/home');
  const { document } = dom.window;
  const clicks = [];
  for (const el of document.querySelectorAll('a,button')) el.addEventListener('click', event => { event.preventDefault(); clicks.push(el.id); });
  dom.window.eval(code.social());
  await sleep(400);
  assert.deepEqual(clicks.sort(), ['label', 'ok']);
}

async function testSocialUnrelatedControls() {
  const dom = page('<main><button id="unrelated">Show original</button></main>', 'https://x.com/home');
  let clicks = 0;
  dom.window.document.querySelector('button').addEventListener('click', () => clicks++);
  dom.window.eval(code.social());
  await sleep(400);
  assert.equal(clicks, 0, 'Unrecognized page regions must not be clicked');
  dom.window.close();
}

function testRedditLanding() {
  let redirected = null;
  const location = { href: 'https://www.reddit.com/r/a/?tl=pt-br&x=1', replace: value => { redirected = value; } };
  vm.runInNewContext(code.reddit(), { window: {}, location, URL });
  assert.equal(redirected, 'https://www.reddit.com/r/a/?x=1');
}

function testRedditInSite() {
  const dom = page('<a id="l" href="/r/a/?tl=pt-br"><span id="inner">post</span></a>', 'https://www.reddit.com/');
  const { window } = dom;
  window.eval(code.reddit());
  const link = window.document.querySelector('#l');
  link.addEventListener('click', event => event.preventDefault());
  window.document.querySelector('#inner').click();
  assert.equal(link.href, 'https://www.reddit.com/r/a/');
  window.history.pushState({}, '', '/r/b/?tl=de&keep=1');
  assert.equal(window.location.href, 'https://www.reddit.com/r/b/?keep=1');
  const external = window.document.createElement('a');
  external.href = 'https://example.com/?tl=en';
  external.addEventListener('click', e => e.preventDefault());
  window.document.body.append(external);
  external.click();
  assert.equal(external.href, 'https://example.com/?tl=en');
  window.history.pushState({}, '', '/r/c/');
  assert.equal(window.location.href, 'https://www.reddit.com/r/c/');
}

function testRedditLoopGuard() {
  const store = new Map();
  const sessionStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  let redirects = 0;
  const run = () => vm.runInNewContext(code.reddit(), { window: {}, URL, JSON, Date, sessionStorage,
    location: { href: 'https://www.reddit.com/r/a/?tl=pt-br', replace: () => { redirects++; } },
    document: { addEventListener() {} }, history: { pushState() {}, replaceState() {} } });
  run();
  run(); // Reddit sent tl back right after our redirect.
  assert.equal(redirects, 1, 'A tl that comes back immediately must not cause a reload loop');
}

function testMicrosoftLearn() {
  const run = (url, type, store = new Map()) => {
    let redirected = null;
    const u = new URL(url);
    const meta = type === null ? null : { content: type };
    vm.runInNewContext(code.learn(), { window: {}, URL,
      location: { hostname: u.hostname, pathname: u.pathname, search: u.search, hash: u.hash, origin: u.origin, replace: v => { redirected = v; } },
      document: { readyState: 'complete', querySelector: s => s === 'meta[name="ms.translationtype"]' ? meta : null, addEventListener() {} },
      sessionStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } });
    return redirected;
  };
  assert.equal(run('https://learn.microsoft.com/pt-br/azure/storage/blobs/intro?tabs=a#x', 'MT'),
    'https://learn.microsoft.com/en-us/azure/storage/blobs/intro?tabs=a#x');
  assert.equal(run('https://learn.microsoft.com/zh-hant/dotnet/', 'MT'), 'https://learn.microsoft.com/en-us/dotnet/');
  assert.equal(run('https://learn.microsoft.com/pt-br/azure/', 'HT'), null, 'Human translations stay');
  assert.equal(run('https://learn.microsoft.com/pt-br/azure/', null), null, 'Unmarked pages stay');
  assert.equal(run('https://learn.microsoft.com/en-us/azure/', 'MT'), null);
  const store = new Map();
  assert.equal(run('https://learn.microsoft.com/pt-br/azure/#keep-translation', 'MT', store), null);
  assert.equal(run('https://learn.microsoft.com/pt-br/other/', 'MT', store), null, 'The choice is kept in the tab');
}

function testDebugIsOptIn() {
  const logs = [];
  const run = storage => {
    const window = {};
    vm.runInNewContext(code.proxy(), { console: { debug: (...args) => logs.push(args) }, URL, localStorage: storage, window,
      location: { hostname: 'translate.google.com', pathname: '/translate', href: 'https://translate.google.com/translate?u=https%3A%2F%2Fexample.com', replace() {} } });
  };
  run({ getItem: () => null });
  assert.equal(logs.length, 0, 'Silent by default');
  run({ getItem: () => '1' });
  assert.equal(logs.length, 1);
  assert.match(logs[0][0], /Original Language \d+\.\d+\.\d+/);
}

function userscriptRun(hostname, enableOptional = false, disabled = null) {
  let source = read('original-language.user.js');
  if (enableOptional) source = source.replace('const ENABLE_OPTIONAL = false', 'const ENABLE_OPTIONAL = true');
  const window = { addEventListener() {} };
  const url = `https://${hostname}/search?q=x`;
  vm.runInNewContext(source, { window, URL, localStorage: { getItem: key => key === 'agOriginalLanguageDisabled:' + disabled ? '1' : null }, location: { hostname, pathname: '/search', href: url, replace() {} },
    document: { readyState: 'complete', addEventListener() {}, querySelectorAll: () => [], querySelector: () => null },
    history: {}, addEventListener() {}, setTimeout() {}, setInterval() {}, clearInterval() {}, MutationObserver: class { observe() {} } });
  return Object.keys(window).filter(key => key.startsWith('__ag')).sort();
}

function testUserscript() {
  const source = read('original-language.user.js');
  assert.match(source, /@grant\s+none/);
  assert.match(source, /@match\s+\*:\/\/www\.google\.com\.br\/\*/);
  assert.match(source, /@match\s+\*:\/\/\*\.translate\.goog\/\*/);
  assert.ok(source.includes(`@version      ${read('original-language-adguard.txt').match(/! Version: (.+)/)[1]}`));
  assert.deepEqual(userscriptRun('www.google.de'), ['__agOriginalGoogleSearchInstalled']);
  assert.deepEqual(userscriptRun('www.google.de', false, 'google-search'), []);
  assert.deepEqual(userscriptRun('www.youtube.com', false, 'youtube-audio'), ['__agOriginalTitlesInstalled']);
  assert.deepEqual(userscriptRun('www.reddit.com'), ['__agOriginalRedditInstalled']);
  assert.deepEqual(userscriptRun('example.com'), []);
  assert.deepEqual(userscriptRun('x.com'), [], 'Optional modules are off by default');
  assert.deepEqual(userscriptRun('x.com', true), ['__agSocialOriginalsInstalled']);
  assert.deepEqual(userscriptRun('www.youtube.com'), ['__agOriginalAudioInstalled', '__agOriginalTitlesInstalled']);
}

function testNoAiVariant() {
  const rules = file => read(file).split('\n').filter(line => line && !line.startsWith('!'));
  const withAi = rules('original-language-adguard.txt');
  const noAi = rules('original-language-no-ai-adguard.txt');
  const aiOnly = rules('google-no-ai.txt');
  assert.ok(aiOnly.length > 0 && aiOnly.every(rule => rule.includes('##') && !rule.includes('#%#')), 'AI rules are cosmetic only');
  assert.deepEqual(noAi, [...withAi, ...aiOnly], 'No-AI variant is the main filter plus the AI rules');
  assert.ok(!withAi.some(rule => rule.includes('folsrch') && rule.includes('##')), 'Main filter keeps Google AI visible');
  // The selectors must hide the AI Overview wrapper and AI Mode links, and nothing organic.
  const dom = page('<div id="wrap" jscontroller="a"><div jscontroller="b"><div><div data-async-type="folsrch">AI</div></div></div></div>' +
    '<div role="listitem" id="aimode"><a href="/search?q=x&udm=50">AI Mode</a></div>' +
    '<div role="listitem" id="images"><a href="/search?q=x&udm=2">Images</a></div>' +
    '<div id="rso"><div class="MjjYud" data-hveid="x"><a href="https://example.com/"><h3>organic</h3></a></div></div>', 'https://www.google.com/search?q=x');
  const selectors = aiOnly.map(rule => rule.split('##')[1]);
  const hidden = new Set(selectors.flatMap(sel => [...dom.window.document.querySelectorAll(sel)]));
  const { document } = dom.window;
  assert.ok(hidden.has(document.querySelector('#wrap')));
  assert.ok(hidden.has(document.querySelector('#aimode')));
  assert.ok(!hidden.has(document.querySelector('#images')));
  assert.ok(![...hidden].some(el => el.closest('#rso')), 'Organic results are never hidden');
  dom.window.close();
}

function testModularFilters() {
  const main = read('original-language-adguard.txt').split('\n');
  for (const file of ['google-search.txt', 'google-translate.txt', 'reddit.txt', 'youtube-titles.txt', 'youtube-audio.txt']) {
    const rules = read(file).split('\n').filter(line => line && !line.startsWith('!'));
    assert.ok(rules.length > 0);
    for (const rule of rules) assert.ok(main.includes(rule), file + ' must reuse the main rule exactly');
  }
}

async function main() {
  testGooDecoding();
  testKeepTranslation();
  await testSearchGoo();
  await testSearchToggle();
  await testSearchReddit();
  await testLongFeed();
  await testFetchRetry();
  await testTitlesExtras();
  await testShortsShelfTitle();
  await testTitleStructurePreserved();
  await testTitleRerenderAndReusedLink();
  await testTitlesPersistentCache();
  await testTitlesPendingTimeout();
  await testAudioShorts();
  await testAudioGivesUp();
  await testAudioNoPlayer();
  await testAudioNavigationRace();
  testAudioSkipsStudio();
  await testDetails();
  await testSocialLongFeed();
  await testSocialNoNavigation();
  await testSocialUnrelatedControls();
  testRedditLanding();
  testRedditInSite();
  testRedditLoopGuard();
  testMicrosoftLearn();
  testDebugIsOptIn();
  testUserscript();
  testModularFilters();
  testNoAiVariant();
  console.log('PASS: translate.goog, Reddit on Google, bypass, long feeds, retries, Shorts audio, details, social, Reddit, Microsoft Learn, debug, userscript');
}
main().catch(err => { console.error(err); process.exitCode = 1; });
