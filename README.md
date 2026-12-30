# Affuros Lock

Cover a website or tab with a six-digit PIN in Zen, Firefox or Chrome. Choose when the cover returns, from the moment you switch tabs to an hour later.

[Mozilla Add-ons](https://addons.mozilla.org/en-US/firefox/addon/affuros-lock/) · [Chrome source](Chrome/) · [Chrome privacy policy](https://affuros-lock-privacy.wisetangerine32.chatgpt.site) · [Development guide](DEVELOPMENT.md)

| PIN screen | Lock settings |
|:---:|:---:|
| ![A locked tab with the PIN field and Unlock button in the Vesper theme](Chrome-Store/chrome-lock.png) | ![Selected websites mode with immediate locking on tab switch](Chrome-Store/chrome-settings.png) |

## Install

- **Zen and Firefox** — Visit the [Mozilla listing](https://addons.mozilla.org/en-US/firefox/addon/affuros-lock/). If the latest version is still under review, download the [Mozilla-signed 1.7.0 XPI](https://github.com/zeynalnicat/affuros-lock/releases/download/v1.7.0/AffurosLock-1.7.0.xpi). Open `about:addons`, click the gear and choose **Install Add-on From File**.
- **Chrome** — Download and extract the [Chrome 1.7.0 ZIP](https://github.com/zeynalnicat/affuros-lock/releases/download/v1.7.0/AffurosLock-Chrome-1.7.0.zip). Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked** and select the extracted folder containing `manifest.json`. Keep that folder in place.

No administrator profile or account is required for normal use. Choose your own six-digit PIN and a recovery password of at least 12 characters. Keep the recovery password somewhere safe.

## Protect a website

Open the extension’s **Lock settings**, choose **Selected websites** and save with your PIN. Visit the site and press **Option + L** on Mac or **Alt + L** on Windows and Linux. Protecting `web.whatsapp.com`, for example, covers every path on that hostname across tabs and browser restarts. Other subdomains are separate.

| Action | macOS | Windows and Linux |
|---|---|---|
| Lock the website or tab | Option + L | Alt + L |
| Stop protecting it | Option + U | Alt + U |

Enter your PIN to reveal the page. If you use the stop shortcut while locked, confirm with your PIN once to remove the rule.

## Choose a mode

| Mode | What gets covered |
|---|---|
| Selected websites | Every new visit or reload on a protected hostname |
| Manual only | The current tab when you lock it |
| Selected tabs | Just the tabs you mark, even with multiple copies of a page |
| All tabs | Every supported tab you leave, except those you exclude |

For automatic locking, choose immediate protection or a delay of 10 seconds to one hour. Returning before the deadline cancels the timer. Switching modes clears previous selections and exceptions. The toolbar offers Vesper, Bloodrose and Ivory themes.

## Privacy and limits

Affuros Lock hides page contents visually. It does not encrypt pages, hide titles or URLs, or mute audio. Browser settings and other restricted pages cannot be covered. PIN and recovery checks run locally. Disabling the extension pauses protection. Re-enabling it restores protected websites and remembered locks. Chrome’s individual tab matching can be affected by duplicate pages or changed addresses.

Restricting removal requires an optional [administrator policy](Admin/README.md). Use the device screen lock when leaving a computer unattended.

## Source

[Zen and Firefox 1.7.1](Zen-Firefox/) is the public submission. [Zen 1.7.0](Zen-Direct/) is the direct-install build. Only their version numbers differ. [Chrome 1.7.0](Chrome/) uses Manifest V3. Run `python3 package.py` to create unsigned browser packages.
