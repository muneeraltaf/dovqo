"""Evaluate voting and stacking using chronological out-of-fold predictions."""

import argparse
import json
from pathlib import Path

import joblib
import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from scipy.optimize import minimize
from sklearn.base import clone
from sklearn.linear_model import LogisticRegression, QuantileRegressor, Ridge
from sklearn.metrics import ConfusionMatrixDisplay, average_precision_score, mean_absolute_error
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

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
from tune_boosting import ALGORITHMS, WINDOWS, build_model


WARMUP_WINDOW = ("2025-03-01", "2025-04-01")
CURRENT_MODELS = {"classification": "Logistic regression", "regression": "Histogram gradient boosting"}


def base_models(task, configs):
    if task == "classification":
        existing = classifiers()
        models = {name: existing[name] for name in ("Logistic regression", "Random forest")}
    else:
        existing = regressors()
        models = {name: existing[name] for name in ("Histogram gradient boosting", "Median linear regression",
                                                      "Random forest")}
    models.update({name: build_model(name, task, configs[task][name]) for name in ALGORITHMS})
    return models


def make_folds(data):
    folds = []
    for index, (start, stop) in enumerate((WARMUP_WINDOW, *WINDOWS)):
        start, stop = pd.Timestamp(start), pd.Timestamp(stop)
        train = data.loc[data["completion_date"].lt(start)]
        target = data.loc[data["creation_date"].ge(start) & data["creation_date"].lt(stop)
                          & data["completion_date"].lt(TEST_START)].copy()
        target["fold"] = index
        folds.append((start, train, target))
    return folds


def fit_base_models(models, task, training):
    target = "is_shifted" if task == "classification" else "completion_offset_days"
    return {name: clone(model).fit(training[FEATURES], training[target]) for name, model in models.items()}


def base_predictions(models, task, features):
    columns = []
    for model in models.values():
        if task == "classification":
            columns.append(model.predict_proba(features)[:, 1])
        else:
            # Preserve continuous offsets until the ensemble has combined them.
            columns.append(model.predict(features))
    return np.column_stack(columns)


def blend_weights(matrix, labels, task):
    equal = np.full(matrix.shape[1], 1 / matrix.shape[1])

    def objective(weights):
        residual = matrix @ weights - labels
        if task == "classification":
            loss = np.mean(residual ** 2)
        else:
            # Smooth absolute error supports stable constrained optimization.
            loss = np.mean(np.sqrt(residual ** 2 + 0.25) - 0.5)
        return loss + 0.01 * np.sum((weights - equal) ** 2)

    result = minimize(objective, equal, method="SLSQP", bounds=[(0.0, 1.0)] * len(equal),
                      constraints=[{"type": "eq", "fun": lambda w: w.sum() - 1.0}],
                      options={"ftol": 1e-10, "maxiter": 200})
    if not result.success:
        raise RuntimeError(f"Ensemble weight optimization failed: {result.message}")
    return result.x


def fit_combiners(task, names, matrix, labels):
    weights = blend_weights(matrix, labels, task)
    if task == "classification":
        top = [names.index(name) for name in ("CatBoost", "Logistic regression", "XGBoost")]
        thresholds = np.array([choose_threshold(labels, scores) for scores in matrix.T])
        stack = make_pipeline(StandardScaler(), LogisticRegression(C=0.1, solver="liblinear",
                                                                  random_state=RANDOM_SEED))
        stack.fit(matrix, labels)
        return {
            "Hard voting": {"kind": "hard", "thresholds": thresholds},
            "Soft voting": {"kind": "mean"},
            "Top-three soft voting": {"kind": "subset_mean", "indices": top},
            "Weighted soft voting": {"kind": "weighted", "weights": weights},
            "Logistic stacking": {"kind": "classifier", "model": stack},
        }

    ridge = make_pipeline(StandardScaler(), Ridge(alpha=10.0))
    median = make_pipeline(StandardScaler(), QuantileRegressor(quantile=0.5, alpha=0.005))
    ridge.fit(matrix, labels)
    median.fit(matrix, labels)
    return {
        "Mean voting": {"kind": "mean"},
        "Median voting": {"kind": "median"},
        "Weighted voting": {"kind": "weighted", "weights": weights},
        "Ridge stacking": {"kind": "regressor", "model": ridge},
        "Median stacking": {"kind": "regressor", "model": median},
    }


