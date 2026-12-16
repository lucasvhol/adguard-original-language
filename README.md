<div align="center">

<img src="assets/icon.svg" alt="Untranslate Web icon" width="112" height="112">

# Untranslate Web

**Stop unwanted automatic translations and browse the web in the language it was written in.**

[![Tests](https://github.com/lucasvhol/untranslate-web/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/lucasvhol/untranslate-web/actions/workflows/test.yml)
[![Version](https://img.shields.io/github/package-json/v/lucasvhol/untranslate-web?label=version&color=4338ca)](https://github.com/lucasvhol/untranslate-web/commits/main)
[![License: MIT](https://img.shields.io/github/license/lucasvhol/untranslate-web?color=14b8a6)](LICENSE)
[![Userscript](https://img.shields.io/badge/userscript-Tampermonkey%20%7C%20Violentmonkey%20%7C%20ScriptCat-f7b500)](https://raw.githubusercontent.com/lucasvhol/untranslate-web/main/filters/original-language.user.js)
[![AdGuard filter](https://img.shields.io/badge/AdGuard-custom%20filter-68bc71)](https://subscribe.adblockplus.org/?location=https%3A%2F%2Fraw.githubusercontent.com%2Flucasvhol%2Funtranslate-web%2Fmain%2Ffilters%2Foriginal-language-adguard.txt&title=Untranslate%20Web)
[![uBlock Origin](https://img.shields.io/badge/uBlock%20Origin-list-800000)](https://subscribe.adblockplus.org/?location=https%3A%2F%2Fraw.githubusercontent.com%2Flucasvhol%2Funtranslate-web%2Fmain%2Ffilters%2Fublock-origin.txt&title=Untranslate%20Web%20%28uBO%29)

[Install](#quick-install) · [Userscript](#userscript) · [AdGuard](#adguard) · [uBlock Origin](#ublock-origin) · [Features](#features) · [Troubleshooting](#troubleshooting) · [Development](#development)

</div>

---

Untranslate Web undoes automatic translation on Google Search, YouTube, Reddit, Microsoft Learn, Google Translate proxies and, optionally, X, LinkedIn, Facebook, Instagram and Threads. It ships as a **userscript** for any browser, as **AdGuard** filter lists, and as a small **uBlock Origin** list.

It never translates anything itself, and it never hides a manual "Translate" or "Show translation" button. It only stops sites from translating **by default**.

> [!NOTE]
> This project used to be called **Original Language for AdGuard** (`adguard-original-language`). GitHub redirects the old links, so existing subscriptions keep updating, but new installs should use the links below.

## Quick install

Pick **one** of these. Don't run the userscript and an AdGuard main filter together, since both would do the same work twice.

| You use | Install | What you get |
|---|---|---|
| ⭐ **Any browser with a userscript manager** | [**Install userscript**](https://raw.githubusercontent.com/lucasvhol/untranslate-web/main/filters/original-language.user.js) | Every feature, including the experimental ones, with a settings panel. Recommended. |
| 🛡️ **AdGuard** | [**Subscribe**](https://subscribe.adblockplus.org/?location=https%3A%2F%2Fraw.githubusercontent.com%2Flucasvhol%2Funtranslate-web%2Fmain%2Ffilters%2Foriginal-language-adguard.txt&title=Untranslate%20Web) · [**No AI**](https://subscribe.adblockplus.org/?location=https%3A%2F%2Fraw.githubusercontent.com%2Flucasvhol%2Funtranslate-web%2Fmain%2Ffilters%2Foriginal-language-no-ai-adguard.txt&title=Untranslate%20Web%20%28No%20AI%29) | Every main feature as a filter list. Turn on **Trusted**. |
| 🟥 **uBlock Origin** | [**Subscribe**](https://subscribe.adblockplus.org/?location=https%3A%2F%2Fraw.githubusercontent.com%2Flucasvhol%2Funtranslate-web%2Fmain%2Ffilters%2Fublock-origin.txt&title=Untranslate%20Web%20%28uBO%29) · [**No AI**](https://subscribe.adblockplus.org/?location=https%3A%2F%2Fraw.githubusercontent.com%2Flucasvhol%2Funtranslate-web%2Fmain%2Ffilters%2Fublock-origin-no-ai.txt&title=Untranslate%20Web%20%28uBO%2C%20No%20AI%29) | Only Reddit `?tl=` removal (and optionally hiding Google AI). Add the userscript for everything else. |

## Features

| Site | What happens | Userscript | AdGuard | uBO |
|---|---|:-:|:-:|:-:|
| **Google Search** | Machine-translated result titles and snippets are switched back to the original by clicking Google's own "See original" toggle, on every Google country domain. "Show translation" still works. | ✅ | ✅ | ❌ |
| **Reddit in Google Search** | Reddit's own translated titles are replaced with the original title rebuilt from the thread's URL. The translated title stays available as a tooltip. | ✅ | ✅ | ❌ |
| **YouTube** | Original video titles on the home feed, search, Shorts, the watch page, end screen and miniplayer. Original audio track instead of AI dubbing, including on Shorts. Originals are remembered so repeat visits show them before the first paint. | ✅ | ✅ | ❌ |
| **Reddit** | Translation parameters (`?tl=`) are removed from links and page loads. | ✅ | ✅ | ✅ |
| **Microsoft Learn** | Machine-translated docs (`ms.translationtype = MT`) open the original `en-us` page. Human-translated pages are left alone. | ✅ | ✅ | ❌ |
| **Google Translate proxies** | `translate.google.com` and `*.translate.goog` pages redirect to the original website. | ✅ | ✅ | ❌ |
| **Google AI** *(off by default)* | Hides AI Overviews and the AI Mode tab and buttons. | ✅ | No AI list | No AI list |
| **YouTube details** *(optional)* | Restores original video descriptions and channel names. | ✅ | Optional list | ❌ |
| **X, LinkedIn, Facebook, Instagram, Threads** *(optional)* | Clicks "Show original" on translated posts. | ✅ | Optional list | ❌ |
| **Experimental** | Original YouTube thumbnails, no auto-translated captions, a scroll guard on Google, and original titles of YouTube videos in Google results. See [experimental/README.md](experimental/README.md). | ✅ | Experimental list | ❌ |

The original YouTube titles in Google results need a cross-origin request, so they only work reliably in the userscript (`GM_xmlhttpRequest`).

## Userscript

The userscript holds every module, stable and experimental, in one file. A settings panel decides which ones run.

1. Install a userscript manager:

   | Manager | Support |
   |---|---|
   | [Tampermonkey](https://www.tampermonkey.net/) (Chrome, Edge, Firefox, Safari) | ✅ On Chrome 138+ turn on **Allow user scripts** in the extension's details |
   | [Violentmonkey](https://violentmonkey.github.io/) (Firefox) | ✅ |
   | [ScriptCat](https://scriptcat.org/) (Chrome, Edge, Firefox) | ✅ On Chrome 138+ turn on **Allow user scripts** in the extension's details |
   | Violentmonkey (Chrome, Brave, Edge) | ❌ Still Manifest V2, which current Chromium browsers no longer run. Use Tampermonkey or ScriptCat |
   | Greasemonkey 4 | ❌ Always runs scripts in an isolated sandbox, so the YouTube player and Reddit modules cannot reach the page |

2. Open [`original-language.user.js`](https://raw.githubusercontent.com/lucasvhol/untranslate-web/main/filters/original-language.user.js) and confirm the install. Your manager updates it from this repository.

### Settings

On any supported site, open your manager's menu (its toolbar icon) and choose **Settings** under Untranslate Web. The panel lists each site with its modules:

- **Main** modules are on by default and match the AdGuard filter.
- **Extra** (hide Google AI), **Optional** (social sites, YouTube details) and **Experimental** modules are off by default and labeled.
- **Defaults** puts every switch back. **Save and reload** applies the choice to every site.

Settings are saved by the manager (`GM_setValue`), so they survive updates and apply everywhere. The per-site `localStorage` switches from v0.6 (`agOriginalLanguage:optional`, `agOriginalLanguage:no-ai`, `agOriginalLanguageDisabled:<module>`) still work until you save the panel once.

### How it runs

The YouTube audio and title modules call the player's own methods and the Reddit module patches `history.pushState`, so the script must run in the page's JavaScript context while still using `GM_*` APIs. The header sets `@sandbox raw` (Tampermonkey, page world), `@inject-into auto` (Violentmonkey: page world, or the content world where a strict Content Security Policy blocks it) and relies on ScriptCat's default page injection. In the content-world fallback everything works except YouTube audio, the miniplayer title and the Reddit `history.pushState` hook. Don't override the injection mode to `content` in your manager's settings.

A userscript cannot rewrite network requests, so a Reddit page opened with `?tl=` from outside loads once in translation and is then reloaded without it.

## AdGuard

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
| Standard | Left as Google shows them | `https://raw.githubusercontent.com/lucasvhol/untranslate-web/main/filters/original-language-adguard.txt` |
| No AI | Hidden | `https://raw.githubusercontent.com/lucasvhol/untranslate-web/main/filters/original-language-no-ai-adguard.txt` |

Both versions have the same translation features. Install **one** of them. Without **Trusted** the JavaScript rules do not run and the filter does almost nothing.

### 3. Optional and experimental lists

```text
https://raw.githubusercontent.com/lucasvhol/untranslate-web/main/filters/optional-social-originals.txt
https://raw.githubusercontent.com/lucasvhol/untranslate-web/main/experimental/filters/original-language-experimental-adguard.txt
```

Add them on top of a main filter, with **Trusted** on. The optional list is separate because social site interfaces change often. A restored YouTube description keeps clickable links and timestamps, but hashtags and @mentions become plain text. The experimental list is described in [experimental/README.md](experimental/README.md).

<details>
<summary><b>Individual subscriptions</b> (instead of the main filter)</summary>

<br>

If you want to switch features on and off separately, remove the main filter and add only the lists you need. Do not combine the main filter with its own components. Mark each one as **Trusted**.

| Feature | Subscription |
|---|---|
| Google Search | [google-search.txt](https://raw.githubusercontent.com/lucasvhol/untranslate-web/main/filters/google-search.txt) |
| Google Translate | [google-translate.txt](https://raw.githubusercontent.com/lucasvhol/untranslate-web/main/filters/google-translate.txt) |
| Microsoft Learn | [microsoft-learn.txt](https://raw.githubusercontent.com/lucasvhol/untranslate-web/main/filters/microsoft-learn.txt) |
| Reddit | [reddit.txt](https://raw.githubusercontent.com/lucasvhol/untranslate-web/main/filters/reddit.txt) |
| YouTube Titles | [youtube-titles.txt](https://raw.githubusercontent.com/lucasvhol/untranslate-web/main/filters/youtube-titles.txt) |
| YouTube Audio | [youtube-audio.txt](https://raw.githubusercontent.com/lucasvhol/untranslate-web/main/filters/youtube-audio.txt) |
| Hide Google AI | [google-no-ai.txt](https://raw.githubusercontent.com/lucasvhol/untranslate-web/main/filters/google-no-ai.txt) |

Hide Google AI is cosmetic only, so it does not need Trusted. Add it on top of the Standard filter or the individual lists, never alongside the No AI filter, which already includes it. AdGuard's own **Other annoyances** filter also hides AI Overviews.

</details>

## uBlock Origin

uBlock Origin only runs its own built-in scriptlets, not custom JavaScript, so AdGuard's `#%#` script rules can't be ported. The uBO lists hold the rules uBO can run:

| List | Rules | Subscription URL |
|---|---|---|
| Standard | Reddit `?tl=` removal | `https://raw.githubusercontent.com/lucasvhol/untranslate-web/main/filters/ublock-origin.txt` |
| No AI | The same, plus hiding Google AI Overviews and AI Mode | `https://raw.githubusercontent.com/lucasvhol/untranslate-web/main/filters/ublock-origin-no-ai.txt` |

Use the one-click links in [Quick install](#quick-install), or open **uBlock Origin → Dashboard → Filter lists → Import**, paste the URL and click **Apply changes**. For Google, YouTube and everything else, also install the [userscript](#userscript). uBO and the userscript don't overlap, so they're safe together. If you hide Google AI with the uBO No AI list, leave **Hide Google AI** off in the userscript.

### Keeping a translated page

Google Translate proxies and machine-translated Microsoft Learn pages redirect to the original even when you asked for the translation. To stay on one, add `#keep-translation` to the end of its address and press Enter. The choice is kept for that translated site in the current tab.

## How it works

- **URL cleanup.** Translation parameters are removed from links so sites open their original version.
- **Content restoration.** Original titles and text are put back when the page or a public endpoint provides them (Google's original/translated pair, YouTube oEmbed, Reddit thread slugs).
- **Original audio.** YouTube's audio track menu is switched from AI dubbing to the original track.
- **Redirects.** Translation proxies and machine-translated docs go to the original page.

Everything runs locally in the page. The only network requests made are to YouTube's own oEmbed endpoint on youtube.com, to look up original titles. No data goes to any third party.

## Compatibility

| Platform | Support |
|---|---|
| Tampermonkey, ScriptCat, Violentmonkey (Firefox) | ✅ Every feature, through the [userscript](#userscript) |
| AdGuard browser extension (Chrome, Edge) | ✅ With JavaScript rules allowed |
| Other AdGuard browser extensions | ⚠️ Depends on JavaScript rule support |
| AdGuard for Windows / macOS | ⚠️ Depends on filtering configuration |
| uBlock Origin | ⚠️ Reddit (and Google AI hiding) only, pair it with the userscript |
| Brave Shields, other blockers | ❌ Use the userscript |
| AdGuard DNS / AdGuard Home | ❌ No JavaScript rules |
| Violentmonkey on Chromium, Greasemonkey 4 | ❌ See [Userscript](#userscript) |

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
<summary><b>Nothing happens</b></summary>

<br>

**AdGuard:** check that AdGuard is on, the subscription is marked **Trusted**, and (on Chrome 138+) **Allow user scripts** is enabled for AdGuard.
**Userscript:** check that the script is enabled in your manager, that (on Chrome 138+) **Allow user scripts** is enabled for the manager, and that the module is on in **Settings**.
Reload the page afterward.

</details>

<details>
<summary><b>YouTube briefly shows a translated title</b></summary>

<br>

YouTube's servers send titles already translated, so each original is looked up with one oEmbed request per video after the page renders. It is not a browser cache problem. A title the filter has not seen yet is kept invisible for a short moment while its original loads, and originals are remembered for seven days in `localStorage` on youtube.com, so reloads show them before the first paint. Run `localStorage.removeItem('agOriginalTitles')` on youtube.com to clear that memory.

</details>

<details>
<summary><b>A site behaves unexpectedly</b></summary>

<br>

Turn off the modules for that site in the userscript **Settings**, or disable the AdGuard filter, and reload. If the problem goes away, please [open an issue](https://github.com/lucasvhol/untranslate-web/issues) with the debug log below. Turn experimental modules off first.

</details>

<details>
<summary><b>See what the filter is doing</b></summary>

<br>

Open the site, press <kbd>F12</kbd>, open **Console** and run:

```js
localStorage.setItem('agOriginalLanguageDebug', '1')
```

Reload and enable the **Verbose** log level. Lines starting with `[Untranslate Web]` show the version, active features and what was restored. Run `localStorage.removeItem('agOriginalLanguageDebug')` to turn it off.

</details>

<details>
<summary><b>Uninstall</b></summary>

<br>

Open **AdGuard → Settings → Filters → Custom filters** and remove the Untranslate Web subscriptions. In uBlock Origin, untick the lists under **Filter lists**. For the userscript, delete it in your userscript manager.

</details>

## Development

The readable sources are in `src/`. `build.py` compiles them into the AdGuard lists, the uBlock Origin lists and the userscript in `filters/`, which are committed so subscriptions can load them straight from GitHub.

```bash
npm ci                      # install jsdom for the tests
python build.py             # regenerate filters/
npm test                    # run the jsdom test suites
python build.py --check     # fail if generated files are out of date (CI runs this)
```

| Path | Purpose |
|---|---|
| `src/` | One source module per feature, for example `google-search.js`, `youtube-titles.js` |
| `src/lib/` | Shared helpers, pulled in with `/* @include lib/name.js */` |
| `src/userscript/` | Userscript-only runtime: settings storage, the settings panel, `GM_xmlhttpRequest` helper |
| `filters/` | **Generated.** The lists and userscript people subscribe to |
| `build.py` | Version, repository name, domain lists and the `MODULES` manifest that every target is built from |
| `tests/` | jsdom tests that run the compiled rules against simulated pages |
| `experimental/` | Add-on list with its own `src/`, `filters/`, build and tests, see [experimental/README.md](experimental/README.md) |
| `assets/` | Project icon |

Rules for contributors:

- Edit `src/` and `build.py`, never anything in `filters/`.
- A new module is one `Module(...)` entry in `MODULES`: its id, site, settings label, group (`main`, `extra`, `optional` or `experimental`), domains and source or CSS. The AdGuard lists, the userscript and the uBO lists all pick it up from there.
- Subscription URLs are permanent. raw.githubusercontent.com cannot redirect a moved file, so moving or renaming a list needs a generated copy at the old path for a transition period. Renaming the repository is different: GitHub redirects it. The repository name lives only in `GITHUB_REPO` in `build.py`.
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
