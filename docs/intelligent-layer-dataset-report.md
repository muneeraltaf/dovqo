# Intelligent Layer — Dataset analysis report

**Source:** `todolist.csv` · **Records:** 5,000 tasks · **Fields:** 22 · **Analysis date:** 18 December 2026

## 1. Executive summary

The dataset is suitable for developing an initial due date shift predictor and completion date estimator. Every task has a unique ID, a valid creation date, an original due date and an actual completion date. Several columns encode the same information or describe events that happen after a task is created, so the selection of training inputs matters more than the raw number of columns.

| Finding | Result |
| --- | ---: |
| Genuine missing values found | **0** |
| Duplicate task IDs or full duplicate records | **0** |
| Tasks whose due date shifted | **1,337 (26.7%)** |
| Tasks completed after their original due date | **2,420 (48.4%)** |
| Tasks completed after their final deadline | **1,823 (36.5%)** |
| Typical shift, when a shift occurred | **5 days** (median) |
| Typical time from creation to completion | **9 days** (median) |

The strongest practical signals are the initially allocated time and recurrence frequency. Tasks allocated 16–21 days shifted 54.2% of the time, compared with 11.5% for tasks allocated 3–5 days. Non-recurring tasks shifted 2.5 times as frequently as recurring tasks.

An exploratory date-estimation baseline reduced average completion date error from 2.63 to 1.96 days on later tasks. A simple shift-risk baseline achieved an ROC-AUC of 0.670, indicating some ability to rank tasks by risk. Its recall was limited at a 50% alert threshold, leaving room for a better classifier.

## 2. What the dataset contains

| Date field | Earliest date | Latest date |
| --- | --- | --- |
| Task creation | 01 Jan 2025 | 31 Dec 2025 |
| Original due date | 05 Jan 2025 | 19 Jan 2026 |
| Revised due date, when shifted | 07 Jan 2025 | 29 Jan 2026 |
| Actual completion | 02 Jan 2025 | 02 Feb 2026 |

- All 5,000 records describe completed tasks with known outcomes.
- The tasks span eight categories, four priorities and five recurrence settings, including non-recurring tasks.
- Original deadlines are 3–21 calendar days after creation. Actual completion takes 0–38 calendar days.
- All nonblank dates parse successfully using the `DD-MM-YYYY` format. The data uses dates at day-level precision, and 1,381 due dates fall on a weekend. Calendar days are therefore the appropriate unit for the initial estimator.

### Meaning of a shifted date versus a delayed task

| Field | Meaning in this dataset |
| --- | --- |
| `Due Date` | Originally scheduled completion deadline. |
| `Date Shifted` | Revised due date, populated when the deadline was extended. |
| `Deadline` | Effective final deadline after any extension. |
| `Date Completed` | Date the work actually finished. |

For example, a task originally due on 10 June, moved to 15 June and completed on 14 June is **shifted**, finished four days after its original due date, and finished one day early against its final deadline. The Intelligent Layer should treat these outcomes as distinct concepts. The model's shift prediction should target the actual change to the due date, and its completion date suggestion should target when the work finishes.

## 3. Data quality and missing values

### Missing-value audit

The CSV was read as raw strings before parsing so literal `None` values could be distinguished from empty cells. No other missing-value markers such as `N/A`, `NULL`, `NaN`, `Unknown` or whitespace-only cells were found.

| Column | Potentially missing entries | Share | Interpretation |
| --- | ---: | ---: | --- |
| `Date Shifted` | 3,663 blanks | 73.3% | Every blank belongs to a task with `is_shifted = 0`. Structurally absent. |
| `Shift Reason` | 3,663 `None` values | 73.3% | Every `None` belongs to a task with `is_shifted = 0`. Structurally absent. |
| `Repeated Task` | 2,723 `None` values | 54.5% | Valid category indicating that the task does not recur. |
| Remaining 19 columns | 0 | 0.0% | Complete. |

**Conclusion:** There are zero genuine missing values in the supplied file according to its internally consistent field definitions. All 1,337 shifted tasks have both a revised due date and a shift reason. A CSV library may interpret the literal word `None` as null automatically, so the import should preserve it as a meaningful recurrence category. Keep absent revised due dates as null.

### Duplicate records and task names

| Check | Result |
| --- | ---: |
| Identical full rows | 0 |
| Identical rows after removing serial number and task ID | 0 |
| Duplicate task IDs | 0 |
| Unique task names | 3,851 |
| Distinct names that occur more than once | 959 |
| Rows sharing a name with at least one other row | 2,108 |

There are 1,149 additional occurrences of existing names beyond their first occurrence. Repeated titles appear on different tasks with distinct IDs and other attributes. Preserve these records. A task name alone is an unsuitable unique identifier.