def combine(combiner, matrix):
    kind = combiner["kind"]
    if kind == "mean":
        return matrix.mean(axis=1)
    if kind == "subset_mean":
        return matrix[:, combiner["indices"]].mean(axis=1)
    if kind == "median":
        return np.median(matrix, axis=1)
    if kind == "weighted":
        return matrix @ combiner["weights"]
    if kind == "hard":
        return (matrix >= combiner["thresholds"]).mean(axis=1)
    if kind == "classifier":
        return combiner["model"].predict_proba(matrix)[:, 1]
    if kind == "regressor":
        return combiner["model"].predict(matrix)
    raise ValueError(f"Unknown ensemble method: {kind}")


def predict_ensemble(bundle, features, method=None):
    """Return probabilities (or vote shares) or rounded completion offsets."""
    method = method or bundle["selected_ensemble"]
    matrix = base_predictions(bundle["base_models"], bundle["task"], features[FEATURES])
    estimates = combine(bundle["combiners"][method], matrix)
    if bundle["task"] == "regression":
        return calendar_offsets(estimates, features["lead_days"])
    return estimates


def chronological_predictions(models, task, folds):
    names = list(models)
    target_column = "is_shifted" if task == "classification" else "completion_offset_days"
    previous = []
    validation_parts = []
    fold_details = []
    for index, (start, training, target) in enumerate(folds):
        fitted = fit_base_models(models, task, training)
        base_matrix = base_predictions(fitted, task, target[FEATURES])
        base_rows = target[["task_id", "creation_date", "completion_date", "lead_days",
                            "is_shifted", "completion_offset_days", "fold"]].copy()
        base_rows[names] = base_matrix
        if index:
            earlier = pd.concat(previous, ignore_index=True)
            earlier = earlier.loc[earlier["completion_date"].lt(start)]
            combiners = fit_combiners(task, names, earlier[names].to_numpy(), earlier[target_column].to_numpy())
            comparison = base_rows.copy()
            for name, combiner in combiners.items():
                comparison[name] = combine(combiner, base_matrix)
            validation_parts.append(comparison)
            fold_details.append({"validation_start": start.date().isoformat(), "base_training": len(training),
                                 "meta_training": len(earlier), "validation": len(target)})
            print(f"{task} validation {start.date()}: {len(training)} base training, "
                  f"{len(earlier)} meta training, {len(target)} validation", flush=True)
        else:
            print(f"{task} warm-up {start.date()}: {len(training)} base training, {len(target)} predictions", flush=True)
        previous.append(base_rows)
    return pd.concat(validation_parts, ignore_index=True), pd.concat(previous, ignore_index=True), fold_details


def metrics_for(task, predictions, names, split, thresholds=None):
    results = []
    for name in names:
        estimates = predictions[name].to_numpy()
        if task == "classification":
            labels = predictions["is_shifted"]
            row = classification_metrics(name, split, labels, estimates, thresholds[name])
            if name == "Hard voting":
                row["brier"] = None  # A hard vote share is not a calibrated probability.
        else:
            row = regression_metrics(name, split, predictions, estimates)
        if split == "cross_validation":
            fold_scores = []
            for _, data in predictions.groupby("fold", sort=True):
                if task == "classification":
                    fold_scores.append(average_precision_score(data["is_shifted"], data[name]))
                else:
                    offsets = calendar_offsets(data[name], data["lead_days"])
                    fold_scores.append(mean_absolute_error(data["completion_offset_days"], offsets))
            row["mean_fold_selection_score"] = float(np.mean(fold_scores))
        results.append(row)
    return results


def select_best(metrics, task, names):
    eligible = [row for row in metrics if row["model"] in names]
    if task == "classification":
        return max(eligible, key=lambda row: (row["mean_fold_selection_score"], row["average_precision"]))["model"]
    return min(eligible, key=lambda row: (row["mae_days"], row["rmse_days"]))["model"]


