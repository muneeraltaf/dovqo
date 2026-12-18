# Intelligent Layer ML training

This pipeline trains and compares tabular models for predicting a due date shift and suggesting an actual completion date at task creation. Both models use allocated lead days, priority, recurrence and category. They are evaluated on the same chronological test period.

## Reproduce the training

Use Python 3.12 and the supplied original CSV. From the repository root:

```sh
python3.12 -m venv ml/.venv
source ml/.venv/bin/activate
python -m pip install -r ml/requirements.txt
python ml/train.py /path/to/todolist.csv
```

The default output directory is `ml/artifacts/`. Use `--output` to choose another directory. The input CSV is read in place and generated artifacts are ignored by Git to keep the source and cleaned data local.

The chronological selection split trains on tasks created and completed before July 2025, validates on July–September tasks completed before October, and reserves October–December creations for testing. After selection, every candidate is refitted with all completed outcomes available before October. Shift thresholds are chosen by validation F1 and the selected shift model by validation average precision. The selected completion model minimises validation mean absolute error on rounded calendar dates.

## Generated artifacts

| File | Contents |
| --- | --- |
| `cleaned_tasks.csv` | Canonical dates, normalized categorical values, shift and completion labels, and split assignments. |
| `classification_metrics.csv` | Validation and test metrics and confusion counts for every shift model and baseline. |
| `regression_metrics.csv` | Validation and test date errors for every completion model and baseline. |
| `shift_classifier.joblib` | Selected fitted shift-probability pipeline. |
| `completion_regressor.joblib` | Selected fitted completion-offset pipeline. |
| `manifest.json` | Dataset hash, model selections, alert threshold, inputs, data audit, split counts and dependency versions. |
| `test_predictions.csv` | Individual predictions, actual outcomes and completion date errors on the held-out tasks. |
| `confusion_matrix.png`, `model_comparison.png` | Visual evaluations of the test results. |

## Predict a new task

```sh
python ml/predict.py \
  --created 2026-12-18 \
  --due 2027-01-03 \
  --priority low \
  --recurrence non-recurring \
  --category 'Software Engineering'
```

The classifier returns an estimated shift probability and a decision based on the validation-derived alert threshold. The regressor estimates a signed offset from the original due date, rounded to a calendar day and bounded by the task creation date. The command marks lead times outside the training range and unseen categories. Load the generated model files only from trusted local training runs.

See the [dataset analysis](../docs/intelligent-layer-dataset-report.md) and [model training report](../docs/intelligent-layer-model-training.md) for the exploratory findings and evaluation results.

## Tune additional boosting models

After generating `cleaned_tasks.csv`, use the additional dependencies and run:

```sh
python -m pip install -r ml/requirements-boosting.txt
python ml/tune_boosting.py --trials 24
```

On macOS, XGBoost and LightGBM require the OpenMP runtime (`libomp`). Install it through the system package manager if needed, or set `DYLD_LIBRARY_PATH` to the directory of a compatible local `libomp.dylib`.

This compares XGBoost, LightGBM and CatBoost for classification and regression against all seven original model configurations. Twenty-four configurations per algorithm and task are evaluated across three expanding chronological folds before October 2025. Each tuned model is refitted with the same pre-October cohort and evaluated retrospectively on the previously evaluated October–December tasks.

The default output is `ml/artifacts/boosting_tuning/`, containing all six fitted boosting pipelines, every trial's hyperparameters and validation metrics, comparative test metrics, task-level predictions, confusion matrices, performance charts and paired bootstrap comparisons. See the [boosting comparison report](../docs/intelligent-layer-boosting-comparison.md).

## Train voting and stacking ensembles

After tuning the boosting models, run:

```sh
python ml/train_ensembles.py
```

The command uses the cleaned CSV and the selected boosting hyperparameters from the preceding experiment. It produces time-based out-of-fold predictions from the base models, fits learned voting weights and stacking models using only earlier completed outcomes, and compares five ensemble methods per prediction task.

The default output is `ml/artifacts/ensembles/`. The two ensemble bundles include the fitted base models, combination methods and selected ensemble. The comparison and verification results are described in the [ensemble report](../docs/intelligent-layer-ensemble-comparison.md).

To use a saved ensemble, call `predict_ensemble` from `ml/train_ensembles.py` with its loaded bundle and a DataFrame containing `lead_days`, `priority`, `recurrence` and `category`. The function returns shift probabilities (vote shares for hard voting) or whole-day completion offsets. The classification bundle contains each method's alert threshold.

## Export the selected models to Dovqo

The app uses the original `shift_classifier.joblib` and `completion_regressor.joblib` pipelines. To regenerate the browser model and reference cases from a training run:

```sh
python ml/export_browser_models.py
npm run test
```

The export contains the fitted scaler, categorical encoding, logistic coefficients and all 180 numerical regression trees. Dovqo evaluates these parameters locally, using the original shift threshold and calendar-day rounding. The exporter also saves reference predictions for every supported feature combination to the local artifacts directory.
