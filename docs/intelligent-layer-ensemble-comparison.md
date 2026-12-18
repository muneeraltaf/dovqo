# Intelligent Layer — Voting and stacking ensembles

Generated fitted ensembles and task-level predictions are saved locally under `ml/artifacts/ensembles/`. Run the [training instructions](../ml/README.md) to regenerate those files.

## Summary

Ten ensemble methods were trained and evaluated using the strongest individual model configurations from the earlier experiments. Five target date shifts, and five estimate actual task completion dates.

The strongest ensembles show small improvements on some metrics, although the models are already highly correlated. Logistic stacking raises retrospective test average precision from 0.4612 to 0.4627. Voting raises recall at some alert thresholds, and regression blending reduces RMSE slightly. The original completion model retains the lowest retrospective mean absolute error (MAE) of 1.654 days.

## 1. Models and combination methods

| Prediction | Base models |
| --- | --- |
| Shift classification | Logistic regression, random forest, XGBoost, LightGBM, CatBoost |
| Completion date regression | Histogram gradient boosting, median linear regression, random forest, XGBoost, LightGBM, CatBoost |

Classification methods:

- **Hard voting** uses majority decisions from five base classifiers whose individual thresholds were fitted on previous out-of-fold data.
- **Soft voting** averages the five estimated shift probabilities.
- **Top-three soft voting** averages CatBoost, logistic regression and XGBoost, selected as the three highest-ranked base learners by earlier validation mean average precision.
- **Weighted soft voting** learns nonnegative weights for the probabilities, summing to one, by minimizing regularized Brier loss on earlier out-of-fold predictions.
- **Logistic stacking** trains a regularized logistic regression model on the five base probability columns.

Regression methods:

- **Mean voting** and **median voting** combine the six models' continuous estimated completion offsets.
- **Weighted voting** learns nonnegative weights using a regularized smooth absolute-error objective.
- **Ridge stacking** and **median stacking** learn an additional model over the six base predictions, emphasizing squared error and absolute error respectively.

All regression estimates are rounded to calendar days only after combination. Suggested dates cannot precede task creation.

## 2. Chronological evaluation

Combining predictions from models fitted on the same records can introduce leakage. To evaluate stacking fairly, the base models were trained on tasks completed before each chronological cutoff, and the meta-models used previous out-of-fold predictions with outcomes known before that cutoff. An additional March warm-up window provides enough historical meta-training examples before the April validation fold.

| Creation window | Base training tasks | Earlier meta-training tasks | Evaluation tasks |
| --- | ---: | ---: | ---: |
| March (warm-up) | 619 | — | 390 |
| April–May | 1,026 | 246 | 864 |
| June–July | 1,864 | 1,084 | 817 |
| August–September | 2,702 | 1,922 | 721 |
| October–December (retrospective test) | 3,572 | 2,792 | 1,294 |

The three April–September validation folds contain 2,402 tasks. Their predictions select the ensembles and final classifier alert thresholds (maximum pooled F1, with hard voting fixed at majority vote). The final ensemble stackers and weights are fitted with 2,792 earlier out-of-fold observations, including the March warm-up. Base models are refitted with all 3,572 outcomes known before October.

The base hyperparameters were frozen from the previous experiments, where they were selected using these earlier periods. The validation comparison is therefore exploratory conditional on those previously tuned configurations. The October–December set has already been evaluated, so the test results are retrospective. Fresh historical data is needed to confirm the gains.

## 3. Due date shift classification

| Model or ensemble | Validation mean AP ↑ | Test AP ↑ | Test ROC-AUC ↑ | Accuracy | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Logistic regression | 0.4408 | 0.4612 | 0.6958 | 63.4% | 39.0% | 62.6% | 0.4803 |
| Random forest | 0.4262 | 0.4542 | 0.6968 | 64.8% | 40.3% | 62.0% | 0.4882 |
| XGBoost | 0.4337 | 0.4468 | 0.6941 | 61.0% | 37.7% | **68.0%** | 0.4852 |
| LightGBM | 0.4290 | 0.4480 | 0.6935 | 69.5% | **44.6%** | 52.6% | 0.4823 |
| CatBoost | **0.4445** | 0.4572 | **0.6985** | 67.1% | 41.9% | 56.3% | 0.4805 |
| Hard voting | 0.3790 | 0.3764 | 0.6524 | 66.8% | 41.8% | 57.7% | 0.4850 |
| Soft voting | 0.4378 | 0.4625 | 0.6971 | 62.9% | 39.0% | 65.7% | 0.4894 |
| **Top-three soft voting** | 0.4423 | 0.4611 | 0.6970 | 62.8% | 38.9% | 66.3% | **0.4905** |
| Weighted soft voting | 0.4374 | 0.4613 | 0.6971 | 69.0% | 44.1% | 54.6% | 0.4879 |
| Logistic stacking | 0.4357 | **0.4627** | 0.6979 | **69.6%** | 44.4% | 50.3% | 0.4719 |

Top-three soft voting is the strongest ensemble by the primary validation metric (mean average precision, or AP). CatBoost remains the strongest individual validation performer. Logistic stacking has the highest retrospective test AP, with a gain of only 0.0016 (about 0.34% relative) versus logistic regression. Its lower recall at the selected threshold explains the lower F1.

