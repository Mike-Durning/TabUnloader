# Tab Unloader 0.4.3

Firefox desktop 140+ • Rust/Wasm policy • TypeScript with Oxc • No Node or npm

## Install once in Firefox Nightly

[Latest GitHub release](https://github.com/Mike-Durning/TabUnloader/releases/latest) · [Release notes](releases/v0.4.3.md)

For a Nightly profile that permits unsigned extensions, save any drafts and install the versioned XPI from Manage Extensions → gear menu → Install Add-on From File. Leave automatic updates enabled. Install over the previous version to keep preferences. Builds before 0.4.0 lack an update URL and require one manual upgrade. Temporary installations do not survive a restart. Standard Firefox requires a Mozilla signature. These releases are unsigned.

Firefox periodically reads the latest GitHub release's updates.json, checks compatibility, and verifies the downloaded package using its SHA-256. This trusts the GitHub repository and its maintainers. The hash is not a publisher signature. The dashboard's **Check for Updates** reads the same feed on demand. Firefox owns installation. To ask Firefox to check immediately use Manage Extensions → gear menu → Check for Updates. Update requests contact GitHub and its asset delivery servers without sending tab or draft data.

Turn **Automatic unloading** off in the toolbar popup or dashboard to pause monitoring in every window. The toolbar moon turns gray, the dashboard stops listing live tabs, and automatic draft and playback recovery pauses. The setting persists across restarts. Turning it back on restores the mint icon, starts fresh timers and resumes eligible recovery. Existing session backups survive a pause but expire when Firefox exits. If you close a tab during a pause, its backup is removed when monitoring resumes or the browser session ends. To disable the extension entirely, use Firefox’s Manage Extensions page.

Open the toolbar popup for a 1–1440 minute timer (default 1 minute) and pinned tab protection (off initially). The selected tab of each window stays loaded. Open the dashboard to review tab states and edit exact hostnames. Choosing Use default removes a rule. Never unload exempts a site, Fast sets a minute, and Custom sets a site-specific duration. The tab menu offers shortcuts. Native manual unload bypasses our snapshot and measurement steps.

Normal automatic unloading checks HTTP(S) pages, including accessible frames, at the deadline. The timer begins only once both inactive and fully loaded. Activation, navigation and reloading cancel elapsed time. Protected or uncertain tabs show “Awaiting event” without a retry timer. Media pause/end, audible or sharing changes, exiting picture-in-picture and forgetting a draft can trigger a new check. If Firefox cannot report a relevant event, the tab may remain loaded until you revisit it. Audio, detected playback, sharing and unsupported edits prevent unloading. Cross-origin or restricted content may keep pages loaded.

## YouTube

Missing metadata alone does not prevent an unload. When no position is available, normal page loading applies. On supported YouTube watch pages, the extension saves the video ID and playback time in session memory before automatic unload. On a matching reload it seeks to the saved time, or zero for a finished video. It replaces the current history entry with a shareable whole-second timestamp (for example, 8:23 becomes t=503s) while preserving the fractional player position, playlist and unrelated parameters. Zero or finished positions clear old timestamps. This runs on restoration only. It never calls play or changes the clipboard. Site autoplay preferences still apply. Ads and live streams are skipped. This relies on YouTube’s current player markup and is best effort.

## Drafts

Across sites, empty text controls with empty defaults and script-filled hidden, disabled, read-only or CAPTCHA text controls no longer hold a tab open. A hidden value can be lost if the extension never observed user input, including before installation. On edit, page scripts mark the changed element. Eligible named or identified plain text fields and text areas with empty defaults can be copied at the deadline (up to 32 fields and 32,768 UTF-16 units). Filters for sensitive fields are heuristic. Pin and protect important pages or exempt their host. Do not rely on this for critical drafts.

The extension attempts one automatic restore on return to a reloaded tab at the same URL. It checks field identities and avoids conflicting text. Pages may react to restored input. It never calls submit. If automatic recovery fails, inspect the EDIT badge and popup. Text, field identifiers and the exact URL are held in session storage. Closing the tab, removing the extension or exiting Firefox loses the backup. Private browsing is excluded.

## Optional Windows RAM measurement

Version 0.4.3 omits the nativeMessaging permission, disabling measurement even with a saved preference. The sampling code and the optional helper remain available for future experiments. To re-enable them in a separate build, add nativeMessaging to manifest permissions and repackage. In that build measurement defaults to on for Windows unless you saved a different choice. Use Measure Firefox RAM on the dashboard to opt out. The one-second sample is an estimate and does not guarantee memory has settled. The helper reads the sum of private working sets for all firefox.exe processes, across profiles. It accepts only a fixed sample request. No URLs, titles or text are passed. A missing or incomplete sample yields no measurement. The before sample follows eligibility checks. The after sample is about one second after confirmed discard. Positive differences mean a drop, negative differences an increase. Session net is the signed sum of paired events, not current free memory. The table retains the latest 100 events.

Build with cargo build --release -p tab-memory. Copy crates/memory/local.tab_unloader.example.json to crates/memory/local.tab_unloader.json and set its path to your own executable. Firefox discovers the helper using the default string value of HKCU\Software\Mozilla\NativeMessagingHosts\local.tab_unloader pointing at the absolute path of crates\memory\local.tab_unloader.json. The dashboard switch checks availability. Registration is optional and separate from installation.

## Development

- cargo test --workspace
- cargo run -p xtask -- package
- cargo run -p xtask -- verify

Install the wasm32-unknown-unknown target first. Rust dependencies are locked. The build transpiles TS without a TypeScript type check. See ARCHITECTURE.md for state ownership.

For disposable testing only, run cargo run -p xtask --bin fixture and open exactly four tabs at http://127.0.0.1:18362 with paths /draft, /protected, /plain and /active. Type synthetic text into the first two textareas. Build with cargo run -p xtask -- smoke and temporarily load .local/test-only.xpi. It opens the dashboard, pins /plain, enables pinned protection, tests site overrides and reports outcomes on a loopback result tab after 72 seconds. A synthetic backup keeps /active parked until the test clears it. Expect detached=true, switch=true, timestamps=true, parked=true, /plain awake, /protected blocked, /active unloaded and /draft unloaded-saved. Return to /draft and verify its text. Never load this test build in a personal profile.

## License

Mozilla Public License 2.0. See LICENSE.

## Publishing

Use a three-part increasing version in the extension manifest and tab-policy Cargo.toml. Keep the Gecko ID and update URL stable. Add releases/vVERSION.md, run the workspace tests and package verification, review the files, then push the release commit to main. Run `cargo run --locked -p xtask -- publish` with the authenticated GitHub CLI. The command checks clean main against Mike-Durning/TabUnloader, builds the XPI and feed, and publishes both in the same release. Every latest release must include updates.json. Do not retag or overwrite a published version.

For a public verification, download https://github.com/Mike-Durning/TabUnloader/releases/latest/download/updates.json without authentication. Fetch the versioned XPI in update_link and compare SHA-256 to update_hash.
