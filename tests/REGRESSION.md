# Browser regressions

Use a disposable Firefox profile with the release XPI, a one-minute default and pinned protection off. Allow a full minute after each tab is both loaded and in the background. Leave the dashboard selected. Check both pages opened before installation and fresh navigations.

| Page or action | Expected |
| --- | --- |
| en.wikipedia.org/wiki/List_of_stock_characters with default appearance controls | Unloads without reporting edits |
| developers.openai.com/plugins/build/extensions with theme preselected | Unloads without reporting edits |
| Reddit thread with a populated hidden g-recaptcha-response textarea and cleared reddit-search-large search | Unloads without saving the challenge or reporting edits |
| Enter an unsent rich text comment on the same thread | Remains loaded even with a hidden challenge response |
| Reddit thread with a script-populated g-recaptcha-response without an ID or with a layout box | Unloads without saving the token, including after a synthetic change |
| Dispatch input on an empty hidden Reddit textarea with an empty default | No edit reported |
| Type in a visible textarea and then hide it | Hidden textarea changed, stays loaded |
| Type into a challenge textarea in a fixture and hide it | Trusted edit keeps the tab loaded |
| On a non-Reddit page script-fill hidden and read-only textareas, trigger input on a blank search box and set a CAPTCHA response | Unloads without saving those controls |
| Switch off in the popup with pending timers, restart and check the dashboard | Paused across windows, gray icon, no scheduled checks or frame listeners. Session backups expire on browser exit |
| Switch on in the dashboard | Popup reflects enabled, mint icon returns and timers start from zero |
| Open and navigate local pages while paused, then re-enable and repeat twice | No frame responds to ready while paused. Exactly one registration after each resume |
| Reopen a saved draft while paused in the same session | Recovery waits until re-enabled, conflicting edits remain untouched |
| Disable in 0.4.2, install 0.4.3 over it and restart | Paused state persists. No content registration or unload alarm |
| TV Tropes with empty child frames | Inspected frames permit unloading |
| Pause a YouTube watch page and seek to the midpoint | Unloads and returns to that position without starting playback |
| Leave a watch page without player metadata | Missing metadata by itself does not block unloading |
| Keep media playing, including muted playback with metadata | Remains loaded. Pausing triggers another check when overdue |
| Change a checkbox or radio in a regular form | Stays loaded while edits are unsupported |
| Type into a supported empty textarea | Snapshot at timeout, restore on return |
| Private or inaccessible document | Skip without discarding edits |

Record the specific dashboard reason when a tab stays loaded. Native manual discards bypass these checks. Do not save website contents or browser profiles in the repository.

## Background activity comparison

On December 16, 2026, disposable headless Firefox Nightly profiles ran 0.4.2 and 0.4.3 with 10, 50 and 100 total tabs. Each profile contained a dashboard and blank tabs. Local test copies counted queue submissions, background tabs.query calls and background tabs.get calls. After setup, measure one second idle, then toggle one blank tab's pinned state ten times and allow 1.2 seconds to settle. Repeat while paused. Do not include counters in a release.

Each tab count produced the same result. Both versions recorded zero operations in the idle sample.

| Version and switch | Queued jobs | All-tab queries | Individual reads |
| --- | ---: | ---: | ---: |
| 0.4.2 on | 10 | 10 | 0 |
| 0.4.3 on | 10 | 0 | 10 |
| 0.4.2 off | 10 | 0 | 0 |
| 0.4.3 off | 0 | 0 | 0 |

These counts cover the background scheduler during this workload. They exclude dashboard rendering and do not measure CPU or memory use.

## YouTube share URLs

Pause a watch page with a stale timestamp, seek to another point, and let the extension unload it. On return compare currentTime with the saved position, ensure the URL has one t parameter rounded down to whole seconds, and check that Back still reaches the preceding page. Repeat at zero, after completion and with list and index query parameters. Check that an immediate manual seek wins over startup correction. The isolated smoke build reports timestamps=true when URL and finished-position assertions pass.
