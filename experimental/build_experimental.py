"""Build the experimental add-on filter. Does not touch the main filters.

    python experimental/build_experimental.py           write the filter
    python experimental/build_experimental.py --check   fail if it is out of date

Reuses build.py's compiler and domain lists read-only, so the experimental rules
are compiled exactly like the main ones. Sources live in experimental/src/, the list in
experimental/filters/, plus a legacy copy at the pre-0.2.0 URL until build.LEGACY_UNTIL.
"""
from pathlib import Path
import sys

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
sys.dont_write_bytecode = True  # Keep the repository free of __pycache__.

import build  # noqa: E402  (needs the repository root on sys.path)

VERSION = '0.2.0'
FILENAME = 'original-language-experimental-adguard.txt'
SRC = HERE / 'src'
OUT = HERE / 'filters'
YOUTUBE = ['www.youtube.com', 'm.youtube.com']

# (title, source file in experimental/src/, domains).
MODULES = [
    ('YouTube: replace translated thumbnails with the original (idea: YouG-o/YouTube-No-Translation).',
     'youtube-thumbnails.js', YOUTUBE),
    ('YouTube: turn off automatic caption translation once per video (idea: YouG-o/YouTube-No-Translation).',
     'youtube-captions.js', ['www.youtube.com']),
    ('Google Search: keep the scroll position while the main filter clicks "See original" (idea: lnoss/no-google-search-translation #44).',
     'google-scroll-guard.js', build.GOOGLE_DOMAINS),
    ('Google Search: original titles for YouTube results via oEmbed; switches itself off if blocked (idea: lnoss/no-google-search-translation).',
     'google-youtube-titles.js', build.GOOGLE_DOMAINS),
]


def experimental_filter() -> str:
    lines = [
        '! Title: Original Language — EXPERIMENTAL add-ons',
        '! Description: Experimental ideas from other anti-translation extensions, reimplemented. '
        'Use together with a main Original Language filter; nothing here duplicates it.',
        f'! Version: {VERSION}',
        '! Expires: 1 day',
        f'! Homepage: {build.REPO}/tree/main/experimental',
        f'! Subscription: {build.RAW}/experimental/filters/{FILENAME}',
        '! Requires a TRUSTED AdGuard custom filter for JavaScript rules.',
        '! No code was copied from the GPL/AGPL projects named below; see experimental/README.md.',
    ]
    for title, source, domains in MODULES:
        lines += ['!', f'! {title}', build.rule(domains, SRC / source)]
    return '\n'.join(lines) + '\n'


def legacy_copy(content: str) -> str:
    """The list at its pre-0.2.0 URL (experimental/<name>), with a re-subscribe notice."""
    title, rest = content.split('\n', 1)
    return '\n'.join([
        f'{title} (MOVED, re-subscribe)',
        f'! MOVED: this URL is deprecated and stops updating after {build.LEGACY_UNTIL}.',
        f'! Re-subscribe with: {build.RAW}/experimental/filters/{FILENAME}',
        '! Then remove this subscription.',
    ]) + '\n' + rest


def main() -> int:
    check = '--check' in sys.argv[1:]
    content = experimental_filter()
    outputs = {OUT / FILENAME: content, HERE / FILENAME: legacy_copy(content)}
    status = build.write_outputs(outputs, check, 'python experimental/build_experimental.py')
    if check and not status:
        print('Experimental filter is up to date.')
    return status


if __name__ == '__main__':
    sys.exit(main())