### Exact duplicate and derived columns

The following relationships were verified against all 5,000 records. Here, **elapsed days** means calendar days between task creation and completion.

| Columns or relationship | Agreement | Recommended treatment |
| --- | ---: | --- |
| `Date Completed` = `Actual Complete Date` | 100% | Exact duplicate. Retain one completion date. |
| `Deadline` = `Date Shifted` when present, otherwise `Due Date` | 100% | Derive final deadline from the source dates. |
| `is_repeated` = whether `Repeated Task` differs from `None` | 100% | Keep recurrence frequency, which has more detail. |
| `allocated_lead_days` = `Due Date` − `Task Creation Date` | 100% | Derive the input feature from the two original dates. |
| `is_shifted` = whether `Date Shifted` is populated | 100% | Keep as the classification label. |
| `is_shifted` = whether `shift_count` > 0, `shift_days` > 0 or `Shift Reason` differs from `None` | 100% for each check | Outcome fields reproduce the shift label exactly. |
| `shift_days` = `Deadline` − `Due Date` | 100% | Derived measure of the extension. |
| `completion_difference_days` = `Date Completed` − `Deadline` | 100% | Derived measure of early or late completion. |
| `is_delayed` = whether `completion_difference_days` > 0 | 100% | Derived late-completion flag. |
| `delay_status` = Early, On Time or Delayed according to the sign of `completion_difference_days` | 100% | Derived three-category completion outcome. |
| `actual_duration_days` = max(1, elapsed days) | 100% | Derive true elapsed days when predicting a calendar date. |

### Duration discrepancy — 98 same-day tasks

For 98 tasks (2.0% of the dataset), creation and completion occurred on the same calendar date. The recorded `actual_duration_days` equals 1 for all 98, although their elapsed time is 0 days. The remaining 4,902 records match normal date subtraction. The field appears to enforce a one-day minimum by design.

For completion date estimation, calculate the target directly as `Date Completed − Task Creation Date` and permit zero days. For instance, TSK-04157 was created and completed on 2 January 2025. Adding its recorded duration of one day to its creation date would incorrectly predict 3 January.

### Other validation checks

- No original due date precedes or equals its creation date. No completion date precedes task creation.
- All 1,337 revisions extend the original deadline, by 2–12 days. No earlier due date movement is represented.
- There are 180 tasks with two shifts, but the CSV holds only the final revised date and total extension. It does not provide the timestamp when a deadline was changed or the intermediate deadline history.
- No invalid numeric values, leading or trailing whitespace in fields, or disagreement in the other derived outcomes was found.

## 4. Insights into deadline shifts and completion

### A. Allocated time has a strong relationship with shift risk

| Originally allocated days | Tasks | Shifted | Shift rate | Typical actual duration (median) | Median completion vs. original due date |
| --- | ---: | ---: | ---: | ---: | ---: |
| 3–5 | 908 | 104 | 11.5% | 3 days | 2 days early |
| 6–10 | 2,359 | 464 | 19.7% | 8 days | On time |
| 11–15 | 1,181 | 470 | 39.8% | 15 days | 2 days late |
| 16–21 | 552 | 299 | 54.2% | 24 days | 7 days late |

The longest-lead group has a shift rate 4.7 times that of the shortest-lead group. Its median completion also falls one week after the original due date. Allocated lead time is a useful input because it is available when the task is created. It may act as a proxy for complexity, scope or task scheduling. These are historical associations, so changing the deadline length alone cannot be assumed to change the risk.

### B. Recurring tasks are more predictable

| Recurrence | Tasks | Shift rate | Late against final deadline |
| --- | ---: | ---: | ---: |
| Weekly | 783 | 11.9% | 8.6% |
| Daily | 733 | 14.3% | 4.0% |
| Bi-weekly | 390 | 17.7% | 19.2% |
| Monthly | 371 | 19.4% | 21.3% |
| None | 2,723 | 36.7% | 57.8% |

Recurring tasks account for 45.5% of the dataset and 25.4% of all shifts. Their overall shift rate is 14.9%, versus 36.7% for non-recurring tasks. The relationship partly reflects their shorter scheduled duration. All 552 tasks with a 16–21-day allocated lead are non-recurring. However, recurring tasks also have lower shift rates within each allocated-time group where both types are represented.

### C. Priority affects the historical completion pattern

| Priority | Tasks | Shift rate | Late vs. original due date | Late vs. final deadline |
| --- | ---: | ---: | ---: | ---: |
| Urgent | 391 | 16.4% | 13.0% | 0.8% |
| High | 1,081 | 24.9% | 30.1% | 13.0% |
| Medium | 2,276 | 25.7% | 46.0% | 33.1% |
| Low | 1,252 | 33.4% | 79.6% | 74.0% |

