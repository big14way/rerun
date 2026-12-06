# Rerun

Assign a bug ticket to Rerun in Jira and it replays the reported steps in a real browser, then attaches the
screen recording or says exactly where it could not reproduce.

Built for Atlassian Codegeist 2026 (Apps for Software Teams, Best Agents). Work in progress.

## What it does

1. A developer or tester picks **Rerun** on a bug work item (the Agents button, or the assignee field).
2. The agent reads the report and writes the reporter's steps in a small step language. It looks at the real
   page first, so it uses the names of the buttons and fields that are actually there.
3. A fresh browser runs the steps while the screen is recorded.
4. The work item gets the video, a picture of the last screen, and a comment with one of four results:
   - **Reproduced**: every step ran and the page showed what the report said was wrong.
   - **Not reproduced**: every step ran and the page did not show it.
   - **Could not run the steps**: which step failed, why, and what is on the page instead.
   - **Recorded, not checked**: the report gave nothing that can be checked as text.

If the report has no web address, Rerun does not guess one. It leaves a comment asking for it.

## How it is built

- `app/` is the Forge app: a Rovo agent with three actions (`look-at-page`, `replay-bug`,
  `report-missing-details`). The agent uses Rovo's own model. The result is decided by code, not by the model.
- `host/` is the browser service, a Vercel project: headless Chromium driven through the accessibility tree,
  a screen recorder, and a demo shop with bugs planted on purpose (`/shop`). It accepts calls from the Forge
  app only (Forge's signed invocation token), opens public web addresses only, and Rerun only sends it
  addresses that are written in the work item.

## Step language

```
open https://example.com/shop
click "Add to cart" number 1
type "2" into "Quantity"
select "Lagos" in "State"
press Enter
wait 2
bug if text "NaN"
bug if no text "Order placed"
```

## Limits today

- Public web pages only. Pages behind a login are not supported yet.
- A run must fit in about 20 seconds, so long reports may not finish.
- The first page's main frame only (no iframes).

## Run the tests

```
cd host
npm install
LOCAL_CHROME="/path/to/a/Chromium/or/Chrome/binary" FFMPEG_PATH="$(which ffmpeg)" npm test
```

The tests start the demo shop on a local port and run real steps in a real browser.
