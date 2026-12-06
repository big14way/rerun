# Proof run

This folder holds the test of Rerun on 25 bug reports, run through the real app in Jira.

## What is tested

- `shop-reports.json`: 20 reports written against the demo shop at https://rerunhq.vercel.app/shop.
  **We planted the shop's bugs and we wrote these reports.** They are written the way reports arrive:
  full steps, names the reporter got wrong, a step left out, a one-line complaint, bugs that are not
  there, and one report with no web address.
- `real-reports.json`: 5 bug reports that other people filed in public trackers against public web pages.
  How they were chosen is at the end of this page.

Each report has an expected result, written down and committed **before** the report was run:

| Expected | Meaning |
|---|---|
| `reproduced` | The bug is in the page. Rerun should say "Reproduced". |
| `not-reproduced` | The bug is not in the page. Rerun should say "Not reproduced". |
| `could-not-run` | The report uses something the page does not have. Rerun should say which step failed. |
| `asks-for-address` | The report gives no web address. Rerun should ask for it and open nothing. |

## How a report is run

1. A Bug work item is created in Jira with the report's summary and description, nothing else.
2. The work item is assigned to Rerun. The agent (Rovo's own model) reads it and writes the steps.
3. One click on Confirm. Nobody edits the steps.
4. The result is whatever Rerun's comment on the work item says.

## How it is scored

A report counts as right only when the result in Rerun's comment equals the expected result. Each report
is run once. A second run is made only when the first did not finish (no comment at all), and that is
recorded. Wrong results are listed in `RESULTS.md` with the step and the reason. A "Reproduced" on a bug
that is not there is the worst kind of error and is listed first.

One rule was added after the runs, and it only makes the count stricter: a result that matches for a reason
that proves nothing is **not counted** as right. That happened once (R5).

## How the five public reports were chosen

A search of public trackers (TodoMVC, Choices.js, react-select, OpenStreetMap, GOV.UK Frontend, htmx,
Bootstrap, MUI and others) produced ten candidates, ordered by how well they met these conditions: a real
report with a permanent link; a page that is public today with no login; steps made of ordinary actions;
a wrong result that shows as text; not specific to one browser other than Chrome.

From that list we took the first five, in order, that passed two more tests:

1. Rerun has the actions the steps need (no double-click) and the wrong result can be seen as text anywhere
   on the page. This removed Bootstrap #42340 and MUI #38022 (the text is also elsewhere on the page) and
   TodoMVC #1801 (needs a double-click).
2. We could do the steps by hand first, in an ordinary browser, to know the true answer before Rerun ran.
   OpenStreetMap #4950 and htmx #715 were dropped here: on the day, their pages would not finish loading
   on the network we checked from. That says nothing about Rerun either way.

The expected result of each report is what we saw by hand, not what the tracker says. Two of the five are
marked fixed in their trackers but still happen on the live example pages.

Each work item contained the report's own title and text as filed. Where the report did not give a web
address (R3, R4) or gave one that no longer exists (R5), we added one line, "Page:" and the address,
because Rerun only opens addresses that are written in the work item. `real-reports.json` holds a link and
a one-line summary of each report, not its text.
