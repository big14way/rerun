# Rerun

Assign a bug ticket to Rerun in Jira and it replays the reported steps in a real browser, then attaches the
screen recording or says exactly where it could not reproduce.

A Forge app with a Rovo agent, built for Atlassian Codegeist 2026 (Apps for Software Teams, Best Agents).

## The problem

A bug report arrives as a few lines of free text. Before anyone can fix it, somebody has to open the page,
follow the steps and find out whether it still happens. Often it does not, or the steps are wrong, and that
person's time is gone. Rerun does that first pass and leaves the evidence on the ticket.

## What it does

1. On a bug work item, click **Agents** and pick **Rerun** (or set Rerun as the assignee).
2. The agent reads the report and writes the reporter's steps in a small step language. It looks at the
   real page first, so it uses the names of the buttons and fields that are actually there.
3. You confirm once. A fresh browser runs the steps while the screen is recorded.
4. The work item gets the video, a picture of the last screen, and a comment with one of these results:

| Result | Meaning |
|---|---|
| **Reproduced** | Every step ran and the page showed what the report said was wrong. |
| **Not reproduced** | Every step ran and the page did not show it. |
| **Could not run the steps** | A step failed. The comment says which one, why, and what is on the page instead. |
| **Recorded, not checked** | The report gave nothing that can be checked as text, so a person should watch the video. |
| **Not run** | The report gives no web address. Rerun asks for it and opens nothing. |

The result is decided by code from what the browser saw. The model writes the steps; it does not decide
the result.

## Try it

1. Install the app on a Jira site that has Rovo. *(Install link: added at submission.)*
2. Open Rovo chat, pick the **Rerun** agent and choose **File three sample bugs for me to try**. Confirm
   once. Rerun creates three bug work items in your space, written against its public demo shop.
3. Open the first one, click **Agents**, pick **Rerun**, and confirm once. In about a minute the work item
   has a video and a comment saying "Reproduced".
4. Do the same on the other two. One says which step could not be run; the other says "Not reproduced".
5. Write your own bug against the demo shop, https://rerunhq.vercel.app/shop, or against any public web
   page, and give it to Rerun. The shop has ten bugs planted on purpose; they are marked `Seeded bug` in
   [`host/public/shop/shop.js`](host/public/shop/shop.js).

## Does it work?

We ran it on 25 bug reports through the real app in Jira, one run each, with nobody editing the agent's
steps. The expected result of every report was committed to this repo before the report was run.

- **20 reports against the demo shop.** We planted those bugs and wrote those reports ourselves, in the
  ways reports really arrive: full steps, wrong button names, a step left out, a one-line complaint, bugs
  that are not there, and a report with no address.
- **5 reports that other people filed in public trackers** (Choices.js, react-select, TodoMVC, GOV.UK
  Frontend), run against the public pages they are about. For these, the expected result is what we saw
  when we did the steps by hand first.

**Right on 22 of 25. No "Reproduced" on a bug that was not there.**

| | Right | Of |
|---|---|---|
| Demo shop reports | 19 | 20 |
| Public reports | 3 | 5 |

The three it got wrong or that we do not count:

- A real bug in the shop called "Not reproduced": the agent wrote the check the wrong way round.
- A real bug in TodoMVC called "Not reproduced": the agent picked steps under which the bug changes
  nothing the check can see.
- A public report where "Reproduced" was the right answer but for a reason that proves nothing (the words
  it looked for were in a hidden part of the page all along). We do not count it.

After the count we fixed what caused each of the three and ran those reports again; all three now come
out right. The fixes: the agent's instructions on which way round a check goes; checks read only words a
person can see; controls the page left unnamed take the name of their label; and a new check for which
tab or filter is selected, because the TodoMVC report is about a filter that jumps back and no words on
the page show that (it took two more runs: the first still failed). Runs made after a fix are listed
apart in the results and are not in the 22.

The full table, the steps the agent wrote for every report, how the public reports were chosen, and what
went wrong are in [`proof/RESULTS.md`](proof/RESULTS.md) and [`proof/README.md`](proof/README.md).

## How it is built

```
Jira work item ──► Rovo agent "Rerun" (Rovo's own model)
                      │  look-at-page          reads the page, no recording
                      │  replay-bug            records, attaches, comments
                      │  report-missing-details
                      │  file-sample-bugs
                      ▼
                Forge functions (app/)  ──signed call──►  browser service (host/, on Vercel)
                      │                                     headless Chromium + screen recorder
                      ▼
            attachment + comment on the work item
```

- **`app/`** is the Forge app: one `rovo:agent` module and four `action` modules. Before any page is opened,
  the function checks that the address is written in the work item; the agent cannot send the browser
  anywhere else. Calls to the browser service use Forge Remote, so they carry a token signed by Atlassian.
- **`host/`** is the browser service. It finds buttons and fields through the browser's accessibility tree,
  the same names a screen reader would announce, so steps are written in words a reporter would use. It
  accepts calls from this Forge app only, opens public web addresses only (every request the page makes is
  checked), and stops a run before Jira's 25-second limit for an action, saying which step it reached.
- The video is built from the browser's own screen frames, with the step being run shown as a caption.

### Step language

```
open https://example.com/shop
click "Add to cart" number 2
type "2" into "Quantity"
select "Lagos" in "State"
press Enter
wait 2
bug if text "NaN"
bug if no text "Order placed"
bug if "All" is selected
bug if "Completed" is not selected
```

A name must match one thing on the page. If it matches several, the step fails and lists them; Rerun does
not guess.

## Limits today

- Public web pages only. Pages behind a login are not supported.
- A recorded run gets 14 seconds for its steps. Longer reports stop with "reached its time limit" and say
  at which step.
- A check is either words a person can see on the page, or which tab, filter or menu item is selected.
  Bugs that are only visual (colour, layout) end as "Recorded, not checked".
- The main page only: no iframes, no drag and drop, no file upload, no double-click.
- One confirmation click per run. Jira asks for it before an agent changes a work item.

## Run the tests

```
cd host && npm install
LOCAL_CHROME="/path/to/chrome-or-chromium" FFMPEG_PATH="$(which ffmpeg)" npm test

cd ../app && npm install && npm test
```

The host tests start the demo shop on a local port and run real steps in a real browser.

## Built with

Atlassian Forge (Rovo agent and actions, Forge Remote, Jira REST API), Node.js, Puppeteer with
`@sparticuz/chromium`, ffmpeg, Vercel.