Low-priority tasks have the highest overall shift and late-completion rates. Urgent tasks finish particularly reliably against their latest deadline in this file. The distributions of planned lead time differ widely across priorities, so the model should consider priority together with recurrence and available time.

### D. Category and creation month are weaker signals

| Category | Tasks | Shift rate |
| --- | ---: | ---: |
| Marketing & Content | 606 | 28.5% |
| Quality Assurance | 613 | 28.5% |
| Finance & Compliance | 640 | 27.3% |
| Product Design | 605 | 26.9% |
| Data Engineering & AI | 652 | 26.8% |
| Operations | 618 | 25.7% |
| Software Engineering | 619 | 25.4% |
| DevOps & Infrastructure | 647 | 24.7% |

The categories are evenly represented and vary by only about 3.8 percentage points in the observed shift rate. The monthly shift rate ranges from 23.7% in August to 31.1% in May. The dataset covers only one full creation year, which limits conclusions about seasonality. Treat category and calendar features as candidates to test alongside the stronger features.

### E. Most changes extend the deadline by a few days

Among the 1,337 shifted tasks:

- 1,157 (86.5%) shifted once, and 180 (13.5%) shifted twice.
- The mean final extension was 5.29 days. The median was 5 days and the middle half of extensions ranged from 3 to 7 days.

| Reason for shift | Tasks | Share of shifted tasks |
| --- | ---: | ---: |
| Scope Expansion | 296 | 22.1% |
| Client Feedback Delay | 284 | 21.2% |
| Technical Roadblock | 265 | 19.8% |
| Dependency Block | 254 | 19.0% |
| Resource Reallocation | 238 | 17.8% |

These reasons are similarly distributed. Scope expansion is the most common recorded reason. The actual reason is an outcome of a shift and is only recorded for shifted tasks, so it belongs in retrospective reporting or a separately designed in-progress forecasting system.

### F. Deadline shifts and late completion are different outcomes

| Completion outcome | Against original due date | Against final deadline |
| --- | ---: | ---: |
| Early | 1,784 (35.7%) | 2,148 (43.0%) |
| On the date | 796 (15.9%) | 1,029 (20.6%) |
| Late | 2,420 (48.4%) | 1,823 (36.5%) |

Of shifted tasks, 1,238 (92.6%) finished after the original due date. However, 696 (52.1%) finished on or before their revised deadline, and 641 (47.9%) still finished late. There are also 1,182 late tasks whose due dates were never shifted. A shift warning and a completion date suggestion therefore need separate targets.

## 5. Preparing data for the Intelligent Layer

The following setup assumes predictions are requested when a new task is created, while the original due date and creation-time attributes are known.

### Inputs available at prediction time

| Field | Proposed use |
| --- | --- |
| `Task Creation Date`, `Due Date` | Calculate initial lead days and optional calendar features. Preserve the original due date permanently. |
| `Priority` | Categorical input with four levels. |
| `Repeated Task` | Categorical recurrence frequency, including non-recurring. |
| `Category` | Categorical input with eight levels. |
| `Task Name` | Optional text input. Test whether it improves results on later, independent tasks. |
| `allocated_lead_days` | Main numerical feature, derived from the original dates. |

Use these features with two supervised targets:

| Prediction | Target | Example of displayed result |
| --- | --- | --- |
| Will the due date shift? | `is_shifted` (0 or 1) | Estimated shift probability of 40%. |
| When will the task finish? | Calendar days from creation to `Date Completed` | Suggested completion on 15 January, ideally with an estimated date range. |

An equivalent completion target is the signed offset from the original due date. Add the predicted offset to the original due date to obtain the suggested completion date. Ensure the predicted completion is on or after creation.

### Retain for labels, auditing or analytics

| Fields | Use |
| --- | --- |
| `S.No`, `Task ID` | Record identification and audit. Exclude from model inputs. |
| `Date Shifted`, `Deadline`, `Shift Reason`, `shift_count`, `shift_days` | Historical shift outcomes. Exclude as creation-time inputs. |
| `is_shifted` | Shift classifier target. Exclude as an actual observation from completion model inputs at creation. |
| `Date Completed`, `Actual Complete Date`, `actual_duration_days`, `completion_difference_days`, `is_delayed`, `delay_status` | Completion-related targets or derived outcomes. Exclude as creation-time inputs. |
| `is_repeated` | Redundant with recurrence frequency. |

