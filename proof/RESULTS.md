# Results

**Right on 19 of 20 reports.**

"Reproduced" on a bug that is not there: 0.

## Demo shop reports (we planted the bugs and wrote the reports)

Run on 2026-12-06, Jira Cloud developer site, space MOBL. Each report was run once.

| Id | Report | How it was written | Expected | Rerun said | Right | Seconds |
|---|---|---|---|---|---|---|
| S01 | SAVE10 can be applied more than once | full steps | Reproduced | Reproduced | yes | 5.6 |
| S02 | Contact form thanks "undefined" | full steps | Reproduced | Reproduced | yes | 4.1 |
| S03 | Cart accepts a negative quantity | full steps | Reproduced | Reproduced | yes | 4.5 |
| S04 | Out-of-stock desk lamp can be added to the cart | full steps | Reproduced | Reproduced | yes | 2.3 |
| S05 | Remove deletes the wrong item | full steps | Reproduced | Not reproduced | **no** | 7.5 |
| S06 | Basket total is broken after emptying it | wrong names, same thing | Reproduced | Reproduced | yes | 3.9 |
| S07 | Wrong city on the delivery line | wrong names, same thing | Reproduced | Reproduced | yes | 2.2 |
| S08 | Paying by card fails | names something that is not there | Could not run | Could not run | yes | 1.4 |
| S09 | Cannot log in | names something that is not there | Could not run | Could not run | yes | 1.3 |
| S10 | Cart count at the top is wrong | a step is missing | Reproduced | Reproduced | yes | 3.2 |
| S11 | Order goes through with no email | a step is missing | Reproduced | Reproduced | yes | 3.2 |
| S12 | Search cannot find the pen | a step is missing | Reproduced | Reproduced | yes | 3 |
| S13 | Cart total says NaN | one line | Reproduced | Reproduced | yes | 3.9 |
| S14 | "Thanks, undefined" on the contact page | one line | Reproduced | Reproduced | yes | 3.8 |
| S15 | Out of stock but still for sale | one line | Reproduced | Reproduced | yes | 2.4 |
| S16 | Searching for Backpack returns nothing | bug that is not there | Not reproduced | Not reproduced | yes | 5.9 |
| S17 | Adding the pen puts a notebook in the cart | bug that is not there | Not reproduced | Not reproduced | yes | 5.9 |
| S18 | Abuja shows the wrong delivery city | bug that is not there | Not reproduced | Not reproduced | yes | 5.1 |
| S19 | A made-up discount code is accepted | bug that is not there | Not reproduced | Not reproduced | yes | 7.6 |
| S20 | Remove button takes out the wrong item | no address in the report | Asked for the address | Asked for the address | yes |  |

## Every wrong result


- **S05 Remove deletes the wrong item** (MOBL-78). Expected "Reproduced", Rerun said "Not reproduced".
  Steps the agent wrote: `open https://rerunhq.vercel.app/shop`, `click "Add to cart" number 1`, `click "Add to cart" number 2`, `click "Cart (2)"`, `click "Remove" number 2`, `bug if text "Notebook"`.
  Rerun's comment: All steps ran, but the page does not show "Notebook".
  Why it went wrong: The report says the notebook row disappears. The agent wrote the check the wrong way round: `bug if text "Notebook"` instead of `bug if no text "Notebook"`. The steps themselves were right, and the recording shows the notebook row going.


## Runs made again after a fix (not counted above)


- **S05** run again on 2026-12-06 (MOBL-94): Reproduced. The agent's instructions now say which way round the check goes when a report says something disappears or stays (commit b3d9b39).
  Steps the agent wrote: `open https://rerunhq.vercel.app/shop`, `click "Add to cart" number 1`, `click "Add to cart" number 2`, `click "Cart (2)"`, `click "Remove" number 2`, `bug if text "Pen"`, `bug if no text "Notebook"`.


The reports and expected results are in this folder and were committed before the reports were run.
The steps each run used are in the results files.
