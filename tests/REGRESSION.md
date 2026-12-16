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
| Switch off in the popup with pending timers, restart and check the dashboard | Disabled across windows, no scheduled checks, saved drafts still available |
| Switch on in the dashboard | Popup reflects enabled and timers start from zero |
| TV Tropes with empty child frames | Inspected frames permit unloading |
| Pause a YouTube watch page and seek to the midpoint | Unloads and returns to that position without starting playback |
| Leave a watch page without player metadata | Missing metadata by itself does not block unloading |
| Keep media playing, including muted playback with metadata | Remains loaded. Pausing triggers another check when overdue |
| Change a checkbox or radio in a regular form | Stays loaded while edits are unsupported |
| Type into a supported empty textarea | Snapshot at timeout, restore on return |
| Private or inaccessible document | Skip without discarding edits |

Record the specific dashboard reason when a tab stays loaded. Native manual discards bypass these checks. Do not save website contents or browser profiles in the repository.

## YouTube share URLs

Pause a watch page with a stale timestamp, seek to another point, and let the extension unload it. On return compare currentTime with the saved position, ensure the URL has one t parameter rounded down to whole seconds, and check that Back still reaches the preceding page. Repeat at zero, after completion and with list and index query parameters. Check that an immediate manual seek wins over startup correction. The isolated smoke build reports timestamps=true when URL and finished-position assertions pass.
