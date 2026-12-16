"""Build the AdGuard filter lists and the userscript from the reviewed JavaScript sources.

    python build.py           write the generated files
    python build.py --check   fail if the generated files are out of date

Layout:
    src/        readable JavaScript sources (src/lib/ holds shared @include helpers)
    filters/    generated lists and userscript, the files people subscribe to
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import json
import re
import sys

ROOT = Path(__file__).parent
SRC = ROOT / 'src'
OUT = ROOT / 'filters'
VERSION = '0.7.0'
REPO = 'https://github.com/lucasvhol/adguard-original-language'
RAW = 'https://raw.githubusercontent.com/lucasvhol/adguard-original-language/main'
RAW_FILTERS = f'{RAW}/filters'

# Subscription URLs are permanent: raw.githubusercontent.com cannot redirect and AdGuard
# ignores list-level redirect headers. Renaming or moving an output breaks every
# existing subscription unless a copy keeps being generated at the old path.

# From https://www.google.com/supported_domains. Listed explicitly because AdGuard
# does not support TLD wildcards (www.google.*) in every MV3 context.
GOOGLE_TLDS = '''
ad ae al am as at az ba be bf bg bi bj bs bt by ca cat cd cf cg ch ci cl cm cn
co.ao co.bw co.ck co.cr co.id co.il co.in co.jp co.ke co.kr co.ls co.ma co.mz
co.nz co.th co.tz co.ug co.uk co.uz co.ve co.vi co.za co.zm co.zw com com.af
com.ag com.ar com.au com.bd com.bh com.bn com.bo com.br com.bz com.co com.cu
com.cy com.do com.ec com.eg com.et com.fj com.gh com.gi com.gt com.hk com.jm
com.kh com.kw com.lb com.ly com.mm com.mt com.mx com.my com.na com.ng com.ni
com.np com.om com.pa com.pe com.pg com.ph com.pk com.pr com.py com.qa com.sa
com.sb com.sg com.sl com.sv com.tj com.tr com.tw com.ua com.uy com.vc com.vn
cv cz de dj dk dm dz ee es fi fm fr ga ge gg gl gm gr gy hn hr ht hu ie im iq
is it je jo kg ki kz la li lk lt lu lv md me mg mk ml mn mu mv mw ne nl no nr
nu pl pn ps pt ro rs ru rw sc se sh si sk sm sn so sr st td tg tl tm tn to tt
vu ws
'''.split()
GOOGLE_DOMAINS = [f'www.google.{tld}' for tld in GOOGLE_TLDS]

# Google AI Overview and AI Mode entry points, hidden only by the "no AI" variant.
# Verified on google.com.br in Dec 2026. folsrch is the async AI Overview block;
# its wrapper also holds the "AI Overview" heading. Selectors avoid Google's
# obfuscated class names where possible.
GOOGLE_AI_SELECTORS = [
    'div[jscontroller]:has(> div[jscontroller] > div > [data-async-type="folsrch"])',
    '[data-async-type="folsrch"]',
    '#m-x-content',
    'a[href*="udm=50"]',
    '[role="listitem"]:has(a[href*="udm=50"]):not(:has(a:not([href*="udm=50"])))',
]

REDDIT = ['reddit.com']
LEARN = ['learn.microsoft.com']
PROXIES = ['translate.google.com', 'translate.goog']
YOUTUBE_WWW = ['www.youtube.com']
YOUTUBE_ALL = ['youtube.com', 'youtube-nocookie.com']
SOCIAL = ['x.com', 'twitter.com', 'linkedin.com', 'facebook.com',
          'instagram.com', 'threads.net', 'threads.com']
YOUTUBE_EXPERIMENTAL = ['www.youtube.com', 'm.youtube.com']
EXPERIMENTAL_SRC = ROOT / 'experimental' / 'src'


@dataclass(frozen=True)
class Module:
    """One feature, declared once. Every target (AdGuard lists, userscript, uBO list) is built from this.

    group decides where it ships and whether the userscript enables it by default:
      main          on by default; in the main AdGuard lists
      extra         off by default; a separate opt-in (e.g. hiding Google AI)
      optional      off by default; optional-social-originals.txt
      experimental  off by default; experimental/ add-on list
    """
    id: str
    site: str                      # section of the userscript settings panel
    label: str                     # one line in the settings panel
    group: str
    domains: tuple[str, ...]
    source: str | Path | None = None   # JavaScript: name in src/, or a Path
    css: tuple[str, ...] = ()          # cosmetic selectors, hidden with display: none
    network: tuple[str, ...] = ()      # network rules, valid in AdGuard and uBlock Origin
    subscription: tuple[str, str, str] | None = None  # own AdGuard list: (filename, title, description)
    note: str = ''                     # comment above the rule in the experimental list

    @property
    def default(self) -> bool:
        return self.group == 'main'

    def script_rule(self) -> str:
        return rule(list(self.domains), self.source)

    def cosmetic_rules(self) -> list[str]:
        return [f"{','.join(self.domains)}##{selector}" for selector in self.css]


MODULES = [
    Module('reddit-links', 'Reddit', 'Remove translation parameters (?tl=) from Reddit links', 'main', tuple(REDDIT),
           'reddit-links.js', network=('||reddit.com^$removeparam=tl',),
           subscription=('reddit.txt', 'Reddit', 'Remove Reddit translation URL parameters.')),
    Module('google-search', 'Google Search', 'Switch translated results back to the original; restore Reddit titles', 'main',
           tuple(GOOGLE_DOMAINS), 'google-search.js',
           subscription=('google-search.txt', 'Google Search', 'Restore verified organic search results; preserve AI features.')),
    Module('google-proxy', 'Google Translate', 'Leave translate.goog proxy pages for the original site', 'main', tuple(PROXIES),
           'google-proxy.js',
           subscription=('google-translate.txt', 'Google Translate', 'Bypass full-page translation proxies.')),
    Module('microsoft-learn', 'Microsoft Learn', 'Open the original English page instead of machine-translated docs', 'main',
           tuple(LEARN), 'microsoft-learn.js',
           subscription=('microsoft-learn.txt', 'Microsoft Learn', 'Open the original English page instead of machine-translated docs.')),
    Module('youtube-titles', 'YouTube', 'Original video titles', 'main', tuple(YOUTUBE_WWW), 'youtube-titles.js',
           subscription=('youtube-titles.txt', 'YouTube Titles', 'Prefer original video titles.')),
    Module('youtube-audio', 'YouTube', 'Original audio track instead of AI dubbing', 'main', tuple(YOUTUBE_ALL), 'youtube-audio.js',
           subscription=('youtube-audio.txt', 'YouTube Audio', 'Prefer original audio tracks.')),
    Module('social-originals', 'Social sites', 'Click "Show original" on X, LinkedIn, Facebook, Instagram and Threads', 'optional',
           tuple(SOCIAL), 'social-originals.js'),
    Module('youtube-details', 'YouTube', 'Original descriptions and channel names', 'optional', tuple(YOUTUBE_WWW),
           'youtube-details.js'),
    Module('google-no-ai', 'Google Search', 'Hide AI Overviews and AI Mode', 'extra', tuple(GOOGLE_DOMAINS),
           css=tuple(GOOGLE_AI_SELECTORS)),
    Module('youtube-thumbnails', 'YouTube', 'Original thumbnails instead of translated ones', 'experimental',
           tuple(YOUTUBE_EXPERIMENTAL), EXPERIMENTAL_SRC / 'youtube-thumbnails.js',
           note='YouTube: replace translated thumbnails with the original (idea: YouG-o/YouTube-No-Translation).'),
    Module('youtube-captions', 'YouTube', 'Turn off automatic caption translation', 'experimental', ('www.youtube.com',),
           EXPERIMENTAL_SRC / 'youtube-captions.js',
           note='YouTube: turn off automatic caption translation once per video (idea: YouG-o/YouTube-No-Translation).'),
    Module('google-scroll-guard', 'Google Search', 'Keep the scroll position while results switch to the original', 'experimental',
           tuple(GOOGLE_DOMAINS), EXPERIMENTAL_SRC / 'google-scroll-guard.js',
           note='Google Search: keep the scroll position while the main filter clicks "See original" (idea: lnoss/no-google-search-translation #44).'),
    Module('google-youtube-titles', 'Google Search', 'Original titles of YouTube videos in results', 'experimental',
           tuple(GOOGLE_DOMAINS), EXPERIMENTAL_SRC / 'google-youtube-titles.js',
           note='Google Search: original titles for YouTube results via oEmbed; switches itself off if blocked (idea: lnoss/no-google-search-translation).'),
]
MODULE = {module.id: module for module in MODULES}
assert len(MODULE) == len(MODULES), 'Duplicate module id'
assert all(m.group in {'main', 'extra', 'optional', 'experimental'} for m in MODULES)


def expand(source: str) -> str:
    """Replace /* @include path */ markers with that file's contents (paths relative to src/)."""
    return re.sub(r'/\*\s*@include\s+(\S+)\s*\*/',
                  lambda match: (SRC / match.group(1)).read_text(encoding='utf-8'),
                  source)