def paired_differences(task, test, ensemble_names):
    rng = np.random.default_rng(RANDOM_SEED)
    reference_name = CURRENT_MODELS[task]
    rows = []
    for name in ensemble_names:
        if task == "classification":
            labels = test["is_shifted"].to_numpy()
            reference, candidate = test[reference_name].to_numpy(), test[name].to_numpy()

            def difference(ix):
                return (average_precision_score(labels[ix], candidate[ix])
                        - average_precision_score(labels[ix], reference[ix]))

            metric = "average_precision_difference"
        else:
            labels = test["completion_offset_days"].to_numpy()
            reference = calendar_offsets(test[reference_name].to_numpy(), test["lead_days"])
            candidate = calendar_offsets(test[name].to_numpy(), test["lead_days"])
            paired_error = np.abs(candidate - labels) - np.abs(reference - labels)

            def difference(ix):
                return paired_error[ix].mean()

            metric = "mae_days_difference"
        observed = difference(np.arange(len(test)))
        samples = [difference(rng.integers(0, len(test), len(test))) for _ in range(1000)]
        lower, upper = np.quantile(samples, [0.025, 0.975])
        rows.append({"task": task, "model": name, "metric": metric, "difference": observed,
                     "lower_95": lower, "upper_95": upper})
    return rows


def save_results(task, models, folds, final_training, testing, output):
    validation, meta_data, fold_details = chronological_predictions(models, task, folds)
    base_names = list(models)
    target = "is_shifted" if task == "classification" else "completion_offset_days"
    combiners = fit_combiners(task, base_names, meta_data[base_names].to_numpy(), meta_data[target].to_numpy())
    ensemble_names = list(combiners)
    names = [*base_names, *ensemble_names]
    thresholds = {}
    if task == "classification":
        thresholds = {name: choose_threshold(validation[target], validation[name]) for name in names}
        thresholds["Hard voting"] = 0.5
    cv_metrics = metrics_for(task, validation, names, "cross_validation", thresholds)
    selected = select_best(cv_metrics, task, ensemble_names)
    overall = select_best(cv_metrics, task, names)

    fitted = fit_base_models(models, task, final_training)
    matrix = base_predictions(fitted, task, testing[FEATURES])
    test = testing[["task_id", "creation_date", "original_due_date", "completion_date", "lead_days",
                    "is_shifted", "completion_offset_days"]].copy()
    test[base_names] = matrix
    for name, combiner in combiners.items():
        test[name] = combine(combiner, matrix)
    test_metrics = metrics_for(task, test, names, "test", thresholds)
    results = pd.DataFrame([*cv_metrics, *test_metrics])
    results.to_csv(output / f"{task}_comparison.csv", index=False)
    validation.to_csv(output / f"{task}_validation_predictions.csv", index=False, date_format="%Y-%m-%d")
    test.to_csv(output / f"{task}_test_predictions.csv", index=False, date_format="%Y-%m-%d")

    bundle = {"task": task, "base_models": fitted, "combiners": combiners,
              "selected_ensemble": selected, "thresholds": thresholds}
    joblib.dump(bundle, output / f"{task}_ensembles.joblib", compress=3)
    reloaded = joblib.load(output / f"{task}_ensembles.joblib")
    for name in ensemble_names:
        actual = predict_ensemble(reloaded, testing[FEATURES], name)
        expected = test[name].to_numpy()
        if task == "regression":
            expected = calendar_offsets(expected, test["lead_days"])
        np.testing.assert_allclose(actual, expected, rtol=1e-6, atol=1e-7)

    summary = {"base_models": base_names, "ensemble_methods": ensemble_names,
               "selected_ensemble": selected, "overall_validation_winner": overall,
               "folds": fold_details, "meta_training_tasks": len(meta_data), "thresholds": thresholds,
               "final_voting_weights": dict(zip(base_names, next(c["weights"].tolist() for c in combiners.values()
                                                              if c["kind"] == "weighted")))}
    print(f"{task} validation winner: {overall}; best ensemble: {selected}", flush=True)
    print(results.loc[results["split"].eq("test")].to_string(index=False), flush=True)
    validation[base_names].corr().to_csv(output / f"{task}_base_prediction_correlations.csv")
    return results, summary, paired_differences(task, test, ensemble_names)


