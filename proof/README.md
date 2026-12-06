# Proof run

This folder holds the test of Rerun on 25 bug reports, run through the real app in Jira.

## What is tested

- `shop-reports.json`: 20 reports written against the demo shop at https://rerunhq.vercel.app/shop.
  **We planted the shop's bugs and we wrote these reports.** They are written the way reports arrive:
  full steps, names the reporter got wrong, a step left out, a one-line complaint, bugs that are not
  there, and one report with no web address.
- `real-reports.json`: 5 bug reports that other people filed in public trackers against public web pages.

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
