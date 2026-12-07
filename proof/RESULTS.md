# Results

**Right on 22 of 25 reports.**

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
## Public reports filed by other people

Run on 2026-12-06, Jira Cloud developer site, space MOBL. Each report was run once.

| Id | Report | How it was written | Expected | Rerun said | Right | Seconds |
|---|---|---|---|---|---|---|
| R1 | In the multiple select with remove buttons, select every choice, remove one, open the list again: the "No choices to choose from" message is said to stay. | public report, Choices-js/Choices #1247 | Not reproduced | Not reproduced | yes | 14 |
| R2 | Create a new option in the Creatable example, then type the same text again: the menu says "No options". | public report, JedWatson/react-select #5774 | Reproduced | Reproduced | yes | 9 |
| R3 | In the jQuery example, choose a filter and click "Clear completed": the list goes back to All. | public report, tastejs/todomvc #1869 | Reproduced | Not reproduced | **no** | 8.6 |
| R4 | Typing an emoji into the character count field uses up more than one character of the limit ("cat" plus one emoji counts as 5). | public report, alphagov/govuk-frontend #1104 | Reproduced | Reproduced | yes | 2.7 |
| R5 | In the Cities select, typing "lo" also lists cities that do not contain "lo", such as Leeds. | public report, Choices-js/Choices #895 | Reproduced | Reproduced | **not counted** | 3.8 |

## Every result that is wrong or not counted


- **S05 Remove deletes the wrong item** (MOBL-78). Expected "Reproduced", Rerun said "Not reproduced".
  Steps the agent wrote: `open https://rerunhq.vercel.app/shop`, `click "Add to cart" number 1`, `click "Add to cart" number 2`, `click "Cart (2)"`, `click "Remove" number 2`, `bug if text "Notebook"`.
  Rerun's comment: All steps ran, but the page does not show "Notebook".
  Why it went wrong: The report says the notebook row disappears. The agent wrote the check the wrong way round: `bug if text "Notebook"` instead of `bug if no text "Notebook"`. The steps themselves were right, and the recording shows the notebook row going.

- **R3 In the jQuery example, choose a filter and click "Clear completed": the list goes back to All.** (MOBL-97). Expected "Reproduced", Rerun said "Not reproduced".
  Steps the agent wrote: `open https://todomvc.com/examples/jquery/dist/`, `type "task 1" into "What needs to be done?"`, `press Enter`, `type "task 2" into "What needs to be done?"`, `press Enter`, `click "unnamed checkbox" number 2`, `click "Active"`, `click "Clear completed"`, `bug if no text "task 1"`.
  Rerun's comment: Not reproduced. All steps ran, but the page shows "task 1".
  Why it went wrong: The agent chose the Active filter and checked that "task 1" is still listed. It is listed under Active and under All alike, so the filter jumping back to All changes nothing the check can see. The bug shows with the Completed filter, where the list should stay empty.

- **R5 In the Cities select, typing "lo" also lists cities that do not contain "lo", such as Leeds.** (MOBL-99). Expected "Reproduced", Rerun said "Reproduced" (matches, not counted).
  Steps the agent wrote: `open https://choices-js.github.io/Choices/`, `click "Option groups" number 2`, `type "lo" into "Choose a city"`, `bug if text "Leeds"`.
  Rerun's comment: Reproduced. After step 3, the page shows "Leeds".
  Why it went wrong: The result matches, but it proves nothing, so we do not count it. The agent used a different select ("Option groups"), because the page gives the Cities select no name of its own. And the page keeps "Leeds" in a hidden list from the moment it opens, which Rerun's text check read as if it were shown. The same check said "Reproduced" with no steps at all.


## Things that happened during the runs


- **R1** (MOBL-95): Jira's agent called the replay action twice after one Confirm, so the work item has two comments and two recordings, both "Not reproduced". The first call took 22 seconds, close to Jira's limit.
- **R2** (MOBL-96): "unnamed combobox" number 2 is the report's "Creatable Example" (number 1 is the site's search box). Checked afterwards from the page text.
- **R3** (MOBL-97): The first session ended on Jira's side ("I wasn't able to execute replay-bug because of a technical problem on my end") before anything ran. The work item was assigned to Rerun a second time; this is that run.

## Runs made again after a fix (not counted above)


- **S05** run again on 2026-12-06 (MOBL-94): Reproduced. The agent's instructions now say which way round the check goes when a report says something disappears or stays (commit b3d9b39).
  Steps the agent wrote: `open https://rerunhq.vercel.app/shop`, `click "Add to cart" number 1`, `click "Add to cart" number 2`, `click "Cart (2)"`, `click "Remove" number 2`, `bug if text "Pen"`, `bug if no text "Notebook"`.

- **R5** run again on 2026-12-06 (MOBL-101): Reproduced. Checks now read only words a person can see (commit 44a65c6), and a control the page left without a name takes the name of the label that belongs to it, so "Cities" can be used (commits b059e32, 00b1eb6, 155fe00). We looked at the last screen of this run: "lo" is in the search box and the list shows London, Leeds, Sheffield and Newcastle, the same as by hand.
  Steps the agent wrote: `open https://choices-js.github.io/Choices/`, `click "Cities"`, `type "lo" into "Cities"`, `bug if text "Leeds"`.

- **R3** run again on 2026-12-06 (MOBL-100): Not reproduced. Still wrong on this second run. The agent's instructions now say a check must be able to tell the bug from no bug; it made no difference here. The agent tried the Completed filter once while looking, could not find words that change, and went back to the Active filter. What the report describes is which filter is highlighted, and Rerun checks words, not highlights. With steps written by hand (complete one todo, choose Completed, clear completed, bug if the other todo is listed) the engine does reproduce it.
  Steps the agent wrote: `open https://todomvc.com/examples/jquery/dist/`, `type "task 1" into "What needs to be done?"`, `press Enter`, `type "task 2" into "What needs to be done?"`, `press Enter`, `click "task 1"`, `click "Active"`, `click "Clear completed"`, `bug if no text "task 2"`.

- **R3** run again on 2026-12-07 (MOBL-103): Reproduced. Third run, after a new kind of check was added: bug if "Name" is selected / is not selected, for reports about which tab or filter is chosen (commit 3f5fa5e and the one after it). On the same page, the same steps without "Clear completed" give "Not reproduced", so the check can tell the two apart.
  Steps the agent wrote: `open https://todomvc.com/examples/jquery/dist/`, `type "task 1" into "What needs to be done?"`, `press Enter`, `type "task 2" into "What needs to be done?"`, `press Enter`, `click "task 1"`, `click "Completed"`, `click "Clear completed"`, `bug if "All" is selected`.


The reports and expected results are in this folder and were committed before the reports were run.
The steps each run used are in the results files.
