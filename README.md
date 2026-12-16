<div align="center">

<img src="assets/icon.svg" alt="Original Language icon" width="112" height="112">

# Original Language for AdGuard

**Stop unwanted automatic translations and browse the web in the language it was written in.**

[![Tests](https://github.com/lucasvhol/adguard-original-language/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/lucasvhol/adguard-original-language/actions/workflows/test.yml)
[![Version](https://img.shields.io/github/package-json/v/lucasvhol/adguard-original-language?label=version&color=4338ca)](https://github.com/lucasvhol/adguard-original-language/commits/main)
[![License: MIT](https://img.shields.io/github/license/lucasvhol/adguard-original-language?color=14b8a6)](LICENSE)
[![AdGuard filter](https://img.shields.io/badge/AdGuard-custom%20filter-68bc71)](https://subscribe.adblockplus.org/?location=https%3A%2F%2Fraw.githubusercontent.com%2Flucasvhol%2Fadguard-original-language%2Fmain%2Ffilters%2Foriginal-language-adguard.txt&title=Original%20Language)
[![Userscript](https://img.shields.io/badge/userscript-Tampermonkey%20%7C%20Violentmonkey-f7b500)](https://raw.githubusercontent.com/lucasvhol/adguard-original-language/main/filters/original-language.user.js)

[Install](#installation) · [Features](#features) · [Known limitations](#known-limitations) · [Troubleshooting](#troubleshooting) · [Development](#development)

</div>

---

Original Language is a set of custom AdGuard filters, plus a userscript for other blockers, that undoes automatic translation on Google Search, YouTube, Reddit, Microsoft Learn, Google Translate proxies and, optionally, X, LinkedIn, Facebook, Instagram and Threads.

It never translates anything itself, and it never hides a manual "Translate" or "Show translation" button. It only stops sites from translating **by default**.

## Quick install

| | What you get | Install |
|---|---|---|
| ⭐ **Main filter** | Every translation fix. Google AI is left as Google shows it. | [**Subscribe in AdGuard**](https://subscribe.adblockplus.org/?location=https%3A%2F%2Fraw.githubusercontent.com%2Flucasvhol%2Fadguard-original-language%2Fmain%2Ffilters%2Foriginal-language-adguard.txt&title=Original%20Language) |
| 🚫 **Main filter, No AI** | Same fixes, plus hides Google AI Overviews and AI Mode. | [**Subscribe in AdGuard**](https://subscribe.adblockplus.org/?location=https%3A%2F%2Fraw.githubusercontent.com%2Flucasvhol%2Fadguard-original-language%2Fmain%2Ffilters%2Foriginal-language-no-ai-adguard.txt&title=Original%20Language%20%28No%20AI%29) |
| 🧪 **Optional extras** | "Show original" on social sites, YouTube descriptions and channel names. Add on top of either main filter. | [**Subscribe in AdGuard**](https://subscribe.adblockplus.org/?location=https%3A%2F%2Fraw.githubusercontent.com%2Flucasvhol%2Fadguard-original-language%2Fmain%2Ffilters%2Foptional-social-originals.txt&title=Original%20Language%20Optional) |
| 🧩 **Userscript** | Main filter features for uBlock Origin, Brave or any other blocker. | [**Install userscript**](https://raw.githubusercontent.com/lucasvhol/adguard-original-language/main/filters/original-language.user.js) |

> [!IMPORTANT]
> In AdGuard's add-filter dialog, turn on **Trusted**. Without it the JavaScript rules do not run and the filter does almost nothing. Install **one** main filter, not both.

> [!WARNING]
> **Subscribed before v0.7.0?** The lists moved from the repository root to `filters/`. Your old URL still works until **2027-03-31**, and AdGuard shows it as *(MOVED, re-subscribe)*. Add the same list again from the table above, then remove the old one, so the rules don't run twice. The userscript moves to the new URL by itself.

## Features

| Site | What happens |
|---|---|
| **Google Search** | Machine-translated result titles and snippets are switched back to the original by clicking Google's own "See original" toggle, on every Google country domain. "Show translation" still works. |
| **Reddit in Google Search** | Reddit's own translated titles are replaced with the original title rebuilt from the thread's URL. The translated title stays available as a tooltip. Translation parameters (`?tl=`) are removed from Reddit links. |
| **YouTube** | Original video titles on the home feed, search, Shorts, the watch page, end screen and miniplayer. Original audio track is selected instead of AI dubbing, including on Shorts. Originals are remembered so repeat visits show them before the first paint. |
| **Reddit** | Translation parameters are removed from links while you browse the site. |
| **Microsoft Learn** | Machine-translated docs (`ms.translationtype = MT`) open the original `en-us` page. Human-translated pages are left alone. |
| **Google Translate proxies** | `translate.google.com` and `*.translate.goog` pages redirect to the original website. |
| **Google AI** *(No AI variant only)* | Hides AI Overviews and the AI Mode tab and buttons with cosmetic rules. |
| **YouTube details** *(optional)* | Restores original video descriptions and channel names. |
| **X, LinkedIn, Facebook, Instagram, Threads** *(optional)* | Clicks "Show original" on translated posts. |

## Installation

### 1. Enable AdGuard JavaScript rules

Install [AdGuard AdBlocker](https://adguard.com/) for your browser. On Chrome 138 or newer, also:

1. Open `chrome://extensions`.
2. Open **Details** on **AdGuard AdBlocker**.
3. Turn on **Allow user scripts**.

For other browsers, see [AdGuard's user scripts documentation](https://adguard.com/kb/adguard-browser-extension/user-scripts-api/).

### 2. Add the filter

Use a one-click link from [Quick install](#quick-install) and turn on **Trusted** in the dialog. To add it by hand, open **AdGuard Settings → Filters → Custom filters → Add custom filter**, paste one of these URLs, turn on **Trusted**, save, and reload open tabs.

| Version | Google AI Overviews and AI Mode | Subscription URL |
|---|---|---|
| Standard | Left as Google shows them | `https://raw.githubusercontent.com/lucasvhol/adguard-original-language/main/filters/original-language-adguard.txt` |
| No AI | Hidden | `https://raw.githubusercontent.com/lucasvhol/adguard-original-language/main/filters/original-language-no-ai-adguard.txt` |

Both versions have the same translation features. Hiding AI is a bonus, not a translation fix, so it lives in its own variant. AdGuard updates the subscription from this repository automatically.

### 3. Optional extras

```text
https://raw.githubusercontent.com/lucasvhol/adguard-original-language/main/filters/optional-social-originals.txt
```

This list is separate because social site interfaces change often. Add it like the main filter, with **Trusted** on. A restored YouTube description keeps clickable links and timestamps, but hashtags and @mentions become plain text.

<details>
<summary><b>Individual subscriptions</b> (instead of the main filter)</summary>

<br>

If you want to switch features on and off separately, remove the main filter and add only the lists you need. Do not combine the main filter with its own components. Mark each one as **Trusted**.

| Feature | Subscription |
|---|---|
| Google Search | [google-search.txt](https://raw.githubusercontent.com/lucasvhol/adguard-original-language/main/filters/google-search.txt) |
| Google Translate | [google-translate.txt](https://raw.githubusercontent.com/lucasvhol/adguard-original-language/main/filters/google-translate.txt) |
| Microsoft Learn | [microsoft-learn.txt](https://raw.githubusercontent.com/lucasvhol/adguard-original-language/main/filters/microsoft-learn.txt) |
| Reddit | [reddit.txt](https://raw.githubusercontent.com/lucasvhol/adguard-original-language/main/filters/reddit.txt) |
| YouTube Titles | [youtube-titles.txt](https://raw.githubusercontent.com/lucasvhol/adguard-original-language/main/filters/youtube-titles.txt) |
| YouTube Audio | [youtube-audio.txt](https://raw.githubusercontent.com/lucasvhol/adguard-original-language/main/filters/youtube-audio.txt) |
| Hide Google AI | [google-no-ai.txt](https://raw.githubusercontent.com/lucasvhol/adguard-original-language/main/filters/google-no-ai.txt) |

Hide Google AI is cosmetic only, so it does not need Trusted. Add it on top of the Standard filter or the individual lists, never alongside the No AI filter, which already includes it. AdGuard's own **Other annoyances** filter also hides AI Overviews.

</details>

<details>
<summary><b>Userscript</b> for uBlock Origin, Brave and other blockers</summary>

<br>

Filter-list JavaScript rules only run in AdGuard. Elsewhere, install a userscript manager and open:

```text
https://raw.githubusercontent.com/lucasvhol/adguard-original-language/main/filters/original-language.user.js
```

| Manager | Support |
|---|---|
| [Tampermonkey](https://www.tampermonkey.net/) (Chrome, Edge, Firefox, Safari) | ✅ On Chrome 138+ turn on **Allow user scripts** in the extension's details, as for AdGuard |
| [Violentmonkey](https://violentmonkey.github.io/) (Firefox) | ✅ |
| Violentmonkey (Chrome, Brave, Edge) | ❌ Still Manifest V2, which current Chromium browsers no longer run. Use Tampermonkey |
| Greasemonkey 4 | ❌ Always runs scripts in an isolated sandbox, so the YouTube player and Reddit modules cannot reach the page |

The userscript has the same features as the main filter and updates through your manager. Do not run it together with the AdGuard filter.

The script must run in the page's own JavaScript context, because the YouTube audio and title modules call the player's methods and the Reddit module patches `history.pushState`. The header sets `@grant none`, `@inject-into auto` (Violentmonkey) and `@sandbox raw` (Tampermonkey) for this. On Firefox, sites with a strict Content Security Policy (Google, YouTube) can block page injection; Violentmonkey then runs the script in its content world, where everything works except YouTube audio, the miniplayer title and the Reddit `history.pushState` hook. Do not override the injection mode to `content` in your manager's settings.

Settings are stored in the site's `localStorage`, so they survive updates. Run these in the console (<kbd>F12</kbd>) on the site in question and reload:

| Setting | Run on | Command |
|---|---|---|
| Optional extras (social "Show original", YouTube details) | x.com, youtube.com, etc. | `localStorage.setItem('agOriginalLanguage:optional', '1')` |
| Hide Google AI Overviews and AI Mode | your Google domain | `localStorage.setItem('agOriginalLanguage:no-ai', '1')` |
| Turn one module off | that site | `localStorage.setItem('agOriginalLanguageDisabled:google-search', '1')` |

Remove a key with `localStorage.removeItem(...)` to undo it. Modules: `google-search`, `google-no-ai`, `google-proxy`, `microsoft-learn`, `reddit-links`, `youtube-titles`, `youtube-audio`, `youtube-details`, `social-originals`.

Differences from the AdGuard filter: a userscript cannot rewrite network requests, so a Reddit page opened with `?tl=` from outside loads once in translation and is then reloaded without it.

</details>

### Keeping a translated page

Google Translate proxies and machine-translated Microsoft Learn pages redirect to the original even when you asked for the translation. To stay on one, add `#keep-translation` to the end of its address and press Enter. The choice is kept for that translated site in the current tab.

## How it works

- **URL cleanup.** Translation parameters are removed from links so sites open their original version.
- **Content restoration.** Original titles and text are put back when the page or a public endpoint provides them (Google's original/translated pair, YouTube oEmbed, Reddit thread slugs).
- **Original audio.** YouTube's audio track menu is switched from AI dubbing to the original track.
- **Redirects.** Translation proxies and machine-translated docs go to the original page.

Everything runs locally in the page. The only network requests the filter makes are to YouTube's own oEmbed endpoint on youtube.com, to look up original titles. No data goes to any third party.

## Compatibility

| Platform | Support |
|---|---|
| AdGuard browser extension (Chrome, Edge) | ✅ With JavaScript rules allowed |
| Other AdGuard browser extensions | ⚠️ Depends on JavaScript rule support |
| AdGuard for Windows / macOS | ⚠️ Depends on filtering configuration |
| AdGuard DNS / AdGuard Home | ❌ No JavaScript rules |
| Mobile content blockers | ⚠️ Limited JavaScript support |
| uBlock Origin, Brave, other blockers | ❌ Filter lists not supported, use the userscript |
| Tampermonkey, Violentmonkey (Firefox) | ✅ Through the userscript, see [Userscript](#installation) |
| Violentmonkey on Chromium, Greasemonkey 4 | ❌ See [Userscript](#installation) |

## Known limitations

- **Reddit in Google Search.** Google indexes Reddit's own translation, so the original title is not on the results page. The rebuilt title comes from the URL slug, so it is **lowercase, has no punctuation and may be cut short**. The **snippet below it stays translated**. Titles with too few Latin-script words in the URL are left alone. Google's `-inurl:` operator is not used because it treats `tl=` as a search term and changes the results.
- **Google Search.** Only verified original/translated result pairs are restored. AI Mode, AI Overview containers and unrecognized layouts are left untouched.
- **YouTube.** YouTube sends titles already translated, so a title seen for the first time may briefly appear in translation while its original loads. Subtitles, thumbnails, chapters and the mobile site are not covered. Descriptions and channel names need the optional extras.
- **Reddit.** Links are cleaned, but your Reddit account's language preference is not changed.
- **Social sites.** The optional extras only click a known list of "Show original" labels and can break when those sites update.
- **Google Translate and Microsoft Learn.** Redirects also apply when you chose the translation, unless you use [`#keep-translation`](#keeping-a-translated-page).
- **Google Maps.** Desktop Maps already shows reviews in the original language with a "Show translation" button, so there is no rule. The Maps mobile app cannot be changed by a browser filter.
- **Browser translation.** Chrome's own page translation is set in `chrome://settings/languages`.

This is not a universal translation blocker. Content that a site translates on its servers, without sending the original, cannot be recovered by a content filter. For deeper YouTube controls, see [YouTube Anti Translate](https://github.com/zpix1/yt-anti-translate).

## Troubleshooting

<details>
<summary><b>The filter does nothing</b></summary>

<br>

Check that AdGuard is on, the subscription is marked **Trusted**, and (on Chrome 138+) **Allow user scripts** is enabled for AdGuard. Reload the page afterward.

</details>

<details>
<summary><b>YouTube briefly shows a translated title</b></summary>

<br>

YouTube's servers send titles already translated, so each original is looked up with one oEmbed request per video after the page renders. It is not a browser cache problem. A title the filter has not seen yet is kept invisible for a short moment while its original loads, and originals are remembered for seven days in `localStorage` on youtube.com, so reloads show them before the first paint. Run `localStorage.removeItem('agOriginalTitles')` on youtube.com to clear that memory.

</details>

<details>
<summary><b>A site behaves unexpectedly</b></summary>

<br>

Disable the Original Language filter and reload. If the problem goes away, please [open an issue](https://github.com/lucasvhol/adguard-original-language/issues) with the debug log below.

</details>

<details>
<summary><b>See what the filter is doing</b></summary>

<br>

Open the site, press <kbd>F12</kbd>, open **Console** and run:

```js
localStorage.setItem('agOriginalLanguageDebug', '1')
```

Reload and enable the **Verbose** log level. Lines starting with `[Original Language]` show the version, active features and what was restored. Run `localStorage.removeItem('agOriginalLanguageDebug')` to turn it off.

</details>

<details>
<summary><b>Uninstall</b></summary>

<br>

Open **AdGuard → Settings → Filters → Custom filters** and remove the Original Language subscriptions. For the userscript, delete it in your userscript manager.

</details>

## Development

The readable sources are in `src/`. `build.py` compiles them into the AdGuard lists and the userscript in `filters/`, which are committed so subscriptions can load them straight from GitHub.

```bash
npm ci                      # install jsdom for the tests
python build.py             # regenerate filters/ and the legacy root copies
npm test                    # run the jsdom test suites
python build.py --check     # fail if generated files are out of date (CI runs this)
```

| Path | Purpose |
|---|---|
| `src/` | One source module per feature, for example `google-search.js`, `youtube-titles.js` |
| `src/lib/` | Shared helpers, pulled in with `/* @include lib/name.js */` |
| `filters/` | **Generated.** The lists and userscript people subscribe to |
| `*.txt`, `original-language.user.js` (root) | **Generated.** Copies at the pre-0.7.0 URLs with a "moved" notice, kept until `LEGACY_UNTIL` in `build.py` |
| `build.py` | Version number, domain lists, Google AI selectors and the list/userscript layout |
| `tests/` | jsdom tests that run the compiled rules against simulated pages |
| `experimental/` | Add-on list with its own `src/`, `filters/`, build and tests, see [experimental/README.md](experimental/README.md) |
| `assets/` | Project icon |

Rules for contributors:

- Edit `src/` and `build.py`, never anything in `filters/` or the generated root copies.
- Subscription URLs are permanent. raw.githubusercontent.com cannot redirect, so moving or renaming a list needs a legacy copy at the old path, like the root copies.
- Bump `VERSION` in `build.py` and `version` in `package.json` together.
- The tests do not replace a check in a real browser, since the target sites change often.

CI runs on Python 3.11 and Node.js 22.

## Credits

Built on research and techniques from these open-source projects:

- [YouTube Anti Translate](https://github.com/zpix1/yt-anti-translate): YouTube original metadata and audio restoration.
- [Google Search: No Auto-Translate](https://greasyfork.org/en/scripts/570066-google-search-no-auto-translate/code): Google Search result restoration.
- [No Google Search Translation](https://github.com/lnoss/no-google-search-translation): additional Google Search research.
- [redditUntranslate](https://github.com/SeidSmatti/redditUntranslate): Reddit translation behavior.
- [AdGuard documentation](https://adguard.com/kb/general/ad-filtering/create-own-filters/): filter syntax and capabilities.

See [NOTICE.md](NOTICE.md) for full attribution and licensing.

## License

[MIT](LICENSE) © 2026 lucasvhol
