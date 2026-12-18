"""Chronologically tune XGBoost, LightGBM and CatBoost for both predictions."""

import argparse
import json
from pathlib import Path

import catboost
import joblib
import lightgbm
import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import xgboost
from sklearn.base import clone
from sklearn.compose import ColumnTransformer
from sklearn.metrics import (
    ConfusionMatrixDisplay,
    average_precision_score,
    mean_absolute_error,
    roc_auc_score,
)
from sklearn.model_selection import ParameterSampler
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

from train import (
    FEATURES,
    RANDOM_SEED,
    TEST_START,
    calendar_offsets,
    choose_threshold,
    classification_metrics,
    classifiers,
    regression_metrics,
    regressors,
)


ALGORITHMS = ("XGBoost", "LightGBM", "CatBoost")
WINDOWS = (("2025-04-01", "2025-06-01"), ("2025-06-01", "2025-08-01"),
           ("2025-08-01", "2025-10-01"))


def chronological_folds(data):
    folds = []
    for start, stop in WINDOWS:
        start, stop = pd.Timestamp(start), pd.Timestamp(stop)
        train = data.loc[data["completion_date"].lt(start)]
        validation = data.loc[data["creation_date"].ge(start)
                              & data["creation_date"].lt(stop)
                              & data["completion_date"].lt(TEST_START)]
        folds.append((train, validation))
    return folds


def search_space(algorithm, task):
    common = {"use_category": [True, False], "learning_rate": [0.02, 0.04, 0.07, 0.1],
              "subsample": [0.8, 1.0]}
    if algorithm == "XGBoost":
        space = dict(common, n_estimators=[60, 120, 200, 350], max_depth=[2, 3, 4, 5],
                     min_child_weight=[5, 12, 25, 40], colsample_bytree=[0.8, 1.0],
                     reg_alpha=[0.0, 0.3, 1.0, 3.0], reg_lambda=[1.0, 5.0, 15.0, 30.0],
                     gamma=[0.0, 0.5, 1.0])
        anchor = {"use_category": False, "learning_rate": 0.05, "subsample": 1.0,
                  "n_estimators": 120, "max_depth": 2, "min_child_weight": 12,
                  "colsample_bytree": 1.0, "reg_alpha": 0.3, "reg_lambda": 10.0, "gamma": 0.0}
        if task == "regression":
            space["objective"] = ["reg:absoluteerror", "reg:squarederror"]
            anchor["objective"] = "reg:absoluteerror"
    elif algorithm == "LightGBM":
        space = dict(common, n_estimators=[60, 120, 200, 350], num_leaves=[4, 7, 15, 25],
                     min_child_samples=[20, 40, 70, 100], colsample_bytree=[0.8, 1.0],
                     reg_alpha=[0.0, 0.3, 1.0, 3.0], reg_lambda=[1.0, 5.0, 15.0, 30.0])
        anchor = {"use_category": False, "learning_rate": 0.05, "subsample": 1.0,
                  "n_estimators": 120, "num_leaves": 7, "min_child_samples": 40,
                  "colsample_bytree": 1.0, "reg_alpha": 0.3, "reg_lambda": 10.0}
        if task == "regression":
            space["objective"] = ["regression_l1", "regression"]
            anchor["objective"] = "regression_l1"
    else:
        space = dict(common, iterations=[80, 150, 250, 400], depth=[2, 3, 4, 5, 6],
                     l2_leaf_reg=[3.0, 10.0, 20.0, 40.0], random_strength=[0.2, 1.0, 3.0],
                     one_hot_max_size=[2, 10])
        anchor = {"use_category": False, "learning_rate": 0.05, "subsample": 1.0,
                  "iterations": 150, "depth": 3, "l2_leaf_reg": 10.0,
                  "random_strength": 1.0, "one_hot_max_size": 10}
        if task == "regression":
            space["loss_function"] = ["MAE", "RMSE"]
            anchor["loss_function"] = "MAE"
    return space, anchor


