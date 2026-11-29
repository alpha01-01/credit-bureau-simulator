# Version 1: exit criteria (PRD Section 25; Document 09, Section 6)

Where each criterion stands at the end of Phase 3 (P3.15, 26 November 2026), with
criterion 2 added at the end of Phase 4 (P4.9, 29 November 2026), and the evidence. As in Phase 2 (`exit-criteria.md`), a criterion is **met** when its evidence
is a passing test or a recorded result, at the depth Document 07, Section 9 sets for
Version 1; **open** when it needs people or the owner. Phase 3's exit is criteria 1 and
3-15: criterion 2 (the 3D office) belongs to Phase 4 (below, The office), and
criterion 16 (multiplayer) to Version 2.

Every test named here passes in `scripts/check.py --full` on the commit that adds this
file (CI is blocked by the account's billing lock; the local full check is the gate).

| # | Criterion | Status | Evidence |
| --- | --- | --- | --- |
| 1 | A player can establish or manage a functioning virtual credit bureau | Met | **Manage:** an Established game starts with its past loaded and settled and is useful from the first day (`test_history.py`); a scripted player completes the campaign M1-M8 from what the screens show (`test_learning.py`). **Establish:** a Startup reaches its first paid report from GHS 2,000,000 and nothing else (`test_scenarios.py::test_a_startup_reaches_its_first_paid_report_and_replays`); scripted Startups at Beginner and Expert ran six months to paying subscribers (`docs/balancing`, P3.15) |
| 2 | The player can navigate the 3D office and interact with departments | Met | **Navigate:** three floors, or the office a Startup rents, turned and looked at closely by mouse or keyboard (`office.test.ts`, `test_office.py`, `test_office_growth.py`); everything drawn can be reached and opened by keyboard and is listed under the view (`officeaccess.test.ts`, `OfficePage.test.tsx`). **Interact:** each department drawn from its own state (`test_first_floor.py`, `test_ground_floor.py`, `test_executive_floor.py`, `test_places.py`); the same actions as the 2D screens, recorded and replayed exactly, and refused outside the player's role (`test_office_actions.py`). **Played:** a month mostly from the office, by a script driving the browser (`playtests/2026-11-phase-4-office-claude.md`); playthroughs by people remain. **Budget:** met on the dev laptop and on the stated low-spec laptop (The office, below) |
| 3 | Synthetic institutions can submit credit data | Met | Providers' monthly files from the world, individual and business (`test_provider_files.py`, `test_events.py`); files arrive on their day (`test_clock.py::test_files_arrive_on_their_day_and_are_processed_overnight`); mobile loans in their own files (`test_mobile.py`); a Startup onboards its providers (`test_scenarios.py`) |
| 4 | The system can genuinely validate, clean and process submissions | Met | `test_pipeline.py` (validation, normalisation, drifted and repeated files, duplicates, reconciliation); player rules measured against the truth (`test_rules_feedback.py`); matching and its trade-off (`test_matching.py`); work items decided by staff or the player (`test_work_items.py`) |
| 5 | Accepted records can be loaded into the bureau database | Met | Every observation traces to its file and row, totals reconcile, reprocessing never duplicates (`test_pipeline.py`); every processing run reconciles after three months of play (`test_exit_criteria.py`) |
| 6 | Historical customer and account information can be maintained | Met | Months add observations to existing accounts (`test_pipeline.py`); disputes correct accounts with an audit trail (`test_disputes.py`); a retention period beyond the law is a breach the regulator records (`test_compliance_duties.py`) |
| 7 | Analytics can be performed on accumulated credit information | Met | Portfolio analytics agree with the records (`test_analytics.py`); the SQL console sees only its own game's bureau data and cannot write (`test_console.py`); mission W1 is answered from the analytics screen (`test_missions_v2.py`) |
| 8 | Credit scoring models can be developed and evaluated | Met | The workbench end to end, every statistic checked against its definition (`test_scorecards.py`, `test_scoremath.py`); scores evaluated against the world's true defaults; a careful scorecard predicts them (AUC 0.82) and sells, a careless one does not (`test_levers.py`, P3.15); a deployed scorecard drifts after a shock (`test_economy.py`) |
| 9 | Products can be sold and revenue recorded | Met | Consumer reports, the score, mobile-loan checks, business reports and batches billed and posted (`test_enquiries.py`, `test_score_product.py`, `test_business_and_batch.py`); a product is sold only once developed (`test_managed.py`); a subscriber passes through every department on its terms (`test_onboarding.py`); price moves volume and revenue (`test_levers.py`) |
| 10 | Financial statements can be generated from recorded transactions | Met | Only balanced entries post; statements come from posted entries and balance (`test_finance.py`); budgets agree with the ledger and every reconciliation difference has a cause (`test_finance_dept.py`); checked again after three months of play (`test_exit_criteria.py`) |
| 11 | Employees can perform simulated departmental tasks | Met | Staff work the queue and explain every decision, skill and fatigue measurably change accuracy (`test_work_items.py`); hiring, pay, morale and resignation (`test_departments.py`); Support and Product Development managed (`test_managed.py`) |
| 12 | Departments can exchange information through connected workflows | Met | A new subscriber passes through Sales, Compliance, Finance and Data Operations (`test_onboarding.py`); a false merge is followed from the report to the dispute and its correction (`test_disputes.py`); careful data makes lenders lend better and stay (`test_flywheel.py`); an outage brings Support tickets (`test_managed.py`) |
| 13 | The player can switch between CEO and departmental roles | Met | `test_roles.py`: the CEO keeps the company decisions; taking over a department takes half an hour, then its work is the player's; every action has an owner; role switches replay. The campaign and workspace missions are played in their roles (`test_learning.py`, `test_missions_v2.py`) |
| 14 | The player can choose different starting experiences and difficulty settings | Met | Established, Startup and Sandbox (`test_scenarios.py`); the same strategy fares better at Beginner than at Expert (`test_scenarios.py`), and in a Startup and a Sandbox too (`docs/balancing`, P3.15); every scenario replays exactly |
| 15 | The economic environment can progressively introduce more complex conditions | Met | Stages from costs and prices to inflation, cycles and shocks; a shock raises defaults and lenders using the bureau suffer less; costs rise with inflation (`test_economy.py`); the difficulty sets how soon and how hard (A-083) |
| 16 | The architecture can support the planned multiplayer expansion | Version 2 | Each game is its own organisation; other players cannot see your game (`test_ui_api.py`); the bureau never reads the world (import contracts, `scripts/check.py`) |

## Also needed for the release

These do not change a criterion's status above, but the release waits on them.

| Item | Who | Where it stands |
| --- | --- | --- |
| Team playthroughs of Startup and Sandbox at two difficulties (Document 09, P3.15) | Owner and team | Claude's scripted playthroughs are recorded (`docs/balancing`, P3.15); playthroughs by people remain, as do the Phase 2 criteria 1 and 8 (`exit-criteria.md`) |
| The owner's review of the regulatory content (D14) | Owner | 33 citations listed in `references/regulatory-review.md`; until then every one is marked TO_CONFIRM, as a test enforces (`test_missions_v2.py`) |
| Reference texts blocking accuracy (Document 09, Section 7) | Owner | R6, R7, R10, R11, R19 (Handbook v2, compliance rules); R9 (business report layout); R13, R14 (salaries and costs) |
| Balance findings 5, 9 and 10 (`balancing/README.md`) | Owner to choose | Strict quality against the starting policies on the default world; diligent compliance costs nothing; the score's payback |
| Month speed: 252 s against 3 minutes; analytics' first view 4 s (Performance, below) | Owner to schedule | An optimisation increment, starting with the applications |
| GitHub CI (Document 09, Section 8, decision 10) | Owner | Blocked by the account's billing lock |

## Performance (P3.15)

A full-size game with every system on (`manage.py perf`; results in
`balancing/perf-full.json`): the default world (40,000 people, seed 44) with mobile
loans and the standard economy, an Established bureau with 12 months of history, the
campaign on, the score developed and careful scorecards deployed, Compliance's consent
checks and access review kept up, two months of play.

| Measure | Result | Target |
| --- | --- | --- |
| A new game's 12 months of history | 1,000 s the first time in a world (the template is built); 240 s after (copied) | — |
| A month of play | 253 s and 252 s (the first run, straight after the world was built and before the query changes below, took 385 s and 312 s) | 3 minutes with mobile loans (Document 09, decision 8a): **over, open** |
| Every screen's API (44), median of three calls | All under 0.5 s but two: accounts 433 ms (slowest 568 ms) and analytics | 0.5 s (P2.13) |
| Analytics | 14.1 s before P3.15; 4.1 s now on the first view after new data, then 3 ms from the cache | **Over on the first view, open** |
| The scorecard workbench | 8.5 s before P3.15; 7 ms now | Met |

**What P3.15 changed.** The reporting dates the bureau holds (first, latest, each
lender's latest) now come from its submissions, not from every observation: an
observation's date is always its submission's month. The accounts reported by a date are
found by an index probe each. The analytics are kept, by bureau, date and data version,
until new data arrives (`apps/bureau/analytics/portfolio.py`; tested in
`test_analytics.py`).

**Where a month's time goes** (profiled, 286 s under the profiler): answering 3,215
lenders' applications, 125 s (building each report, 40 s; judging it against the truth
and tracing its consequences, 26 s); processing the providers' files, 52 s; the month's
review and data assets, 37 s; mission checks each tick, 15 s; rescoring everyone on
file, 13 s. Winning back a minute and a half is an increment of its own (the
applications first). At 1x a game month is about an hour of real time, so play never
waits on the engine; "Next event" across a month-end does.

## The office (P4.9)

The budget of Document 10, Section 4.1. Frames a second, over 10 seconds each, in a real
Microsoft Edge window showing the production build, on mains power
(`frontend/e2e/office-perf.mjs`; 29 November 2026). The dev laptop has an AMD Ryzen 7
5800H, 8 GB of memory and a 120 Hz screen, so 120 is the most it can show. Every
measurement used its integrated AMD Radeon graphics, not its NVIDIA card. The low-spec
laptop is the profile the owner approved (Section 7, item 6; A-098): the same integrated
graphics, a 1366 x 768 window and the processor slowed four times. **Its graphics could
not be slowed, so a school laptop with weaker graphics would draw fewer frames than
this: the office has not been tried on a real one.**

| Office | Dev laptop (budget 60) | Low-spec profile (budget 30) | No graphics processor, processor slowed (no target) |
| --- | --- | --- | --- |
| Ground floor | 120 | 109 | 14 |
| First floor | 120 | 117 | 13 |
| Second floor | 120 | 119 | 16 |
| Serviced office (a Startup's) | 120 | 111 | 16 |
| Ridge office floor (a Startup's) | 120 | 78 | 16 |
| First floor, 45 people walking at once | 120 | 47 | 15 |
| Ridge floor, 45 people walking at once | 120 | 46 | 15 |

| Measure | Budget | Result |
| --- | --- | --- |
| JavaScript memory with the office open, against the same game's dashboard | +80 MB | +6 to +10 MB; +13 MB with 45 people |
| The office's download | 400 KB compressed | 201.7 KB, loaded only when the Office is opened |
| Download for the rest of the game | Unchanged | P4.9 adds 0.2 KB of JavaScript (158.7 to 158.9 KB compressed). Phase 4's total change was not measured; P3.2 recorded 139 KB, and other work since then is in the difference |
| Data from the server | One small request every 2 s, for the floor in view only | As designed since P4.1; last timed in P4.8, 21-44 ms inside the server. Not measured again in P4.9 |