def source_path(source: str | Path) -> Path:
    """A bare name is a module in src/; a Path is used as given (experimental modules)."""
    return source if isinstance(source, Path) else SRC / source


def compile_code(source: str | Path) -> str:
    """Return a source file as one line, which is what a filter rule requires."""
    source = expand(source_path(source).read_text(encoding='utf-8'))
    source = re.sub(r'/\*.*?\*/', '', source, flags=re.S)
    code = ' '.join(
        re.sub(r'\s+//.*$', '', line).strip()
        for line in source.splitlines()
        if not line.lstrip().startswith('//') and line.strip()
    )
    return code.replace('__VERSION__', VERSION)


def rule(domains: list[str], filename: str | Path) -> str:
    return f"{','.join(domains)}#%#{compile_code(filename)}"


def match_patterns(domains: list[str]) -> list[str]:
    """www. hosts match exactly; other domains also cover their subdomains."""
    return [f'*://{d}/*' if d.startswith('www.') else f'*://*.{d}/*' for d in domains]


def no_ai_rules() -> list[str]:
    return MODULE['google-no-ai'].cosmetic_rules()


def main_filter(no_ai: bool = False) -> str:
    filename = 'original-language-no-ai-adguard.txt' if no_ai else 'original-language-adguard.txt'
    title = 'Google (no AI), Reddit & YouTube' if no_ai else 'Google, Reddit & YouTube'
    ai_note = ' Hides Google AI Overviews and AI Mode buttons.' if no_ai else ' Google AI Overviews and AI Mode are left untouched.'
    ai_section = [
        '!',
        '! Google AI — hide AI Overviews and AI Mode entry points (cosmetic only).',
        *no_ai_rules(),
    ] if no_ai else []
    return '\n'.join([
        f'! Title: Original Language — {title}',
        '! Description: Prefer original Google results, bypass translated pages, strip Reddit tl, restore YouTube titles/audio (best effort).' + ai_note,
        f'! Version: {VERSION}',
        '! Expires: 3 days',
        f'! Homepage: {REPO}',
        f'! Subscription: {RAW_FILTERS}/{filename}',
        '! Source: https://greasyfork.org/en/scripts/570066-google-search-no-auto-translate (MIT, adapted)',
        '! Source: https://github.com/zpix1/yt-anti-translate (MIT core, adapted)',
        '! Requires a TRUSTED AdGuard custom filter and browser User Scripts permission for JavaScript rules.',
        '! All JS features are experimental and website-dependent. Reddit URL cleanup is stable.',
        '!',
        '! Reddit — strip translated language parameter from requests and in-site navigation.',
        *MODULE['reddit-links'].network,
        MODULE['reddit-links'].script_rule(),
        '!',
        '! Google Search — reveal original title/snippet blocks where present; fix translated result links.',
        MODULE['google-search'].script_rule(),
        '!',
        '! Google Translate — bypass full-page proxies unless #keep-translation is present; leave the translation editor untouched.',
        MODULE['google-proxy'].script_rule(),
        '!',
        '! Microsoft Learn — leave machine-translated docs for the original English page unless #keep-translation is present.',
        MODULE['microsoft-learn'].script_rule(),
        '!',
        '! YouTube — original title and audio, experimental.',
        MODULE['youtube-titles'].script_rule(),
        MODULE['youtube-audio'].script_rule(),
        *ai_section,
    ]) + '\n'


