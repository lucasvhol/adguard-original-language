/* Userscript-only runtime, inlined by build.py ahead of the modules.
   build.py defines AG_MODULES = [{ id, site, label, group, enabled }] right before this file,
   from the MODULES manifest in build.py.

   Settings are stored once for every site with GM_getValue/GM_setValue, so they
   survive updates and apply everywhere. Managers that do not grant those APIs
   fall back to the per-site localStorage keys of v0.6, which still work as
   overrides until the settings panel is saved once. */
const agSettings = (() => {
  const KEY = 'settings';
  const hasGM = typeof GM_getValue === 'function' && typeof GM_setValue === 'function';
  const local = key => { try { return localStorage.getItem(key); } catch (_) { return null; } };
  const defaults = () => Object.fromEntries(AG_MODULES.map(module => [module.id, module.enabled]));
  // v0.6 per-site switches, used only while nothing was saved with the panel.
  const legacy = () => {
    const values = defaults();
    const optional = local('agOriginalLanguage:optional') === '1';
    for (const module of AG_MODULES) {
      if (module.group === 'optional' && optional) values[module.id] = true;
      if (local('agOriginalLanguageDisabled:' + module.id) === '1') values[module.id] = false;
    }
    if (local('agOriginalLanguage:no-ai') === '1') values['google-no-ai'] = true;
    return values;
  };
  const saved = (() => {
    if (!hasGM) return null;
    try {
      const value = GM_getValue(KEY, null);
      return value && typeof value === 'object' ? value : null;
    } catch (_) { return null; }
  })();
  // Unknown ids are dropped and new modules get their default, so updates can add modules.
  const values = { ...(saved ? defaults() : legacy()), ...Object.fromEntries(
    Object.entries(saved || {}).filter(([id, on]) => id in defaults() && typeof on === 'boolean')) };
  return {
    hasGM,
    get: id => values[id] === true,
    all: () => ({ ...values }),
    defaults,
    save: next => { if (hasGM) GM_setValue(KEY, next); },
  };
})();
const enabled = id => agSettings.get(id);
// Modules whose site and setting matched on this page, and the ones that threw.
const agStarted = new Set();
const agErrors = new Map();
// A module that throws is reported and skipped; the others still run.
const agFailed = (id, error) => {
  agErrors.set(id, String(error?.message || error).slice(0, 300));
  try { console.warn(`[Untranslate Web __VERSION__] ${id} failed:`, error); } catch (_) { /* No console. */ }
};
const on = domains => domains.some(domain => location.hostname === domain || location.hostname.endsWith(`.${domain}`));

/* Cross-origin JSON for modules that need it (the experimental Google YouTube
   titles module). Always resolves, to null on any failure, so a module never
   mistakes a userscript failure for a CORS block. Lexically scoped: page
   scripts cannot reach it. */
const agUserscriptFetchJson = typeof GM_xmlhttpRequest === 'function'
  ? (url, timeoutMs) => new Promise(resolve => {
    try {
      GM_xmlhttpRequest({
        method: 'GET', url, timeout: timeoutMs, anonymous: true, responseType: 'json',
        onload: response => {
          if (response.status !== 200) return resolve(null);
          let data = response.response;
          if (typeof data === 'string') { try { data = JSON.parse(data); } catch (_) { data = null; } }
          resolve(data && typeof data === 'object' ? data : null);
        },
        onerror: () => resolve(null),
        ontimeout: () => resolve(null),
      });
    } catch (_) { resolve(null); }
  })
  : undefined;

/* Selector probes (the probes of each module in AG_MODULES, from build.py).
   A probe applies when its page pattern matches; it is "missing" when it should
   match (check, and its `when` content is on the page) but matches nothing. */
