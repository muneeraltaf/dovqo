# Intelligent Layer — Model training and evaluation

**Dataset:** `todolist.csv` · **Records retained:** 5,000 · **Test set:** 1,294 tasks created October–December 2025

Generated datasets, fitted Python models and task-level predictions are saved locally under `ml/artifacts/`. Run the [training instructions](../ml/README.md) to regenerate those files.

## 1. Results at a glance

| Prediction | Selected model | Test result |
| --- | --- | --- |
| Due date shift | Logistic regression | ROC-AUC 0.696, average precision 0.461 |
| Suggested completion date | Histogram gradient boosting | Mean absolute error **1.65 days**, 75.5% within 2 days |

The shift predictor identifies 190 of 350 actual shifts (54.3% recall). Of its 425 risk alerts, 190 are correct predictions (44.7% precision). This is a moderate predictive signal, and the estimated risk is useful context for a task planner.

The completion estimator reduces average date error by **37.0%** compared with the originally scheduled due date, and by **15.8%** compared with a historical lead-time median. These improvements are measured on the same later-created tasks.

## 2. Cleaning and preprocessing

The [dataset analysis](intelligent-layer-dataset-report.md) established that all 5,000 tasks are internally consistent, with structural blanks and a few redundant columns. The training script validates those findings and creates a canonical dataset.

| Cleaning action | Result |
| --- | --- |
| Preserve all tasks with unique IDs | 5,000 of 5,000 retained |
| Normalize date strings | Calendar dates stored in ISO `YYYY-MM-DD` format |
| Preserve structurally absent revised dates and shift reasons | 3,663 nulls in each field, corresponding to non-shifted tasks |
| Normalize recurrence and priority | `non-recurring` explicitly represents the original `None` category |
| Consolidate duplicate dates and redundant calculated fields | One canonical actual completion date with validated target labels |
| Correct same-day calendar duration | 98 tasks recalculated as zero elapsed days |
| Derive completion target | Signed calendar-day difference between actual completion and original due date |

The cleaned data includes the original and revised deadlines, actual completion dates, historical outcome fields and chronological split assignments for auditing. The source CSV retains its original contents and checksum.

### Model inputs

The models use four predictors available at task creation:

| Input | Preparation |
| --- | --- |
| Allocated lead days | Original due date minus task creation date. Standardized using training data. |
| Priority | One-hot encoded across low, medium, high and urgent. |
| Recurrence | One-hot encoded across non-recurring, daily, weekly, bi-weekly and monthly. |
| Category | One-hot encoded across the eight historical categories. |

Preprocessing is part of each fitted model pipeline, so training and inference use the same transformations. Encoders and scalers are fitted only on the relevant historical training set. The task title is retained for audit purposes. Its templated structure makes the suffix and title patterns questionable signals for real tasks, so the initial models use the four structured predictors. Observed completion and shift outcomes serve as labels and auditing fields.

## 3. Chronological evaluation

Using later tasks tests how well the models perform on newly created tasks while preserving the order in which historical outcomes become available.

| Partition | Dates | Tasks | Actual shifts |
| --- | --- | ---: | ---: |
| Initial training | Created and completed before 1 Jul 2025 | 2,295 | 600 |
| Validation | Created Jul–Sep 2025, completed before 1 Oct | 1,153 | 264 |
| Final model fitting | All tasks created and completed before 1 Oct 2025 | 3,572 | 927 |
| Test | Created Oct–Dec 2025 | 1,294 | 350 |

The 258 tasks crossing an initial selection cutoff are retained in the cleaned dataset. The final fit recovers 124 that completed before October. The other 134 crossed the October cutoff and were ineligible for training because their outcomes were still unknown at that point.

Model selection was based on validation performance. The selected classifier maximizes average precision. The classifier alert thresholds maximize validation F1. The selected completion regressor minimizes validation mean absolute error (MAE) after converting predicted offsets to whole calendar dates. Every candidate was then refitted on the same final historical cohort and compared on the reserved test tasks. The random seed is 42 for the randomized estimators.

## 4. Due date shift — classification

The target is `is_shifted`, where 1 means the task's original due date shifted and 0 means it remained unchanged. The test prevalence is 27.0%, or 350 positive outcomes amongst 1,294 tasks.

### Model performance

| Model | Validation avg. precision | Test avg. precision | Test ROC-AUC | Test accuracy | Test precision | Test recall | Test F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Majority class baseline | 0.229 | 0.270 | 0.500 | 73.0% | — | 0.0% | 0.000 |
| Historical lead-time bucket rate | 0.384 | 0.389 | 0.670 | 73.5% | 52.6% | 20.0% | 0.290 |
| **Logistic regression** | **0.437** | **0.461** | 0.696 | 69.5% | 44.7% | 54.3% | **0.490** |
| Random forest | 0.430 | 0.454 | 0.697 | 69.9% | 45.0% | 51.4% | 0.480 |
| Histogram gradient boosting | 0.425 | 0.454 | 0.684 | 68.9% | 43.9% | 54.9% | 0.488 |

Average precision compares how well probability scores identify positive cases across alert thresholds. ROC-AUC measures the model's ability to rank a shifted task above a non-shifted task. Precision measures the proportion of alerts that were correct, recall measures the proportion of actual shifts detected, and F1 balances precision and recall.