def build_model(algorithm, task, config):
    parameters = dict(config)
    selected = FEATURES if parameters.pop("use_category") else FEATURES[:-1]
    categorical = selected[1:]
    if algorithm == "CatBoost":
        transform = ColumnTransformer([("features", "passthrough", selected)],
                                      verbose_feature_names_out=False).set_output(transform="pandas")
        common = dict(cat_features=categorical, random_seed=RANDOM_SEED, thread_count=2,
                      verbose=False, allow_writing_files=False, bootstrap_type="Bernoulli", has_time=True)
        if task == "classification":
            estimator = catboost.CatBoostClassifier(loss_function="Logloss", **common, **parameters)
        else:
            estimator = catboost.CatBoostRegressor(**common, **parameters)
    else:
        transform = ColumnTransformer([
            ("lead", "passthrough", ["lead_days"]),
            ("categories", OneHotEncoder(handle_unknown="ignore", sparse_output=False), categorical),
        ], verbose_feature_names_out=False).set_output(transform="pandas")
        if algorithm == "XGBoost":
            common = dict(tree_method="hist", n_jobs=2, random_state=RANDOM_SEED, verbosity=0)
            if task == "classification":
                estimator = xgboost.XGBClassifier(objective="binary:logistic", eval_metric="logloss",
                                                   **common, **parameters)
            else:
                estimator = xgboost.XGBRegressor(eval_metric="mae", **common, **parameters)
        else:
            common = dict(n_jobs=2, deterministic=True, force_col_wise=True, verbosity=-1,
                          random_state=RANDOM_SEED, subsample_freq=1)
            if task == "classification":
                estimator = lightgbm.LGBMClassifier(objective="binary", **common, **parameters)
            else:
                estimator = lightgbm.LGBMRegressor(**common, **parameters)
    return Pipeline([("preprocess", transform), ("model", estimator)])


def fit_predict(model, task, training, target):
    label = "is_shifted" if task == "classification" else "completion_offset_days"
    fitted = clone(model).fit(training[FEATURES], training[label])
    if task == "classification":
        estimates = fitted.predict_proba(target[FEATURES])[:, 1]
    else:
        estimates = calendar_offsets(fitted.predict(target[FEATURES]), target["lead_days"])
    return fitted, estimates


def evaluate_folds(name, model, task, folds, validation):
    predictions = []
    fold_scores = []
    for training, target in folds:
        _, estimates = fit_predict(model, task, training, target)
        predictions.append(estimates)
        if task == "classification":
            fold_scores.append(average_precision_score(target["is_shifted"], estimates))
        else:
            fold_scores.append(mean_absolute_error(target["completion_offset_days"], estimates))
    estimates = np.concatenate(predictions)
    if task == "classification":
        threshold = choose_threshold(validation["is_shifted"], estimates)
        metrics = classification_metrics(name, "cross_validation", validation["is_shifted"],
                                         estimates, threshold)
        metrics["mean_fold_average_precision"] = float(np.mean(fold_scores))
    else:
        metrics = regression_metrics(name, "cross_validation", validation, estimates)
        metrics["mean_fold_mae_days"] = float(np.mean(fold_scores))
    for i, score in enumerate(fold_scores, start=1):
        metrics[f"fold_{i}_selection_score"] = float(score)
    return metrics


def selection_key(metrics, task):
    if task == "classification":
        return (metrics["mean_fold_average_precision"], -metrics["brier"])
    return (-metrics["mae_days"], -metrics["rmse_days"])


def tune(algorithm, task, folds, validation, trial_count):
    space, anchor = search_space(algorithm, task)
    configs = [anchor, *ParameterSampler(space, n_iter=trial_count - 1, random_state=RANDOM_SEED)]
    trials = []
    for index, config in enumerate(configs, start=1):
        model = build_model(algorithm, task, config)
        metrics = evaluate_folds(algorithm, model, task, folds, validation)
        metrics.update({"task": task, "trial": index,
                        "parameters": json.dumps(config, sort_keys=True)})
        trials.append(metrics)
        if index % 6 == 0 or index == len(configs):
            best = max(trials, key=lambda row: selection_key(row, task))
            score = selection_key(best, task)[0]
            print(f"{algorithm} {task}: {index}/{len(configs)} configurations; "
                  f"best validation score {abs(score):.4f}", flush=True)
    winner = max(trials, key=lambda row: selection_key(row, task))
    selected_config = json.loads(winner["parameters"])
    return build_model(algorithm, task, selected_config), winner, trials, selected_config


