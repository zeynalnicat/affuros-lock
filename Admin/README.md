# Affuros Lock 1.7 · Browser administrator setup for macOS

Installing the extension alone leaves the browser controls available. These optional policies apply outside the extension. They cannot enforce access in another browser, an unconfigured profile, a private window where extensions are unavailable, or against someone with administrative control. Keep the recovery password available. Use a separate standard macOS account for anyone who should have limited access.

## Zen

1. Install the signed XPI over your existing copy, enable it and check your PIN. To protect WhatsApp, choose Selected websites, save with the PIN, then press Option + L at web.whatsapp.com. Changing modes clears previous selections.
2. Check about:policies for existing management. If there are other policies, have the administrator merge the Affuros ID into the existing Extensions.Locked list. The included policies.json shows the exact policy. Do not edit a signed macOS application bundle.
3. On an unmanaged Mac, open Affuros-Lock-Zen.mobileconfig, review the profile in System Settings under Device Management or Profiles, then approve it only if you want the system-wide policy. It is an unsigned, removable local profile. On managed devices, an administrator can deploy the included preferences for app.zen-browser.zen. No credentials or remote management enrollment are included.
4. Fully quit Zen and reopen it. Verify Extensions under Active in about:policies, then confirm Affuros Lock is enabled and neither disabling nor removal is available in about:addons. If either action is available, enforcement is inactive. The Zen 1.28b policy handler blocked both permissions in an isolated test. Loading the profile through macOS has not been verified.
5. To undo, remove only this profile in Device Management and restart Zen, or have the administrator withdraw the Affuros entry. An administrator can always reverse this control.

## Google Chrome

The unpacked folder is for local use. Chrome cannot force-install it from a folder or ZIP. For off-store deployment on macOS, Google requires MDM, MCX domain management or Chrome Enterprise Core enrollment. The administrator must have a consistently signed CRX and an HTTPS update manifest or use a Web Store item. A new extension ID creates a separate installation with its own PIN and settings.

Generate the profile from this directory using Python 3 with the real managed deployment values. Replace both placeholders.

    python3 make-profile.py Chrome --extension-id YOUR_PRODUCTION_EXTENSION_ID --update-url https://YOUR_HOST/updates.xml

Review the generated Affuros-Lock-Chrome.mobileconfig and merge with existing ExtensionInstallForcelist entries before deployment. Deploy through device management or use the equivalent force-install policy in Chrome Enterprise. Check chrome://policy for an accepted policy and chrome://extensions for managed status and unavailable remove and disable controls. Withdrawing a force-install rule can uninstall the extension and clear its data. Keep recovery information separately. This template has been syntax tested only.

## Lock recovery

Enforcement stops while disabled. After re-enabling, a protected website asks for a PIN again even if previously open. Zen stores individual tab locks in the tab session. Chrome compares local salted URL fingerprints and tab positions for locked, selected and exempt tabs. Duplicate tabs, changes to addresses or layout, and discarded pages can affect restoration. Reload the page if the old PIN screen is unresponsive after an update. Chrome uses the scripting permission to reconnect its cover to open pages. Uninstalling or clearing browser data can erase rules. A PIN cover hides page content visually and does not encrypt it.

[Mozilla policy documentation](https://firefox-admin-docs.mozilla.org/reference/policies/extensions/) · [Chrome policy documentation](https://chromeenterprise.google/policies/#ExtensionInstallForcelist)