def optional_filter() -> str:
    return '\n'.join([
        '! Title: Original Language — OPTIONAL Social & YouTube Details (Experimental)',
        '! Description: Best-effort click of labeled original-language buttons on social sites, and YouTube description/channel name restoration. NOT enabled in the main filter.',
        f'! Version: {VERSION}',
        '! Expires: 3 days',
        f'! Homepage: {REPO}',
        f'! Subscription: {RAW_FILTERS}/optional-social-originals.txt',
        '! Requires trusted JS rules. Test before keeping this filter enabled.',
        MODULE['social-originals'].script_rule(),
        MODULE['youtube-details'].script_rule(),
    ]) + '\n'


def module_filters() -> dict[str, str]:
    """Independent subscriptions; do not combine with the all-in-one list."""
    outputs = {}
    for module in MODULES:
        if not module.subscription:
            continue
        filename, title, description = module.subscription
        outputs[filename] = '\n'.join([
            f'! Title: Original Language — {title}',
            f'! Description: {description}',
            f'! Version: {VERSION}',
            '! Expires: 3 days',
            f'! Homepage: {REPO}',
            f'! Subscription: {RAW_FILTERS}/{filename}',
            '! Requires a TRUSTED AdGuard custom filter for JavaScript rules.',
            '! Do not combine with the all-in-one filter.',
            '!',
            *module.network,
            module.script_rule(),
        ]) + '\n'
    outputs['google-no-ai.txt'] = '\n'.join([
        '! Title: Original Language — Hide Google AI',
        '! Description: Hide Google AI Overviews and AI Mode entry points. Cosmetic rules only.',
        f'! Version: {VERSION}',
        '! Expires: 3 days',
        f'! Homepage: {REPO}',
        f'! Subscription: {RAW_FILTERS}/google-no-ai.txt',
        '! Can be combined with the main filter or the individual subscriptions.',
        '! Already included in original-language-no-ai-adguard.txt.',
        '!',
        *no_ai_rules(),
    ]) + '\n'
    return outputs