const agProbe = probe => {
  const result = { applies: false, count: 0, matches: [], missing: false, error: null };
  try {
    result.applies = !probe.page || new RegExp(probe.page).test(location.pathname + location.search);
    if (!result.applies) return result;
    result.matches = Array.from(document.querySelectorAll(probe.selector));
    result.count = result.matches.length;
    const needed = !probe.when || Boolean(document.querySelector(probe.when));
    result.missing = probe.check && needed && result.count === 0;
  } catch (error) {
    result.error = String(error?.message || error); // A selector this browser does not support.
  }
  return result;
};
// Probes of the modules that started on this page and did not throw.
const agActiveProbes = () => AG_MODULES
  .filter(module => agStarted.has(module.id) && !agErrors.has(module.id))
  .flatMap(module => module.probes.map(probe => ({ module, probe })));

/* Debug-mode selector health check: warns once per probe when a module's
   selectors match nothing on a page where they should, which is what a site
   layout change looks like. Runs a few seconds after load (pages render late)
   and after each YouTube navigation. Silent unless agOriginalLanguageDebug is set. */
(() => {
  let debug = false;
  try { debug = Boolean(localStorage.getItem('agOriginalLanguageDebug')); } catch (_) { /* Storage can be blocked. */ }
  if (!debug || window.top !== window) return;
  const delayMs = 4000;
  const warned = new Set();
  const check = () => {
    for (const { module, probe } of agActiveProbes()) {
      const key = `${module.id}:${probe.name}`;
      if (warned.has(key)) continue;
      const result = agProbe(probe);
      if (!result.missing && !result.error) continue;
      warned.add(key);
      console.warn(`[Untranslate Web __VERSION__] ${module.id}: "${probe.name}" ` +
        (result.error ? `selector is not supported here (${result.error})` : 'matched nothing on this page') +
        `. Selector: ${probe.selector}. The site's layout may have changed: ` +
        'open Settings, click "Copy diagnostics" and include the result in a bug report.');
    }
  };
  const later = () => setTimeout(check, delayMs);
  try {
    if (document.readyState === 'complete') later();
    else window.addEventListener('load', later, { once: true });
    document.addEventListener('yt-navigate-finish', later);
  } catch (_) { /* Not a full DOM. */ }
})();

/* "Copy diagnostics": a plain-text report for bug reports, built locally and
   only when asked. It holds the version, module status, the page URL with query
   values blanked (except language and layout switches such as hl, tl and udm) and
   trimmed snippets of the elements each module works on. Snippets keep only
   structural attributes (no src, aria-label or style other than display, so no avatars or account
   names), shorten long text and are capped in size. */
