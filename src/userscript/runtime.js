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
// A module that throws is reported and skipped; the others still run.
const agFailed = (id, error) => { try { console.warn(`[Untranslate Web __VERSION__] ${id} failed:`, error); } catch (_) { /* No console. */ } };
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
  const panel = element('div', { className: 'panel', role: 'dialog', ariaModal: 'true', ariaLabel: 'Untranslate Web settings' }, [
    element('h1', { textContent: 'Untranslate Web' }),
    element('p', { textContent: 'Version __VERSION__. Settings apply to every site after a reload. ' +
      'Experimental modules are untested on live sites: if a page misbehaves, turn them off first.' }),
    ...sections,
    agSettings.hasGM ? element('span') : element('p', { className: 'note',
      textContent: 'Your userscript manager did not grant GM_setValue, so settings cannot be saved.' }),
    element('div', { className: 'buttons' }, [reset, cancel, save]),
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