def comparison_chart(classification, regression, path):
    fig, axes = plt.subplots(1, 2, figsize=(14.5, 6), layout="constrained")
    specifications = [(axes[0], classification, "average_precision", "Shift prediction",
                       "Average precision (higher is better)", True),
                      (axes[1], regression, "mae_days", "Completion date estimation",
                       "Mean absolute error in days (lower is better)", False)]
    for ax, frame, metric, title, label, ascending in specifications:
        frame = frame.sort_values(metric, ascending=ascending)
        colors = ["#116b65" if name in ALGORITHMS else "#a8b8c9" for name in frame["model"]]
        bars = ax.barh(frame["model"], frame[metric], color=colors)
        ax.bar_label(bars, labels=[f"{value:.3f}" if ascending else f"{value:.2f}"
                                  for value in frame[metric]], padding=4, fontsize=10)
        ax.set_xlim(0, frame[metric].max() * 1.18)
        ax.set_title(title, loc="left", fontweight="bold")
        ax.set_xlabel(label)
        ax.spines[["top", "right", "left"]].set_visible(False)
        ax.tick_params(axis="y", length=0)
        ax.grid(axis="x", alpha=0.2)
        ax.set_axisbelow(True)
    fig.suptitle("Retrospective October–December 2025 model comparison\n"
                 "Teal: tuned boosting models · grey: existing models", fontsize=15)
    fig.savefig(path, dpi=180, facecolor="white")
    plt.close(fig)


def confusion_charts(classification, path):
    fig, axes = plt.subplots(2, 2, figsize=(10, 9), layout="constrained")
    names = ("Logistic regression", *ALGORITHMS)
    for name, ax in zip(names, axes.flat):
        row = classification.loc[classification["model"].eq(name)].iloc[0]
        matrix = np.array([[row["true_negative"], row["false_positive"]],
                           [row["false_negative"], row["true_positive"]]], dtype=int)
        ConfusionMatrixDisplay(matrix, display_labels=["No shift", "Shift"]).plot(
            ax=ax, cmap="Blues", values_format="d", colorbar=False, im_kw={"vmin": 0, "vmax": 944})
        ax.set_title(f"{name}\nAlert threshold {row['threshold']:.1%}", fontsize=12, pad=8)
        ax.set_xlabel("Predicted")
        ax.set_ylabel("Actual")
    fig.suptitle("Due date shift confusion matrices · same historical test tasks\n"
                 "All alert thresholds selected on the same earlier validation folds", fontsize=14)
    fig.savefig(path, dpi=180, facecolor="white")
    plt.close(fig)