At its validation-derived threshold, top-three voting correctly detects 232 of 350 actual shifts, compared to 219 for logistic regression when both thresholds are selected on the same three folds. It produces 364 false positives, compared to 343 for logistic regression. The originally saved logistic model uses a separate 29.4% threshold and has test recall 54.3%, precision 44.7% and F1 0.4903. This provides additional context for the threshold-dependent comparison.

Hard voting has lower AP because the five discrete votes collapse probability scores into fewer distinct ranking levels. Weighted soft voting achieves a precision and recall combination close to that of the original saved classifier. The fitted soft voting weights are distributed fairly evenly, from 17.0% for random forest to 23.1% for CatBoost.

![Confusion matrices for the voting and stacking ensembles and logistic regression](assets/intelligent-layer/ensemble-confusion-matrices.png)

## 4. Completion date regression

| Model or ensemble | Validation MAE ↓ | Test MAE ↓ | Test RMSE ↓ | Within ±2 days ↑ |
| --- | ---: | ---: | ---: | ---: |
| Histogram gradient boosting | 1.6528 | **1.6538** | 2.4001 | 75.5% |
| Median linear regression | 1.6241 | 1.6770 | 2.5651 | **77.5%** |
| Random forest | 1.6957 | 1.7102 | **2.2821** | 74.1% |
| XGBoost | 1.6307 | 1.6839 | 2.4937 | 76.0% |
| LightGBM | **1.6182** | 1.6654 | 2.3974 | 74.7% |
| CatBoost | 1.6228 | 1.6708 | 2.4107 | 74.9% |
| Mean voting | 1.6353 | 1.6615 | 2.3852 | 75.1% |
| Median voting | 1.6257 | 1.6692 | 2.4197 | 75.3% |
| Weighted voting | 1.6311 | 1.6662 | 2.3758 | 75.2% |
| Ridge stacking | 1.7052 | 1.7767 | 2.3120 | 73.9% |
| **Median stacking** | 1.6245 | 1.6716 | 2.4329 | 75.3% |

All error metrics are in calendar days. Median stacking has the lowest validation MAE of the ensembles, while LightGBM has the lowest overall validation MAE. Mean voting gives the lowest retrospective test MAE among the ensembles. It remains 0.008 days higher than the current histogram gradient boosting regressor.

Weighted voting reduces retrospective RMSE by about 1.0% compared with the current model. Ridge stacking reduces it by about 3.7%, while increasing MAE to 1.777 days. Random forest still has the lowest retrospective RMSE overall. This reflects the trade-off between minimizing typical date differences and reducing large misses.

![Ensemble performance on the historical test period](assets/intelligent-layer/ensemble-comparison.png)

## 5. Why the gains were small

The five classifier scores have pairwise Pearson correlations of 0.920–0.991 on the validation predictions. The six regression estimates have correlations of 0.946–0.996. Models with such similar predictions tend to make similar mistakes, especially when they all rely on the same four creation-time attributes.

A paired bootstrap resampled the 1,294 retrospective test tasks 1,000 times to describe the uncertainty in the difference against the original model. Positive AP differences and negative MAE differences favor the ensemble.

| Ensemble | Metric difference vs. original model | 95% percentile interval |
| --- | ---: | ---: |
| Soft voting | AP +0.0013 | −0.0054 to +0.0078 |
| Top-three soft voting | AP −0.0001 | −0.0036 to +0.0034 |
| Logistic stacking | AP +0.0016 | −0.0034 to +0.0067 |
| Mean voting | MAE +0.0077 days | −0.0255 to +0.0410 |
| Weighted voting | MAE +0.0124 days | −0.0216 to +0.0479 |
| Median stacking | MAE +0.0178 days | −0.0178 to +0.0549 |

The intervals include zero for these small differences. They are descriptive comparisons on the previously evaluated data. Hard voting has a substantially lower AP, and ridge stacking has a substantially higher MAE on this period.

## 6. Conclusion and artifacts

The most promising ensemble candidates for subsequent validation are **top-three soft voting** for shift probability and **median stacking** for completion dates. The existing logistic regression and histogram gradient boosting models remain competitive on the primary metrics. An independent period of Dovqo task history and richer task features would provide more opportunity to improve prediction quality.

- [Classifier comparison metrics](../ml/artifacts/ensembles/classification_comparison.csv) and [regressor comparison metrics](../ml/artifacts/ensembles/regression_comparison.csv)
- [Fitted classifier ensembles](../ml/artifacts/ensembles/classification_ensembles.joblib) and [fitted regression ensembles](../ml/artifacts/ensembles/regression_ensembles.joblib)
- [Classification validation predictions](../ml/artifacts/ensembles/classification_validation_predictions.csv) and [test predictions](../ml/artifacts/ensembles/classification_test_predictions.csv)
- [Regression validation predictions](../ml/artifacts/ensembles/regression_validation_predictions.csv) and [test offset predictions](../ml/artifacts/ensembles/regression_test_predictions.csv)
- [Bootstrap differences](../ml/artifacts/ensembles/paired_bootstrap_differences.csv) and [experiment manifest](../ml/artifacts/ensembles/manifest.json)
- [Reproducible training instructions](../ml/README.md)

Each of the ten ensemble methods was independently reloaded from the saved bundles, and its predictions on all 1,294 retrospective test tasks were verified.