def userscript() -> str:
    modules = [
        (REDDIT, 'reddit-links.js', False),
        (GOOGLE_DOMAINS, 'google-search.js', False),
        (PROXIES, 'google-proxy.js', False),
        (LEARN, 'microsoft-learn.js', False),
        (YOUTUBE_WWW, 'youtube-titles.js', False),
        (YOUTUBE_ALL, 'youtube-audio.js', False),
        (SOCIAL, 'social-originals.js', True),
        (YOUTUBE_WWW, 'youtube-details.js', True),
    ]
    domains = list(dict.fromkeys(d for module in modules for d in module[0]))
    lines = [
        '// ==UserScript==',
        '// @name         Original Language',
        '// @namespace    https://github.com/lucasvhol/adguard-original-language',
        f'// @version      {VERSION}',
        '// @description  Stop unwanted automatic translation on Google, YouTube, Reddit and social sites.',
        f'// @homepageURL  {REPO}',
        f'// @updateURL    {RAW_FILTERS}/original-language.user.js',
        f'// @downloadURL  {RAW_FILTERS}/original-language.user.js',
        f'// @supportURL   {REPO}/issues',
        f'// @icon         {RAW}/assets/icon.svg',
        '// @license      MIT',
        '// @run-at       document-start',
        # Several modules call page-owned APIs (YouTube's player methods on
        # #movie_player, Reddit's history.pushState), which are invisible from an
        # isolated content-script world. Keep @grant none and prefer the page world.
        # Violentmonkey: `auto`, not `page`. With `page`, Firefox sites whose CSP
        # forbids inline scripts (Google, YouTube) get no injection at all; `auto`
        # falls back to the content world there, where everything except the
        # player and history hooks still works.
        '// @grant        none',
        '// @inject-into  auto',
        '// @sandbox      raw',
        *[f'// @match        {pattern}' for pattern in match_patterns(domains)],
        '// ==/UserScript==',
        '',
        '// Generated by build.py. Edit the source files, not this file.',
        '(() => {',
        "  'use strict';",
        '  const stored = key => { try { return localStorage.getItem(key); } catch (_) { return null; } };',
        '  // Settings live in the site\'s localStorage so they survive script updates:',
        '  //   localStorage.setItem("agOriginalLanguage:optional", "1")  experimental social and YouTube details',
        '  //   localStorage.setItem("agOriginalLanguage:no-ai", "1")     hide Google AI Overviews and AI Mode',
        '  // Editing the constants below also works, but an update resets them.',
        '  const ENABLE_OPTIONAL = false || stored("agOriginalLanguage:optional") === "1";',
        '  const BLOCK_GOOGLE_AI = false || stored("agOriginalLanguage:no-ai") === "1";',
        '  const enabled = name => stored("agOriginalLanguageDisabled:" + name) !== "1";',
        '  const on = domains => domains.some(domain => location.hostname === domain || location.hostname.endsWith(`.${domain}`));',
    ]
    for module_domains, filename, optional in modules:
        condition = f'on({json.dumps(module_domains)}) && enabled({json.dumps(filename.removesuffix(".js"))})'
        if optional:
            condition = f'ENABLE_OPTIONAL && {condition}'
        lines.append(f'  // {filename}')
        lines.append(f'  if ({condition}) {{ {compile_code(filename)} }}')
    css = ',\n'.join(GOOGLE_AI_SELECTORS) + ' { display: none !important; }'
    lines.append('  // Google AI (BLOCK_GOOGLE_AI)')
    lines.append(f'  if (BLOCK_GOOGLE_AI && on({json.dumps(GOOGLE_DOMAINS)}) && enabled("google-no-ai")) {{ '
                 f'const style = document.createElement("style"); style.textContent = {json.dumps(css)}; '
                 '(document.head || document.documentElement).append(style); }')
    lines.append('})();')
    return '\n'.join(lines) + '\n'