The logistic regression model has the highest validation and test average precision. The random forest's test ROC-AUC is slightly higher, and the models are close in performance. Logistic regression was selected using the validation criterion and has a straightforward probability output. Its test accuracy is lower than the majority-class baseline because its threshold is optimized for detecting shifts; the majority baseline misses every shift. Logistic regression's balanced accuracy is 64.7%, compared to 50.0% for the majority baseline.

### Confusion matrix

The validation-derived alert threshold is **29.4% estimated shift probability**. It was held fixed for the test evaluation.

![Confusion matrix of the selected logistic regression model](assets/intelligent-layer/initial-confusion-matrix.png)

| Actual outcome | Predicted no shift | Predicted shift |
| --- | ---: | ---: |
| No shift (944 tasks) | 709 true negatives | 235 false positives |
| Shift (350 tasks) | 160 false negatives | 190 true positives |

The model correctly predicts 899 of 1,294 tasks. It alerts on 32.8% of test tasks, catches approximately half the real shifts, and generates a meaningful number of false alerts. Estimated probabilities should support a user-facing indication of risk, with the alert threshold evaluated against the cost of missed shifts and unnecessary warnings in real use.

## 5. Completion date suggestion — regression

The target is the signed number of calendar days between the original due date and actual completion. A prediction of +3 suggests finishing three days after the original due date. A prediction of −2 suggests finishing two days earlier. All point predictions are rounded to whole calendar days, and the earliest allowed suggestion is the task creation date.

### Model performance

| Model | Validation MAE | Test MAE | Test RMSE | Within ±2 days |
| --- | ---: | ---: | ---: | ---: |
| Original due date baseline | 2.41 | 2.63 | 3.85 | 63.8% |
| Historical lead-time median | 1.82 | 1.96 | 2.63 | 70.0% |
| Ridge regression | 1.60 | 1.77 | 2.33 | 73.1% |
| Median linear regression | 1.51 | 1.68 | 2.57 | **77.5%** |
| Random forest | 1.55 | 1.71 | **2.28** | 74.1% |
| **Histogram gradient boosting** | **1.47** | **1.65** | 2.40 | 75.5% |

All error values are measured in calendar days. MAE is the average absolute difference between a suggested date and the actual completion date. RMSE penalizes larger errors more heavily.

Histogram gradient boosting was selected for its validation MAE. It also has the lowest test MAE. Median linear regression has the highest two-day coverage and random forest has the lowest RMSE, which illustrates the different error trade-offs. The selected model is trained with absolute-error loss to estimate the conditional median completion offset.

Of the 1,294 test predictions, 63.8% are within one day, 75.5% within two days, and 90.6% within four days of actual completion. The median absolute error is one day. The average signed prediction error is −0.51 days, so suggested dates tend to be slightly earlier than actual completion.

### Where completion estimation is less accurate

| Test task group | Tasks | MAE (days) | Within ±2 days |
| --- | ---: | ---: | ---: |
| Urgent priority | 104 | 1.30 | 83.7% |
| High priority | 296 | 1.38 | 82.1% |
| Medium priority | 586 | 1.61 | 77.0% |
| Low priority | 308 | 2.12 | 63.6% |

Tasks that actually shifted have a completion-date MAE of 3.50 days, compared with 0.97 days for tasks that did not shift. This retrospective difference shows where additional predictive information about scope, dependencies or work progress would have the most value. At task creation, the actual shift outcome remains unknown.

## 6. Visual performance comparison

![Test performance comparison of classification and regression models](assets/intelligent-layer/initial-comparison.png)

## 7. Example of a new-task prediction

The saved pipelines were loaded and tested using the following example.

| Task attribute | Example value |
| --- | --- |
| Creation date | 18 December 2026 |
| Original due date | 3 January 2027 |
| Priority | Low |
| Recurrence | Non-recurring |
| Category | Software Engineering |

| Intelligent Layer output | Value |
| --- | --- |
| Estimated shift probability | 47.7% |
| Shift risk alert | Yes (above the 29.4% threshold) |
| Suggested completion date | **10 January 2027** |
| Expected difference from original due date | 7 days later |

The example has no actual outcome yet. It demonstrates conversion of the model outputs into the two intended user-facing predictions.

## 8. Deliverables and next integration considerations

- [Training and inference instructions](../ml/README.md)
- [Cleaned dataset](../ml/artifacts/cleaned_tasks.csv)
- [Classification metrics](../ml/artifacts/classification_metrics.csv) and [regression metrics](../ml/artifacts/regression_metrics.csv), including validation and test results
- [Individual test predictions](../ml/artifacts/test_predictions.csv)
- [Trained shift classifier](../ml/artifacts/shift_classifier.joblib) and [trained completion estimator](../ml/artifacts/completion_regressor.joblib)
- [Training manifest](../ml/artifacts/manifest.json)
- [Confusion matrix image](assets/intelligent-layer/initial-confusion-matrix.png) and [model comparison image](assets/intelligent-layer/initial-comparison.png)

All 1,294 test predictions were independently reproduced from the saved model pipelines, and the source file checksum was verified. The original file remains the input to the reproducible training script.

The supplied dataset covers limited lead times (3–21 days) and contains highly standardized task names and complete outcomes. Real-world performance needs verification using actual task histories before deployment. Dovqo's current task types include priority and due dates, while category and recurrence would need to be provided to produce predictions with the trained four-feature schema. The generated models provide a starting point for that integration.
