# Intelligent Layer — XGBoost, LightGBM and CatBoost tuning

Generated trial records, fitted models and task-level predictions are saved locally under `ml/artifacts/boosting_tuning/`. Run the [training instructions](../ml/README.md) to regenerate those files.

## Summary

**All three boosting libraries were trained and tuned for both Intelligent Layer predictions.** Each library was evaluated on 24 hyperparameter configurations per prediction, producing 144 distinct configurations and 432 chronological validation fits. The seven previously trained model configurations were reevaluated on the same validation folds for a consistent comparison.

CatBoost had the strongest classification validation result and LightGBM had the lowest completion-date validation error. On the previously evaluated October–December 2025 test tasks, the original logistic regression and histogram gradient boosting models retained small advantages in average precision and mean absolute date error. All models performed similarly on this dataset.

## 1. Hyperparameter tuning methodology

The available inputs are the originally allocated lead time, priority, recurrence frequency and category. Category inclusion was treated as a tunable feature selection option. XGBoost and LightGBM use training-fitted one-hot encoding, while CatBoost uses its native categorical processing. Both prediction targets and the cleaned dataset are the same as in the [original training report](intelligent-layer-model-training.md).

| Validation window (creation date) | Training outcomes known before window | Validation tasks |
| --- | ---: | ---: |
| April–May 2025 | 1,026 | 864 |
| June–July 2025 | 1,864 | 817 |
| August–September 2025 | 2,702 | 721 |
| Total | Expanding historical sets | 2,402 |

Training at each cutoff uses only tasks completed before that cutoff. Validation tasks have outcomes available before 1 October 2025. Classifier configurations maximize mean average precision across the three folds, with Brier score as a tie-breaker. Regression configurations minimize pooled MAE after converting predictions to whole calendar dates, with RMSE as a tie-breaker. Classifier thresholds maximize F1 on the pooled validation predictions.

All selected configurations are refitted on the same 3,572 tasks completed before October. Performance is then compared on 1,294 October–December creations, including 350 actual shifts. The period was previously evaluated during the original training work, so the results are a **retrospective comparison**. A newly collected holdout will be needed for a confirmatory evaluation.

### Search impact

Each search uses a conservative initial configuration followed by 23 randomized configurations, with a fixed seed of 42. The search explores learning rate, boosting iterations, tree depth or leaf count, minimum leaf sizes, regularization, subsampling, category inclusion and the regression loss function.

| Algorithm | Classifier initial → best validation mean AP ↑ | Regressor initial → best validation MAE ↓ |
| --- | ---: | ---: |
| XGBoost | 0.425 → 0.434 | 1.637 → 1.631 days |
| LightGBM | 0.426 → 0.429 | 1.631 → 1.618 days |
| CatBoost | 0.429 → 0.445 | 1.627 → 1.623 days |

## 2. Due date shift classification

All alert thresholds in this comparison were selected using the same three folds. For context, the original saved logistic regression uses a separate 29.4% alert threshold and achieved 69.5% accuracy, 44.7% precision, 54.3% recall and F1 of 0.490 on the same test tasks. Its risk scores and ranking metrics are identical to the comparison below.

| Model | Validation mean AP ↑ | Test AP ↑ | Test ROC-AUC ↑ | Accuracy | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Logistic regression | 0.441 | **0.461** | 0.696 | 63.4% | 39.0% | 62.6% | 0.480 |
| Random forest | 0.426 | 0.454 | 0.697 | 64.8% | 40.3% | 62.0% | **0.488** |
| Histogram gradient boosting | 0.405 | 0.454 | 0.684 | 61.1% | 37.4% | 65.4% | 0.476 |
| XGBoost tuned | 0.434 | 0.447 | 0.694 | 61.0% | 37.7% | **68.0%** | 0.485 |
| LightGBM tuned | 0.429 | 0.448 | 0.694 | **69.5%** | **44.6%** | 52.6% | 0.482 |
| CatBoost tuned | **0.445** | 0.457 | **0.698** | 67.1% | 41.9% | 56.3% | 0.480 |

Average precision (AP) evaluates how well the model ranks actual positive cases across possible thresholds. ROC-AUC is another ranking metric. F1 balances precision and recall at the chosen alert threshold. CatBoost leads the validation ranking metric and narrowly leads test ROC-AUC. Logistic regression retains the highest test AP. XGBoost detects the most shifted tasks at its validation-derived threshold, with additional false alerts.

![Confusion matrices for logistic regression and tuned boosting classifiers](assets/intelligent-layer/boosting-confusion-matrices.png)

| Classifier | Threshold | True negatives | False positives | False negatives | True positives |
| --- | ---: | ---: | ---: | ---: | ---: |
| Logistic regression | 24.1% | 601 | 343 | 131 | 219 |
| XGBoost | 21.1% | 551 | 393 | 112 | 238 |
| LightGBM | 29.6% | 715 | 229 | 166 | 184 |
| CatBoost | 26.0% | 671 | 273 | 153 | 197 |

