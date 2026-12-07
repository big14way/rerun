# Privacy

Rerun is a Jira app. This page says what it reads, what leaves your site, and what is kept.

## What it reads

When you ask Rerun to replay a work item, it reads that work item's summary, description, environment
field and comments. It reads nothing else on your site, and nothing at all until it is asked.

## What leaves your site

One thing: the steps to replay. These are the page address written in the work item and what to click,
type and check there. They go to Rerun's browser host at `rerunhq.vercel.app`, which opens that public
page in a browser, records the screen, and sends the recording back.

Before calling the host, the app checks that the address is written in the work item. The host opens
public web addresses only. It accepts calls only from this app
(each call carries a token signed by Atlassian, which the host checks).

## What is kept

- **On your site:** one comment per replay, the recording and a picture attached to the work item, and two
  small notes on the work item (how many times Rerun has looked at the page, and the result of the last
  replay). If you ask for sample bugs, three sample work items. Deleting them is up to you.
- **On the host:** nothing after the run ends. No database, no files. The hosting company (Vercel) keeps
  its usual request logs: time, path and status.
- **In the app's logs:** what happened and how long it took. No work item keys, no steps, no page text.

Rerun stores no personal data.

## AI

The agent runs on Rovo, by Atlassian, under your site's own Rovo settings. Rerun uses no other AI
service.

## Questions

Open an issue: https://github.com/big14way/rerun/issues
