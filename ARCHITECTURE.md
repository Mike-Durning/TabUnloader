# Tab Unloader
The Rust policy owns deadlines, timer precedence and the save/discard decision. Its numeric Wasm exports have no browser dependencies. Firefox loads one instance per background page. The TypeScript adapter serializes browser events, reconciles clocks and schedules one nearest-deadline alarm. Loading and activation invalidate clocks. Blocked clocks are parked until a protection event and excluded from the alarm minimum. Frame listeners notify the background on media state changes. YouTube watch positions stay in session storage keyed by tab and checked against the top frame video ID. Matching seek acknowledgments and tab closure clear positions. Due tabs are visited in sequence so memory samples do not overlap.

Settings are in storage.local. The popup, dashboard and menu use the shared settings contract. The background owns session clocks and observations. Frames track edit identities and revisions locally. Inspection occurs at eligibility time. A snapshot must be read back and the page rechecked before discard. The session backup is tied to the tab, URL and original document nonce. On returning to a newly loaded document, recovery checks targets before applying text. A failed restore retains a copy for manual review. The popup can explicitly forget it. Closing the tab clears its draft.

The manifest gates RAM sampling. Without nativeMessaging, settings force measurement off, controls are hidden and unloads skip the sample delay. The optional Windows process receives only a sample request and reports aggregate private working set bytes. No page identifiers leave Firefox. Recent rows are capped at 100. Session totals include all paired samples, with negative changes retained. An unavailable sample is never counted as zero.

The Cargo build compiles policy and transpiles TypeScript, then packages a fixed asset list. Only the smoke target includes fixture automation.
YouTube restoration seeks after player startup. The frame and background share a URL formatter to validate timestamp-only draft URL transitions. The page updates the existing history entry and briefly checks for delayed startup seeks. User interaction stops those checks.

Frame inspection distinguishes site controls from drafts. Across sites it filters unchanged empty text fields and site-managed hidden, disabled, read-only and challenge controls. A frame-local weak set preserves nonempty edits observed through trusted input even when a field later becomes hidden. Dashboard reasons identify control categories without copying field identifiers or contents.

The shared enabled setting defaults to true. The background invalidates in-flight inspections on switch changes, clears clocks and the scheduler alarm while disabled, and starts fresh timers when enabled. Recovery of prior drafts and playback positions remains independent.

## Updates

Firefox owns the installed update URL, package integrity checks and automatic upgrades. The dashboard uses a separate read-only GitHub metadata check with a bounded request. No page state enters the request. The release task takes version and compatibility from the manifest, hashes the XPI with SHA-256 and emits a single-entry feed. Only explicit publication from clean main creates a GitHub release containing both assets. The latest release URL is a compatibility contract across versions.