## 3. Completion date regression

All errors are measured in calendar days. The primary selection metric is MAE, the mean absolute difference between a suggested date and the task's actual completion date. RMSE weights larger errors more heavily.

| Model | Validation MAE ↓ | Test MAE ↓ | Test RMSE ↓ | Within ±2 days |
| --- | ---: | ---: | ---: | ---: |
| Ridge regression | 1.699 | 1.767 | 2.328 | 73.1% |
| Median linear regression | 1.624 | 1.677 | 2.565 | **77.5%** |
| Random forest | 1.696 | 1.710 | **2.282** | 74.1% |
| Histogram gradient boosting | 1.653 | **1.654** | 2.400 | 75.5% |
| XGBoost tuned | 1.631 | 1.684 | 2.494 | 76.0% |
| LightGBM tuned | **1.618** | 1.665 | 2.397 | 74.7% |
| CatBoost tuned | 1.623 | 1.671 | 2.411 | 74.9% |

LightGBM improves validation MAE by 0.035 days (about 2.1%) relative to the original histogram gradient boosting model. That gain did not carry over to the retrospective test period, where the original model's MAE is lower by 0.012 days. All three tuned algorithms select an absolute-error regression loss. XGBoost achieves the highest two-day coverage among the three new regressors.

![Model performance comparison on the retrospective test period](assets/intelligent-layer/boosting-comparison.png)

## 4. Best hyperparameters

| Model and target | Boosting iterations | Learning rate | Tree complexity | Category included |
| --- | ---: | ---: | --- | --- |
| XGBoost classifier | 200 | 0.02 | Depth 3, minimum child weight 25 | No |
| LightGBM classifier | 120 | 0.04 | 4 leaves, minimum child samples 40 | Yes |
| CatBoost classifier | 250 | 0.02 | Depth 2, L2 leaf regularization 3 | No |
| XGBoost regressor | 120 | 0.04 | Depth 3, minimum child weight 40 | Yes |
| LightGBM regressor | 200 | 0.04 | 4 leaves, minimum child samples 40 | Yes |
| CatBoost regressor | 250 | 0.02 | Depth 6, L2 leaf regularization 40 | No |

The full hyperparameter sets, including subsampling and regularization, are recorded in the [experiment manifest](../ml/artifacts/boosting_tuning/manifest.json). The selection of shallow trees or substantial regularization is consistent with the limited number of input fields and observations per feature combination.

### Are the differences meaningful?

A descriptive paired bootstrap resampled the same 1,294 test tasks 1,000 times. The 95% percentile intervals for each new model's difference in average precision versus logistic regression, and MAE versus histogram gradient boosting, include zero.

| New model | AP difference [95% interval] | MAE difference in days [95% interval] |
| --- | ---: | ---: |
| XGBoost | −0.014 [−0.034, +0.008] | +0.030 [−0.019, +0.079] |
| LightGBM | −0.013 [−0.031, +0.005] | +0.012 [−0.020, +0.043] |
| CatBoost | −0.004 [−0.015, +0.008] | +0.017 [−0.014, +0.047] |

These intervals describe task-level uncertainty on the previously evaluated period. They support caution about interpreting the small performance differences as stable model improvements.

## 5. Conclusion and artifacts

The recommended candidate pair for further validation is **CatBoost for shift risks and LightGBM for completion estimates**, based on the chronological validation criterion. The original models have the strongest observed retrospective performance on the primary test metrics and remain suitable for the initial Intelligent Layer. A new holdout from actual Dovqo task histories will help establish whether the modest validation improvements generalize.

- [All 144 configurations and validation scores](../ml/artifacts/boosting_tuning/tuning_trials.csv)
- [Classifier comparison](../ml/artifacts/boosting_tuning/classification_comparison.csv) and [regressor comparison](../ml/artifacts/boosting_tuning/regression_comparison.csv)
- [Classifier predictions](../ml/artifacts/boosting_tuning/classification_predictions.csv) and [regressor predictions](../ml/artifacts/boosting_tuning/regression_predictions.csv)
- [Paired bootstrap comparisons](../ml/artifacts/boosting_tuning/paired_bootstrap_differences.csv)
- Fitted classifiers: [XGBoost](../ml/artifacts/boosting_tuning/xgboost_classification.joblib), [LightGBM](../ml/artifacts/boosting_tuning/lightgbm_classification.joblib), [CatBoost](../ml/artifacts/boosting_tuning/catboost_classification.joblib)
- Fitted regressors: [XGBoost](../ml/artifacts/boosting_tuning/xgboost_regression.joblib), [LightGBM](../ml/artifacts/boosting_tuning/lightgbm_regression.joblib), [CatBoost](../ml/artifacts/boosting_tuning/catboost_regression.joblib)
- [Training reproduction instructions](../ml/README.md)

All six boosting model files were loaded and independently verified against their 7,764 saved test predictions. The experiment uses XGBoost 3.0.2, LightGBM 4.6.0 and CatBoost 1.2.8.
