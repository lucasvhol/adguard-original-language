"""Build the experimental add-on filter. Does not touch the main filters.

    python experimental/build_experimental.py           write the filter
    python experimental/build_experimental.py --check   fail if it is out of date

Reuses build.py's compiler and domain lists read-only, so the experimental rules
are compiled exactly like the main ones.
"""
from pathlib import Path
import sys

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
sys.dont_write_bytecode = True  # Keep the repository free of __pycache__.

import build  # noqa: E402  (needs the repository root on sys.path)

VERSION = '0.1.0'
FILENAME = 'original-language-experimental-adguard.txt'
YOUTUBE = ['www.youtube.com', 'm.youtube.com']

# (title, source file, domains). Sources are paths relative to the repository root.
MODULES = [
    ('YouTube: replace translated thumbnails with the original (idea: YouG-o/YouTube-No-Translation).',
     'experimental/youtube-thumbnails.js', YOUTUBE),
    ('YouTube: turn off automatic caption translation once per video (idea: YouG-o/YouTube-No-Translation).',
     'experimental/youtube-captions.js', ['www.youtube.com']),
    ('Google Search: keep the scroll position while the main filter clicks "See original" (idea: lnoss/no-google-search-translation #44).',
     'experimental/google-scroll-guard.js', build.GOOGLE_DOMAINS),
    ('Google Search: original titles for YouTube results via oEmbed; switches itself off if blocked (idea: lnoss/no-google-search-translation).',
     'experimental/google-youtube-titles.js', build.GOOGLE_DOMAINS),
]


def experimental_filter() -> str:
    lines = [
        '! Title: Original Language — EXPERIMENTAL add-ons',
        '! Description: Experimental ideas from other anti-translation extensions, reimplemented. '
        'Use together with a main Original Language filter; nothing here duplicates it.',
        f'! Version: {VERSION}',
        '! Expires: 1 day',
        f'! Homepage: {build.REPO}/tree/main/experimental',
        f'! Subscription: {build.RAW}/experimental/{FILENAME}',
        '! Requires a TRUSTED AdGuard custom filter for JavaScript rules.',
        '! No code was copied from the GPL/AGPL projects named below; see experimental/README.md.',
    ]
    for title, source, domains in MODULES:
        lines += ['!', f'! {title}', build.rule(domains, source)]
    return '\n'.join(lines) + '\n'


def main() -> int:
    target = HERE / FILENAME
    data = experimental_filter().encode('utf-8')
    if '--check' in sys.argv[1:]:
        if not target.exists() or target.read_bytes() != data:
            print(f'Out of date, run python experimental/build_experimental.py: {FILENAME}', file=sys.stderr)
            return 1
        print('Experimental filter is up to date.')
        return 0
    target.write_bytes(data)
    print(f'experimental/{FILENAME}: {len(data):,} bytes')
    return 0


if __name__ == '__main__':
    sys.exit(main())