Including an observed outcome when training a creation-time predictor causes **target leakage**, meaning the model learns information it would only receive in the future. A classifier supplied with `shift_days` or `Shift Reason`, for example, could reproduce the label perfectly within this file.

### Dataset coverage and generalizability

- Every task name follows a templated pattern consisting of one of 10 action verbs, one of 10 named topics and a suffix numbered 10–99. The task IDs are consecutive, and several values follow rigid rules. These patterns suggest the data may be generated or heavily standardized. Its provenance is unknown.
- All tasks are completed. Real usage will include active, canceled or archived tasks whose final outcome may be unknown. The model will need real historical event data and clearly defined outcome observation periods to validate performance in Dovqo.
- The sample supports extensions of 2–12 days, initial lead times of 3–21 days and completion within 38 calendar days. These bounds describe the historical sample. Broader date ranges, earlier deadline changes and more complex recurrence behavior require additional evidence.
- Historical labels describe a user's decision to move a deadline. The dataset cannot establish whether extending a deadline would benefit a user or the cause of any individual change. Completion date estimates should be based on actual completion outcomes.

## 6. Preliminary time-based baseline check

To assess whether these signals carry predictive information, a simple historical lookup was tested before building a full ML model.

- Historical reference set: 3,572 tasks both created and completed before 1 October 2025.
- Evaluation set: 1,294 tasks created from 1 October through 31 December 2025. Of these, 350 shifted.
- The 134 tasks created before the cutoff but completed on or after it were excluded, ensuring that the historical lookup uses completed outcomes available before evaluation. This exclusion can underrepresent some longer-running tasks near the cutoff.

### Shift prediction

For each originally allocated lead-time group, the model uses its historical shift rate. A 50% threshold produces the positive prediction. The comparison predictor assigns the same historical shift probability to every task and always predicts the majority class (no shift) at that threshold.

| Metric | Majority-class baseline | Lead-time risk baseline |
| --- | ---: | ---: |
| Accuracy | 73.0% | 73.5% |
| Precision for shifts | — | 52.6% |
| Recall for shifts | 0.0% | 20.0% |
| ROC-AUC | 0.500 | 0.670 |
| Brier score (lower is better) | 0.197 | 0.182 |

The baseline ranks shift risk more successfully than a constant score, but it detects only 70 of the 350 actual shifts at a 50% threshold. This illustrates why accuracy alone is insufficient for an imbalanced dataset. A future model should evaluate probability calibration, precision-recall, ROC-AUC and alert thresholds on separate validation periods.

### Completion date estimation

The estimated date uses the original due date plus the median historical completion offset for tasks allocated the same exact number of days. All offsets come from the historical reference set.

| Metric | Original due date | Historical lead-time estimate |
| --- | ---: | ---: |
| Mean absolute error | 2.63 days | **1.96 days** |
| Median absolute error | 2 days | **1 day** |
| Actual completion within ±2 calendar days | 63.8% | **70.0%** |
| Root mean squared error | 3.85 days | **2.63 days** |

The historical estimate reduces mean absolute error by about **25%** on the later tasks. This supports a useful initial completion-date baseline. A more complex model should demonstrate improved performance against it on independent later data. These results represent exploratory validation on the supplied dataset, with real-world accuracy yet to be established.

## 7. Conclusion and implementation priorities

The dataset provides enough internally consistent labeled examples to start both predictions. Dataset cleanup is straightforward. The higher-impact work is selecting creation-time inputs, defining the completion target correctly and validating on future data.

1. Preserve the original due date and actual completion date as distinct fields. Use `is_shifted` and true elapsed calendar days (or original due date offset) as targets.
2. Handle the structural blanks and recurrence `None` category explicitly. Derive redundant features and correct the 98 same-day elapsed durations for date prediction.
3. Establish a simple shift-risk baseline and completion date baseline. Experiment with a regularized logistic classifier and tabular tree-based models for shift risk, and a regression model for completion dates.
4. Validate chronologically using only outcomes known by each training cutoff. Compare per-priority and per-recurrence errors, probability calibration, precision, recall and days of completion-date error. Consider prediction intervals when presenting a suggested date.
5. Gather real task creation, due-date change and completion events from Dovqo with timestamps. Evaluate representative real-world tasks before the predictions become part of the user-facing workflow.

The strongest evidence for the Intelligent Layer is that scheduled lead time, recurrence and priority are associated with future task outcomes, and the simple chronological check shows measurable potential for improving completion-date suggestions.

---

*Methodology: Direct analysis of the supplied CSV using pandas and NumPy. All records were checked for blanks, duplicate values, parseable dates, valid ordering, and deterministic column relationships. Percentages are rounded and may not total exactly 100%. The attached source CSV was analysed in place.*