def plot_comparison(results, summaries, output):
    fig, axes = plt.subplots(1, 2, figsize=(14, 5.7), layout="constrained")
    settings = (("classification", "average_precision", "Shift prediction", "Average precision ↑", True),
                ("regression", "mae_days", "Completion date estimation", "MAE in calendar days ↓", False))
    for ax, (task, metric, title, xlabel, ascending) in zip(axes, settings):
        names = [CURRENT_MODELS[task], *summaries[task]["ensemble_methods"]]
        frame = results[task].loc[results[task]["split"].eq("test") & results[task]["model"].isin(names)]
        frame = frame.sort_values(metric, ascending=ascending)
        colors = ["#a8b8c9" if name == CURRENT_MODELS[task] else "#116b65" for name in frame["model"]]
        bars = ax.barh(frame["model"], frame[metric], color=colors)
        ax.bar_label(bars, labels=[f"{value:.3f}" for value in frame[metric]], padding=4)
        ax.set_xlim(0, frame[metric].max() * 1.19)
        ax.set_title(title, loc="left", fontweight="bold")
        ax.set_xlabel(xlabel)
        ax.spines[["top", "right", "left"]].set_visible(False)
        ax.tick_params(axis="y", length=0)
        ax.grid(axis="x", alpha=0.2)
        ax.set_axisbelow(True)
    fig.suptitle("Ensembles on the October–December 2025 historical test tasks", fontsize=15)
    fig.savefig(output / "model_comparison.png", dpi=180, facecolor="white")
    plt.close(fig)

    fig, axes = plt.subplots(2, 3, figsize=(14, 9), layout="constrained")
    names = ("Logistic regression", "Hard voting", "Soft voting", "Top-three soft voting",
             "Weighted soft voting", "Logistic stacking")
    for name, ax in zip(names, axes.flat):
        row = results["classification"].loc[results["classification"]["model"].eq(name)
                                             & results["classification"]["split"].eq("test")].iloc[0]
        matrix = np.array([[row["true_negative"], row["false_positive"]],
                           [row["false_negative"], row["true_positive"]]], dtype=int)
        ConfusionMatrixDisplay(matrix, display_labels=["No shift", "Shift"]).plot(
            ax=ax, cmap="Blues", values_format="d", colorbar=False, im_kw={"vmin": 0, "vmax": 944})
        ax.set_title(f"{name}\nThreshold {row['threshold']:.1%}", pad=8)
        ax.set_xlabel("Predicted")
        ax.set_ylabel("Actual")
    fig.suptitle("Shift confusion matrices · validation thresholds and majority vote", fontsize=14)
    fig.savefig(output / "confusion_matrices.png", dpi=180, facecolor="white")
    plt.close(fig)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    artifacts = Path(__file__).parent / "artifacts"
    parser.add_argument("--dataset", type=Path, default=artifacts / "cleaned_tasks.csv")
    parser.add_argument("--boosting-manifest", type=Path, default=artifacts / "boosting_tuning" / "manifest.json")
    parser.add_argument("--output", type=Path, default=artifacts / "ensembles")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)

    data = pd.read_csv(args.dataset, keep_default_na=False,
                       parse_dates=["creation_date", "original_due_date", "completion_date"])
    data = data.sort_values(["creation_date", "task_id"]).reset_index(drop=True)
    configs = json.loads(args.boosting_manifest.read_text())["selected_hyperparameters"]
    folds = make_folds(data)
    final_training = data.loc[data["completion_date"].lt(TEST_START)]
    testing = data.loc[data["creation_date"].ge(TEST_START)]
    results, summaries, bootstrap = {}, {}, []
    for task in ("classification", "regression"):
        models = base_models(task, configs)
        results[task], summaries[task], differences = save_results(
            task, models, folds, final_training, testing, args.output)
        bootstrap.extend(differences)

    plot_comparison(results, summaries, args.output)
    pd.DataFrame(bootstrap).to_csv(args.output / "paired_bootstrap_differences.csv", index=False)
    manifest = {"final_base_training_tasks": len(final_training), "test_tasks": len(testing),
                "test_previously_evaluated": True, "warmup_window": WARMUP_WINDOW,
                "base_hyperparameters": "Frozen from previous model training and boosting tuning",
                "tasks": summaries}
    (args.output / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"Verified saved ensemble predictions and wrote {args.output.resolve()}", flush=True)


if __name__ == "__main__":
    main()
