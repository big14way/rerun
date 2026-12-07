# Rerun

Rerun is a Rovo agent for software teams: assign it a bug ticket in Jira and it replays the reported steps
in a real browser, then attaches the screen recording or says exactly where it could not reproduce.

[Demo video (1:54)](https://youtu.be/CppjPIgqV2w) · [Install it on a Jira site][install] ·
[The demo shop it is tested on](https://rerunhq.vercel.app/shop) ·
[Results on 25 bug reports: 22 right](proof/RESULTS.md)

A Forge app with a Rovo agent, built for Atlassian Codegeist 2026 (Apps for Software Teams, Best Agents).

## The problem

A bug report arrives as a few lines of free text. Before anyone can fix it, somebody has to open the page,
follow the steps and find out whether it still happens. Often it does not, or the steps are wrong, and that
person's time is gone. Rerun does that first pass and leaves the evidence on the ticket.

## What is different

Bug recorders need a person to capture the bug while it happens. Rerun starts from the written report:
nobody records anything, and it runs the steps instead of handing someone a test script to run. Its
answer is one of five fixed results decided by code, with the recording attached, so a wrong "Reproduced"
can be seen and counted (see [Does it work?](#does-it-work)).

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

Rerun's comment on a work item (from the production install, 7 Dec 2026):

![Rerun's comment: Reproduced, with each step ticked](docs/comment-reproduced.jpg)

And when a report names a button the page does not have:

![Rerun's comment: Could not run the steps, naming step 2](docs/comment-could-not-run.jpg)

## Try it

You need a Jira Cloud site with Rovo, and to be a site admin on it. There is nothing to configure: no keys,
no settings page, no other app to install.

1. **[Install Rerun on your Jira site][install]** (the site needs Rovo; you must be a site admin).
   The install page asks you to pick the site and approve what the app may do: read and write Jira work
   items, and reach its browser host at `rerunhq.vercel.app`.
2. Open the space you want to try it in, open Rovo chat, pick the **Rerun** agent and choose **File three
   sample bugs for me to try**. The confirmation shows the space key it will use; confirm once. Rerun
   creates three bug work items there, written against its public demo shop.
3. Open the first one, click **Agents**, pick **Rerun**, and confirm once. In about a minute the work item
   has a video and a comment saying "Reproduced".
   Nothing has to be switched on for this: on a site with Rovo, Jira lists an installed agent under
   **Agents** and as an assignee. A newly installed agent can take a few minutes to show up; search for
   it by name.
4. Do the same on the other two. One says which step could not be run; the other says "Not reproduced".
5. Write your own bug against the demo shop, https://rerunhq.vercel.app/shop, or against any public web
   page, and give it to Rerun. The shop has ten bugs planted on purpose; they are marked `Seeded bug` in
   [`host/public/shop/shop.js`](host/public/shop/shop.js).

**Without a Jira site:** the browser half runs on its own. The host tests start the demo shop on a local
port and run real steps in a real browser (they check the results, they do not make videos). Needs
Node 22; newer versions work too, and npm prints an engine warning. The second line downloads Chrome for
Testing into `/tmp/rerun-browser` (about 400 MB on disk); to use a Chrome you already have, set
`LOCAL_CHROME` to its path instead.

```
git clone https://github.com/big14way/rerun && cd rerun/host && npm install
npx @puppeteer/browsers install chrome@stable --path /tmp/rerun-browser
LOCAL_CHROME="$(find /tmp/rerun-browser -type f \( -name 'Google Chrome for Testing' -o -name chrome \) | head -1)" npm test
```

You should see `pass 19`, `fail 0` in under a minute.

The Forge app's own tests cover the check that an address is written in the work item:

```
cd ../app && npm install && npm test
```

You should see `pass 9`, `fail 0`.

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

[`proof/recordings/`](proof/recordings) has three recordings to look at without installing anything: the
steps the agent wrote for shop reports S01, S08 and S16, run again by the live browser service on
7 Dec 2026. The recordings from the count itself are attached to work items on our own Jira site, which
is not public.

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

## How this meets the Codegeist brief

| Requirement, in the rules' words | Where it is met |
|---|---|
| "build an app using Atlassian's Forge platform and integrate with at least one Atlassian product or platform capability" | [`app/manifest.yml`](app/manifest.yml): a Forge app for Jira with a Rovo agent. It reads the work item and writes the attachment and comment through the Jira REST API. |
| "Include a demonstration video" under five minutes, "publicly visible on YouTube" | [Demo video, 1:54](https://youtu.be/CppjPIgqV2w). It shows the production install on a Jira site with Rovo. |
| "Provide access to an installation link" | [Installation link][install], step 1 of [Try it](#try-it). |
| "Include all necessary instructions to get the app working properly in a judges environment" | [Try it](#try-it). The app has no configuration; the site needs Rovo. |
| "Explain how your project meets the main technology requirement" | [What Atlassian's platform does here](#what-atlassians-platform-does-here). |
| Category: Apps for Software Teams, "issue triage that actually understands what matters" | Reproducing a bug report is the first step of triage. See [The problem](#the-problem). |
| Bonus: Best Agents, "a Forge app including the rovo:agent module" | One `rovo:agent` module (`rerun-agent`) and four `action` modules in [`app/manifest.yml`](app/manifest.yml). It works when assigned a work item and in Rovo chat. |
| "not just a shallow wrapper or a single hardcoded demo path" | It runs on pages we did not write: 5 public reports from other projects' trackers are in the count. [`proof/RESULTS.md`](proof/RESULTS.md). |
| "a credible, specific case for solving a real problem for a real audience" | [Does it work?](#does-it-work): 25 reports, expected results committed before the runs, misses listed. |

### What Atlassian's platform does here

- **Rovo** reads the bug report and writes the steps, using Rovo's own model. Rerun has no model key of
  its own; without Rovo there is nothing to turn a free-text report into steps.
- **Rovo's confirmation step** is the one click before a run, and assigning a work item to the agent is
  how a run starts.
- **Forge functions** carry out the four actions and check that the address is written in the work item.
- **Forge Remote** signs each call to the browser service; the service refuses any call that is not signed
  for this app.
- **Jira REST API** (`read:jira-work`, `write:jira-work`) is how the recording, the picture and the result
  comment reach the work item, where the whole team sees them.

Not done: pages behind a login, a Marketplace listing, and "Runs on Atlassian" (the browser runs on an
outside server, so the app is not eligible for it).

## Built with

Atlassian Forge (Rovo agent and actions, Forge Remote, Jira REST API), Node.js, Puppeteer with
`@sparticuz/chromium`, ffmpeg, Vercel.

[install]: https://developer.atlassian.com/console/install/7d8b74e9-a700-482b-b10d-934143a62846?signature=AYABeGt9RxgptK5CCWz12lV9Bv4AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBVk7yVMoEAmT8Wy%2FdXXcDLQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDKVg1MwzjcyYRFgS2wIBEIA7QyLhFT8MG45Kg97yQO%2FMgpBJxE0k%2BcCorTQJTADcYG5J5UCtDnTljBql3Al0V3g5K71lz%2FAqPoq5uoEAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFlE0fwyOqH9eOOnlrgc%2BhaAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMh3xw603yE0q85ScnAgEQgDsyaVN2e4l4hznc68GLplgLmA%2FbnZlZzwUNFlVqRQwkd7tDx%2BJEYmiJzQa2eihQgSGBHoddwQiHEDU%2BUAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAX6XJ%2BCHYNVH4ShdpC4g0YsAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAz89X8t2vRDoMyvJgECARCAO%2FAG2lG%2FQCgZrcO%2FY7Cc3BfeIV8jeInpYiDredzqh%2BYqs08ribzqPkvBXctiZlHqkhBxNi%2FLP%2BI9AtqfAgAAAAAMAAAQAAAAAAAAAAAAAAAAAEGKAzornev0k9eHPslmj5D%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKSt5ndSPsvwO5xn%2BWZx5HwVQY7paJKqF2CUB34V328Kweeq%2FEnb7Aj%2Fdw8dvOckXIdxEpurziBRlXMqAc9bEe4MAw%3D&product=jira