def paired_bootstrap(classification, regression, iterations=1000):
    """Compare predictions for the same tasks using paired task resampling."""
    current_class = classification.loc[classification["model"].eq("Logistic regression")]
    current_reg = regression.loc[regression["model"].eq("Histogram gradient boosting")]
    labels = current_class["actual_shift"].to_numpy()
    reference_scores = current_class["probability"].to_numpy()
    reference_errors = current_reg["error_days"].abs().to_numpy()
    rng = np.random.default_rng(RANDOM_SEED)
    rows = []
    names = ("average_precision_difference", "roc_auc_difference", "mae_days_difference")
    for algorithm in ALGORITHMS:
        scores = classification.loc[classification["model"].eq(algorithm), "probability"].to_numpy()
        errors = regression.loc[regression["model"].eq(algorithm), "error_days"].abs().to_numpy()

        def differences(indices):
            y, predictions, reference = labels[indices], scores[indices], reference_scores[indices]
            return (average_precision_score(y, predictions) - average_precision_score(y, reference),
                    roc_auc_score(y, predictions) - roc_auc_score(y, reference),
                    np.mean(errors[indices] - reference_errors[indices]))

        observed = differences(np.arange(len(labels)))
        samples = [differences(rng.integers(0, len(labels), len(labels))) for _ in range(iterations)]
        lower, upper = np.quantile(samples, [0.025, 0.975], axis=0)
        rows.extend({"model": algorithm, "metric": name, "difference": observed[i],
                     "lower_95": lower[i], "upper_95": upper[i]} for i, name in enumerate(names))
    return pd.DataFrame(rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    artifacts = Path(__file__).parent / "artifacts"
    parser.add_argument("--dataset", type=Path, default=artifacts / "cleaned_tasks.csv")
    parser.add_argument("--output", type=Path, default=artifacts / "boosting_tuning")
    parser.add_argument("--trials", type=int, default=24, help="Configurations per algorithm and task")
    args = parser.parse_args()
    if args.trials < 2:
        parser.error("--trials must be at least 2")
    args.output.mkdir(parents=True, exist_ok=True)

    data = pd.read_csv(args.dataset, keep_default_na=False,
                       parse_dates=["creation_date", "original_due_date", "completion_date"])
    data = data.sort_values(["creation_date", "task_id"]).reset_index(drop=True)
    folds = chronological_folds(data)
    validation = pd.concat([target for _, target in folds])
    final_training = data.loc[data["completion_date"].lt(TEST_START)]
    testing = data.loc[data["creation_date"].ge(TEST_START)]
    print(f"Earlier validation: {len(validation)} tasks over {len(folds)} folds; "
          f"final fit: {len(final_training)}; test: {len(testing)}", flush=True)

    all_trials = []
    all_metrics = {}
    all_predictions = {}
    selected_configs = {}
    for task, existing_models in (("classification", classifiers()), ("regression", regressors())):
        metrics = []
        predictions = []
        candidates = []
        selected_configs[task] = {}

        for name, model in existing_models.items():
            cv = evaluate_folds(name, model, task, folds, validation)
            candidates.append((name, model, cv))
        for name in ALGORITHMS:
            model, cv, trials, config = tune(name, task, folds, validation, args.trials)
            all_trials.extend(trials)
            pd.DataFrame(all_trials).to_csv(args.output / "tuning_trials.csv", index=False)
            selected_configs[task][name] = config
            candidates.append((name, model, cv))

        for name, model, cv in candidates:
            fitted, estimates = fit_predict(model, task, final_training, testing)
            if task == "classification":
                test = classification_metrics(name, "test", testing["is_shifted"], estimates, cv["threshold"])
                output = pd.DataFrame({"model": name, "task_id": testing["task_id"],
                                       "actual_shift": testing["is_shifted"], "probability": estimates,
                                       "predicted_shift": (estimates >= cv["threshold"]).astype(int)})
            else:
                test = regression_metrics(name, "test", testing, estimates)
                dates = testing["original_due_date"] + pd.to_timedelta(estimates, unit="D")
                output = pd.DataFrame({"model": name, "task_id": testing["task_id"],
                                       "actual_completion_date": testing["completion_date"],
                                       "suggested_completion_date": dates,
                                       "error_days": estimates - testing["completion_offset_days"]})
            predictions.append(output)
            metrics.extend([cv, test])
            if name in ALGORITHMS:
                joblib.dump(fitted, args.output / f"{name.lower()}_{task}.joblib", compress=3)

        frame = pd.DataFrame(metrics)
        frame.to_csv(args.output / f"{task}_comparison.csv", index=False)
        all_predictions[task] = pd.concat(predictions, ignore_index=True)
        all_predictions[task].to_csv(args.output / f"{task}_predictions.csv", index=False,
                                     date_format="%Y-%m-%d")
        all_metrics[task] = frame
        print(f"{task} test metrics:\n{frame.loc[frame['split'].eq('test')].to_string(index=False)}", flush=True)

    cv_class = all_metrics["classification"].query("split == 'cross_validation'")
    cv_reg = all_metrics["regression"].query("split == 'cross_validation'")
    class_winner = max(cv_class.to_dict("records"), key=lambda row: selection_key(row, "classification"))
    reg_winner = max(cv_reg.to_dict("records"), key=lambda row: selection_key(row, "regression"))
    metadata = {
        "trial_configurations_per_algorithm_per_task": args.trials,
        "folds": [{"validation_window": list(window), "training_tasks": len(t), "validation_tasks": len(v)}
                  for window, (t, v) in zip(WINDOWS, folds)],
        "final_training_tasks": len(final_training), "test_tasks": len(testing),
        "test_previously_evaluated": True,
        "versions": {"xgboost": xgboost.__version__, "lightgbm": lightgbm.__version__,
                     "catboost": catboost.__version__},
        "selected_hyperparameters": selected_configs,
        "validation_winners": {"classification": class_winner["model"], "regression": reg_winner["model"]},
        "classification_thresholds": dict(zip(cv_class["model"], cv_class["threshold"])),
    }
    (args.output / "manifest.json").write_text(json.dumps(metadata, indent=2) + "\n")
    test_class = all_metrics["classification"].query("split == 'test'")
    test_reg = all_metrics["regression"].query("split == 'test'")
    comparison_chart(test_class, test_reg, args.output / "model_comparison.png")
    confusion_charts(test_class, args.output / "confusion_matrices.png")
    paired_bootstrap(all_predictions["classification"], all_predictions["regression"]).to_csv(
        args.output / "paired_bootstrap_differences.csv", index=False)
    print(f"Validation winners: {class_winner['model']} / {reg_winner['model']}", flush=True)
    print(f"Artifacts: {args.output.resolve()}", flush=True)


if __name__ == "__main__":
    main()
