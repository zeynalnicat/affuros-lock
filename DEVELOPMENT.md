# Affuros Lock · Source files

Each browser folder is complete and independent. The extension uses plain JavaScript, HTML and CSS. No compilation, npm packages or external service is needed.

- **Zen-Firefox** contains the public Mozilla submission, version 1.7.1 (Manifest V2).
- **Zen-Direct** contains the source of the directly distributed Zen 1.7.0 installer. Only the manifest version number differs from the public submission.
- **Chrome** contains the Chrome 1.7.0 extension (Manifest V3).
- **Admin** contains the optional policy configuration, macOS profile generator and deployment guide. Normal use needs no profile.
- **Privacy-page** contains the static Chrome privacy page and icon.
- **Chrome-Store** contains draft listing materials and screenshots from the earlier submission preparation. Review these before publication. The 1.7 Chrome build also uses scripting to reconnect the PIN cover to open tabs.

## Development

Use a separate test browser profile. In Zen or Firefox, open about:debugging#/runtime/this-firefox, choose Load Temporary Add-on and select the desired manifest.json. In Chrome, open chrome://extensions, enable Developer mode and choose Load unpacked, then select Chrome.

Run `python3 package.py` to create unsigned ZIPs in build. The ZIPs contain the extension files at the archive root. Mozilla signing is separate. The combined source ZIP is for development only.

## File guide

- manifest.json declares permissions, commands and entry points.
- background.js manages tab and website rules, timers, lock persistence, PIN checks and recovery.
- cover.js displays the page cover. The pin files implement its PIN frame.
- The panel files implement setup, toolbar controls and recovery. The settings files control modes and delays.
- themes.js defines the palettes. lock.svg and Chrome PNGs provide icons.

## Quick test

1. Set a six-digit test PIN and a recovery password of at least 12 characters.
2. Choose Selected websites. Press Option + L on macOS or Alt + L elsewhere on a supported website. Confirm a second tab on the same hostname locks and a different hostname stays open.
3. Close and reopen the protected site, then disable and re-enable the extension. Check for the PIN after re-enabling. Refresh if an old cover is unresponsive.
4. Press Option + U or Alt + U while locked. A wrong PIN should keep protection active. The correct PIN should remove the rule. Reopen the site to check.
5. Test Selected tabs with two copies of the same page. Mark one and verify switch timing and independent unlocking.

The cover provides visual privacy. Protection pauses while disabled. Website rules apply to exact hostnames. Changing modes clears saved selections and exceptions.
