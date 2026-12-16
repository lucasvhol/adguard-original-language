"""Build the AdGuard filter lists and the userscript from the reviewed JavaScript sources.

    python build.py           write the generated files
    python build.py --check   fail if the generated files are out of date

Layout:
    src/        readable JavaScript sources (src/lib/ holds shared @include helpers)
    filters/    generated lists and userscript, the files people subscribe to
    *.txt, original-language.user.js in the repository root
                generated legacy copies at the pre-0.7.0 URLs, see LEGACY_UNTIL
"""
from __future__ import annotations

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

# Before 0.7.0 the generated files lived in the repository root. raw.githubusercontent.com
# cannot redirect and AdGuard ignores list-level redirect headers, so existing
# subscriptions only keep updating if a copy stays at the old URL. The copies carry a
# "moved" notice; delete them (LEGACY_UNTIL and legacy_copy) after this date.
LEGACY_UNTIL = '2027-03-31'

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
    return [f"{','.join(GOOGLE_DOMAINS)}##{selector}" for selector in GOOGLE_AI_SELECTORS]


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
        '||reddit.com^$removeparam=tl',
        rule(REDDIT, 'reddit-links.js'),
        '!',
        '! Google Search — reveal original title/snippet blocks where present; fix translated result links.',
        rule(GOOGLE_DOMAINS, 'google-search.js'),
        '!',
        '! Google Translate — bypass full-page proxies unless #keep-translation is present; leave the translation editor untouched.',
        rule(PROXIES, 'google-proxy.js'),
        '!',
        '! Microsoft Learn — leave machine-translated docs for the original English page unless #keep-translation is present.',
        rule(LEARN, 'microsoft-learn.js'),
        '!',
        '! YouTube — original title and audio, experimental.',
        rule(YOUTUBE_WWW, 'youtube-titles.js'),
        rule(YOUTUBE_ALL, 'youtube-audio.js'),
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
        rule(SOCIAL, 'social-originals.js'),
        rule(YOUTUBE_WWW, 'youtube-details.js'),
    ]) + '\n'


def module_filters() -> dict[str, str]:
    """Independent subscriptions; do not combine with the all-in-one list."""
    modules = [
        ('google-search.txt', 'Google Search', 'Restore verified organic search results; preserve AI features.', GOOGLE_DOMAINS, 'google-search.js'),
        ('google-translate.txt', 'Google Translate', 'Bypass full-page translation proxies.', PROXIES, 'google-proxy.js'),
        ('microsoft-learn.txt', 'Microsoft Learn', 'Open the original English page instead of machine-translated docs.', LEARN, 'microsoft-learn.js'),
        ('reddit.txt', 'Reddit', 'Remove Reddit translation URL parameters.', REDDIT, 'reddit-links.js'),
        ('youtube-titles.txt', 'YouTube Titles', 'Prefer original video titles.', YOUTUBE_WWW, 'youtube-titles.js'),
        ('youtube-audio.txt', 'YouTube Audio', 'Prefer original audio tracks.', YOUTUBE_ALL, 'youtube-audio.js'),
    ]
    outputs = {}
    for filename, title, description, domains, source in modules:
        rules = ['||reddit.com^$removeparam=tl'] if source == 'reddit-links.js' else []
        rules.append(rule(domains, source))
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
            *rules,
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


def legacy_copy(filename: str, content: str) -> str:
    """The same list or script at its pre-0.7.0 root URL, with a notice to re-subscribe."""
    new_url = f'{RAW_FILTERS}/{filename}'
    if filename.endswith('.user.js'):
        # Userscript managers adopt the new @updateURL with this update, so the
        # move is automatic for them; the comment only explains it.
        marker = '// ==/UserScript==\n'
        notice = (f'// MOVED: this copy at the old address stops updating after {LEGACY_UNTIL}.\n'
                  f'// MOVED: your manager switches to {new_url} automatically with this update.\n')
        return content.replace(marker, marker + notice, 1)
    title, rest = content.split('\n', 1)
    if not title.startswith('! Title: '):
        raise ValueError(f'{filename}: first line must be the title')
    return '\n'.join([
        f'{title} (MOVED, re-subscribe)',
        f'! MOVED: this URL is deprecated and stops updating after {LEGACY_UNTIL}.',
        f'! Re-subscribe with: {new_url}',
        f'! Then remove this subscription. See {REPO}#quick-install',
    ]) + '\n' + rest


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
    return {
        **{OUT / name: content for name, content in filters.items()},
        **{ROOT / name: legacy_copy(name, content) for name, content in filters.items()},
    }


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