const agDiagnostics = (() => {
  const KEEP_PARAMS = new Set(['hl', 'gl', 'lr', 'tl', 'udm', 'tbm', 'v']);
  const KEEP_ATTRS = new Set(['id', 'class', 'role', 'jsname', 'jscontroller', 'jsaction', 'jsmodel', 'lang', 'dir',
    'hidden', 'href', 'title', 'type', 'name', 'content', 'is-active', 'aria-hidden', 'data-async-type',
    'data-attrid', 'data-dsrp', 'data-hveid', 'data-untranslate-hidden']);
  const SKIP_CONTENT = new Set(['script', 'style', 'noscript', 'svg', 'iframe', 'template', 'canvas', 'picture']);
  const VOID = new Set(['img', 'br', 'hr', 'input', 'meta', 'link', 'source', 'wbr']);
  const MAX_SNIPPET = 4000;
  const MAX_TOTAL = 60000;
  const MAX_TEXT = 160;
  const MAX_ATTR = 200;
  const MAX_DEPTH = 30;

  const cleanUrl = (href, base = location.href) => {
    let url;
    try { url = new URL(href, base); } catch (_) { return '(invalid URL)'; }
    if (!/^https?:$/.test(url.protocol)) return `${url.protocol}…`;
    // Google's /url?q=<target> redirect holds the result's address, not a search.
    const redirect = url.pathname === '/url' && /(^|\.)google\./.test(url.hostname);
    const query = [...url.searchParams].map(([key, value]) => {
      if (KEEP_PARAMS.has(key)) return `${key}=${encodeURIComponent(value)}`;
      if (redirect && (key === 'q' || key === 'url')) return `${key}=${encodeURIComponent(cleanUrl(value))}`;
      return `${key}=…`;
    });
    return `${url.origin}${url.pathname}${query.length ? `?${query.join('&')}` : ''}${url.hash ? '#…' : ''}`;
  };
  const cut = (text, max) => (text.length > max ? `${text.slice(0, max)}…` : text);
  const escapeText = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const escapeAttr = text => escapeText(text).replace(/"/g, '&quot;');

  // Reads the live DOM without cloning it: cloning YouTube's custom elements runs their constructors.
  const snippet = root => {
    let out = '';
    const walk = (node, depth) => {
      if (out.length > MAX_SNIPPET) return;
      if (node.nodeType === 3) {
        const text = node.nodeValue.replace(/\s+/g, ' ');
        if (text.trim()) out += escapeText(cut(text, MAX_TEXT));
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.localName;
      const attrs = Array.from(node.attributes || [])
        .map(attr => (attr.name === 'style'
          // Only the display declaration: it tells which of two toggles is shown.
          ? { name: 'style', value: (attr.value.match(/(?:^|;)\s*(display\s*:[^;]*)/) || [])[1]?.trim() }
          : attr))
        .filter(attr => KEEP_ATTRS.has(attr.name) || (attr.name === 'style' && attr.value))
        .map(attr => {
          const value = attr.name === 'href' ? cleanUrl(attr.value) : cut(attr.value, MAX_ATTR);
          return value === '' ? ` ${attr.name}` : ` ${attr.name}="${escapeAttr(value)}"`;
        }).join('');
      out += `<${tag}${attrs}>`;
      if (VOID.has(tag)) return;
      if (SKIP_CONTENT.has(tag)) out += '…';
      else if (depth >= MAX_DEPTH && node.firstChild) out += '…';
      else for (const child of node.childNodes) walk(child, depth + 1);
      out += `</${tag}>`;
    };
    walk(root, 0);
    return out.length > MAX_SNIPPET ? `${out.slice(0, MAX_SNIPPET)} …[cut]` : out;
  };

  const manager = () => {
    try {
      if (typeof GM_info === 'object' && GM_info) return `${GM_info.scriptHandler || 'unknown'} ${GM_info.version || ''}`.trim();
    } catch (_) { /* Not granted. */ }
    return 'unknown';
  };
  const debugOn = () => { try { return Boolean(localStorage.getItem('agOriginalLanguageDebug')); } catch (_) { return false; } };

  const report = () => {
    const settings = agSettings.all();
    const lines = [
      `Untranslate Web __VERSION__ diagnostics`,
      `Page: ${cleanUrl(location.href)}`,
      `Document: lang=${document.documentElement?.lang || '?'}, readyState=${document.readyState}, frame=${window.top === window ? 'top' : 'sub'}`,
      `Browser: ${navigator.userAgent}`,
      `Languages: ${(navigator.languages || [navigator.language]).join(', ')}`,
      `Manager: ${manager()}, saved settings: ${agSettings.hasGM ? 'yes' : 'no'}, debug: ${debugOn() ? 'on' : 'off'}`,
      `Installed: ${Object.keys(window).filter(key => key.startsWith('__ag')).sort().join(', ') || 'none'}`,
      '',
      'Modules for this site:',
    ];
    const here = AG_MODULES.filter(module => on(module.domains));
    for (const module of here) {
      const state = agErrors.has(module.id) ? `FAILED: ${agErrors.get(module.id)}`
        : agStarted.has(module.id) ? 'started' : settings[module.id] ? 'on, not started' : 'off';
      lines.push(`  ${module.id} [${module.group}]: ${state}`);
    }
    if (!here.length) lines.push('  none');
    lines.push(`Other modules: ${AG_MODULES.filter(module => !here.includes(module))
      .map(module => `${module.id}=${settings[module.id] ? 'on' : 'off'}`).join(', ')}`);

    const probed = here.flatMap(module => module.probes.map(probe => ({ module, probe, result: agProbe(probe) })))
      .filter(({ result }) => result.applies);
    lines.push('', 'Selector checks:');
    for (const { module, probe, result } of probed) {
      const verdict = result.error ? `ERROR ${result.error}` : result.missing ? 'MISSING'
        : !probe.check ? 'info' : result.count ? 'ok' : 'not expected here';
      const off = agStarted.has(module.id) ? '' : ' (module not running)';
      lines.push(`  ${module.id} / ${probe.name}: ${result.count} match(es), ${verdict}${off}`);
    }
    if (!probed.length) lines.push('  none apply to this page');

    let size = lines.join('\n').length;
    const snippets = [];
    const shown = new Map(); // element -> heading of its snippet, so one card is not copied twice
    let dropped = 0;
    for (const { module, probe, result } of probed) {
      const roots = [...new Set(result.matches.map(el => (probe.context && el.closest(probe.context)) || el))];
      roots.slice(0, probe.snippets).forEach((root, index) => {
        const heading = `${module.id} / ${probe.name} (${index + 1} of ${roots.length})`;
        const block = `--- ${heading} ---\n${shown.has(root) ? `(same element as ${shown.get(root)})` : snippet(root)}`;
        if (!shown.has(root)) shown.set(root, heading);
        if (size + block.length > MAX_TOTAL) { dropped++; return; }
        size += block.length;
        snippets.push(block);
      });
    }
    if (snippets.length) lines.push('', 'Snippets (attributes and text trimmed):', ...snippets);
    if (dropped) lines.push('', `${dropped} snippet(s) left out to keep the report under ${MAX_TOTAL} characters.`);
    return lines.join('\n') + '\n';
  };

  // Resolves to true when the text reached the clipboard.
  const copy = async text => {
    try {
      if (typeof GM_setClipboard === 'function') { GM_setClipboard(text, 'text'); return true; }
    } catch (_) { /* Fall through. */ }
    try { await navigator.clipboard.writeText(text); return true; } catch (_) { return false; }
  };
  return { report, copy, cleanUrl, snippet };
})();

/* Settings panel, opened from the userscript manager's menu. Built with DOM
   calls only (no innerHTML), because YouTube and Google enforce Trusted Types,
   inside a closed shadow root so page CSS cannot restyle it. */
const agOpenSettings = () => {
  if (document.getElementById('untranslate-web-settings')) return;
  const TAGS = { extra: 'Extra', optional: 'Optional', experimental: 'Experimental' };
  const element = (tag, props = {}, children = []) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  const host = element('div', { id: 'untranslate-web-settings' });
  const root = host.attachShadow({ mode: 'closed' });
  const css = `
    :host { all: initial; }
    .backdrop { position: fixed; inset: 0; z-index: 2147483647; background: rgb(0 0 0 / .45);
      display: flex; align-items: center; justify-content: center; font: 14px/1.4 system-ui, sans-serif; }
    .panel { background: #fff; color: #1f1f1f; border-radius: 12px; padding: 20px 24px; width: min(480px, 92vw);
      max-height: 86vh; overflow: auto; box-shadow: 0 12px 40px rgb(0 0 0 / .35); }
    h1 { font-size: 18px; margin: 0 0 4px; } h2 { font-size: 14px; margin: 16px 0 2px; }
    p { margin: 0 0 6px; color: #5f6368; font-size: 12px; }
    label { display: flex; gap: 8px; align-items: flex-start; padding: 4px 0; cursor: pointer; }
    input { margin-top: 3px; }
    .buttons { display: flex; gap: 8px; justify-content: flex-end; margin-top: 18px; flex-wrap: wrap; }
    button { font: inherit; padding: 6px 14px; border-radius: 6px; border: 1px solid #c4c7c5; background: #fff; color: inherit; cursor: pointer; }
    button.primary { background: #0b57d0; border-color: #0b57d0; color: #fff; }
    .note { margin-top: 10px; }
    .buttons button:first-child { margin-right: auto; }
    .diagnostics p { margin-top: 12px; }
    textarea { width: 100%; box-sizing: border-box; font: 11px/1.4 ui-monospace, monospace; color: inherit; background: transparent;
      border: 1px solid #c4c7c5; border-radius: 6px; padding: 6px; resize: vertical; }
    .tag { display: inline-block; margin-left: 6px; padding: 0 6px; border-radius: 999px; font-size: 11px;
      background: #e8eaed; color: #3c4043; vertical-align: 1px; }
    .tag.experimental { background: #fce8b2; color: #7a4f01; }
    @media (prefers-color-scheme: dark) {
      .panel { background: #1f1f1f; color: #e3e3e3; } p { color: #a8a8a8; }
      button { background: #2d2d2d; border-color: #5f6368; }
    }`;
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    root.adoptedStyleSheets = [sheet];
  } catch (_) {
    root.append(element('style', { textContent: css }));
  }
  const values = agSettings.all();
  const boxes = new Map();
  // One section per site, in manifest order; main modules first, then the opt-in ones.
  const rank = { main: 0, extra: 1, optional: 2, experimental: 3 };
  const sites = [...new Set(AG_MODULES.map(module => module.site))];
  const sections = sites.map(site => element('section', {}, [
    element('h2', { textContent: site }),
    ...AG_MODULES.filter(module => module.site === site)
      .sort((a, b) => rank[a.group] - rank[b.group])
      .map(module => {
        const box = element('input', { type: 'checkbox', checked: values[module.id] === true });
        boxes.set(module.id, box);
        const tag = TAGS[module.group] ? [element('span', { className: `tag ${module.group}`, textContent: TAGS[module.group] })] : [];
        return element('label', {}, [box, element('span', {}, [module.label, ...tag])]);
      }),
  ]));
  const close = () => { host.remove(); document.removeEventListener('keydown', onKey, true); };
  const onKey = event => { if (event.key === 'Escape') close(); };
  const collect = () => Object.fromEntries([...boxes].map(([id, box]) => [id, box.checked]));
  const save = element('button', { className: 'primary', textContent: 'Save and reload' });
  save.addEventListener('click', () => { agSettings.save(collect()); location.reload(); });
  const reset = element('button', { textContent: 'Defaults' });
  reset.addEventListener('click', () => {
    const defaults = agSettings.defaults();
    for (const [id, box] of boxes) box.checked = defaults[id] === true;
  });
  const cancel = element('button', { textContent: 'Cancel' });
  cancel.addEventListener('click', close);
  // The report is shown below the buttons as well, so it can be read before it is shared.
  const output = element('div', { className: 'diagnostics' });
  const diagnostics = element('button', { textContent: 'Copy diagnostics' });
  diagnostics.addEventListener('click', async () => {
    const text = agDiagnostics.report();
    const copied = await agDiagnostics.copy(text);
    const area = element('textarea', { readOnly: true, value: text, rows: 10, spellcheck: false });
    output.replaceChildren(element('p', { textContent: (copied ? 'Copied to the clipboard.' : 'Could not copy: select the text below and copy it.') +
      ' It includes text from this page, such as result titles: check it before you share it.' }), area);
    if (!copied) area.select();
    output.scrollIntoView?.({ block: 'nearest' });
  });
  const panel = element('div', { className: 'panel', role: 'dialog', ariaModal: 'true', ariaLabel: 'Untranslate Web settings' }, [
    element('h1', { textContent: 'Untranslate Web' }),
    element('p', { textContent: 'Version __VERSION__. Settings apply to every site after a reload. ' +
      'Experimental modules are untested on live sites: if a page misbehaves, turn them off first.' }),
    ...sections,
    agSettings.hasGM ? element('span') : element('p', { className: 'note',
      textContent: 'Your userscript manager did not grant GM_setValue, so settings cannot be saved.' }),
    element('div', { className: 'buttons' }, [diagnostics, reset, cancel, save]),
    output,
  ]);
  const backdrop = element('div', { className: 'backdrop' }, [panel]);
  backdrop.addEventListener('click', event => { if (event.target === backdrop) close(); });
  root.append(backdrop);
  document.addEventListener('keydown', onKey, true);
  (document.body || document.documentElement).append(host);
  save.focus();
};
// Registered in every frame would duplicate menu entries; top frame only.
if (typeof GM_registerMenuCommand === 'function' && window.top === window) {
  try { GM_registerMenuCommand('Settings', agOpenSettings); } catch (_) { /* Menu not supported. */ }
}