def write_outputs(outputs: dict[Path, str], check: bool, command: str) -> int:
    """Write the files, or with check=True report any that differ from what is on disk."""
    stale = []
    for target, content in outputs.items():
        # Bytes, not text mode: Windows would otherwise write CRLF line endings.
        data = content.encode('utf-8')
        name = target.relative_to(ROOT).as_posix()
        if check:
            if not target.exists() or target.read_bytes() != data:
                stale.append(name)
        else:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
            print(f'{name}: {len(data):,} bytes')
    if stale:
        print(f'Out of date, run {command}: ' + ', '.join(stale), file=sys.stderr)
        return 1
    return 0


def unexpected_files(directory: Path, expected: set[Path]) -> list[str]:
    """Leftovers of a renamed or removed output, which would otherwise keep being served."""
    return sorted(p.relative_to(ROOT).as_posix() for p in directory.iterdir()
                  if p.is_file() and p not in expected)


def build_outputs() -> dict[Path, str]:
    filters = {
        'original-language-adguard.txt': main_filter(),
        'original-language-no-ai-adguard.txt': main_filter(no_ai=True),
        'optional-social-originals.txt': optional_filter(),
        'original-language.user.js': userscript(),
        **module_filters(),
    }
    return {OUT / name: content for name, content in filters.items()}


def main() -> int:
    check = '--check' in sys.argv[1:]
    outputs = build_outputs()
    status = write_outputs(outputs, check, 'python build.py')
    extra = unexpected_files(OUT, set(outputs))
    if extra:
        print('Not produced by build.py, delete or add to it: ' + ', '.join(extra), file=sys.stderr)
        status = 1
    if check and not status:
        print('Generated files are up to date.')
    return status


if __name__ == '__main__':
    sys.exit(main())
