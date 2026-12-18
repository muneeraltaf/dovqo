"""Train and compare creation-time prediction models for Dovqo tasks."""

import argparse
import hashlib
import json
from pathlib import Path

import joblib
import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import scipy
import sklearn
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import (
    HistGradientBoostingClassifier,
    HistGradientBoostingRegressor,
    RandomForestClassifier,
    RandomForestRegressor,
)
from sklearn.linear_model import LogisticRegression, QuantileRegressor, Ridge
from sklearn.metrics import (
    ConfusionMatrixDisplay,
    accuracy_score,
    average_precision_score,
    balanced_accuracy_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    median_absolute_error,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
    root_mean_squared_error,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler


RANDOM_SEED = 42
FEATURES = ["lead_days", "priority", "recurrence", "category"]
VALIDATION_START = pd.Timestamp("2025-07-01")
TEST_START = pd.Timestamp("2025-10-01")
PRIORITIES = {"low", "medium", "high", "urgent"}
RECURRENCES = {"non-recurring", "daily", "weekly", "bi-weekly", "monthly"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def clean_data(path):
    # The literal None represents absence of recurrence or a shift reason.
    raw = pd.read_csv(path, dtype=str, keep_default_na=False)
    raw = raw.apply(lambda column: column.str.strip())

    def date(column, optional=False):
        values = raw[column]
        if optional:
            values = values.replace("", pd.NA)
        return pd.to_datetime(values, format="%d-%m-%Y", errors="raise")

    def number(column):
        values = pd.to_numeric(raw[column], errors="raise")
        require(values.notna().all() and values.mod(1).eq(0).all(),
                f"{column} must contain integers")
        return values.astype(int)

    creation = date("Task Creation Date")
    due = date("Due Date")
    revised = date("Date Shifted", optional=True)
    completed = date("Date Completed")
    deadline = revised.fillna(due)
    elapsed = (completed - creation).dt.days
    lead = (due - creation).dt.days
    extension = (deadline - due).dt.days
    final_offset = (completed - deadline).dt.days
    shifted = revised.notna().astype(int)
    recurrence = raw["Repeated Task"].str.lower().replace("none", "non-recurring")
    priority = raw["Priority"].str.lower()
    reason = raw["Shift Reason"].replace("None", pd.NA)
    shift_count = number("shift_count")

    required_columns = raw.columns.difference(["Date Shifted"])
    require(raw[required_columns].ne("").all().all(), "Unexpected blank source value")
    require(not raw["Task ID"].duplicated().any(), "Duplicate task IDs")
    require(not raw.drop(columns=["S.No", "Task ID"]).duplicated().any(),
            "Duplicate task records")
    require(creation.notna().all() and due.notna().all() and completed.notna().all(),
            "Required date is missing")
    require(lead.ge(0).all() and elapsed.ge(0).all(), "Dates precede creation")
    require((priority.isin(PRIORITIES) & recurrence.isin(RECURRENCES)).all(),
            "Unknown priority or recurrence")
    require(completed.eq(date("Actual Complete Date")).all(), "Completion dates disagree")
    require(deadline.eq(date("Deadline")).all(), "Final deadlines disagree")
    require(lead.eq(number("allocated_lead_days")).all(), "Allocated days disagree")
    require(shifted.eq(number("is_shifted")).all(), "Shift labels disagree")
    require(shift_count.ge(0).all(), "Negative shift count")
    require(shifted.eq(shift_count.gt(0).astype(int)).all(), "Shift counts disagree")
    require(shifted.eq(reason.notna().astype(int)).all(), "Shift reasons disagree")
    require(extension.eq(number("shift_days")).all(), "Shift days disagree")
    require(final_offset.eq(number("completion_difference_days")).all(),
            "Completion offsets disagree")
    require(elapsed.clip(lower=1).eq(number("actual_duration_days")).all(),
            "Stored duration disagrees with the documented one-day minimum")
    require(final_offset.gt(0).astype(int).eq(number("is_delayed")).all(),
            "Delay flags disagree")
    expected_status = np.select([final_offset.lt(0), final_offset.gt(0)],
                                ["Early", "Delayed"], default="On Time")
    require(raw["delay_status"].eq(expected_status).all(), "Delay status disagrees")
    require(raw["is_repeated"].eq(np.where(recurrence.eq("non-recurring"), "No", "Yes")).all(),
            "Recurrence flags disagree")

    clean = pd.DataFrame({
        "task_id": raw["Task ID"],
        "creation_date": creation,
        "original_due_date": due,
        "task_name": raw["Task Name"],
        "priority": priority,
        "recurrence": recurrence,
        "category": raw["Category"],
        "lead_days": lead,
        "revised_due_date": revised,
        "completion_date": completed,
        "shift_reason": reason,
        "shift_count": shift_count,
        "shift_days": extension,
        "is_shifted": shifted,
        "elapsed_days": elapsed,
        "completion_offset_days": (completed - due).dt.days,
    }).sort_values(["creation_date", "task_id"]).reset_index(drop=True)

    audit = {
        "source_rows": len(raw),
        "cleaned_rows": len(clean),
        "genuine_missing_values": 0,
        "structural_missing_revised_dates": int(revised.isna().sum()),
        "structural_missing_shift_reasons": int(reason.isna().sum()),
        "same_day_durations_corrected_to_zero": int(elapsed.eq(0).sum()),
    }
    return clean, audit


def split_data(clean):
    created = clean["creation_date"]
    completed = clean["completion_date"]
    training = (created < VALIDATION_START) & (completed < VALIDATION_START)
    validation = ((created >= VALIDATION_START) & (created < TEST_START)
                  & (completed < TEST_START))
    final_training = (created < TEST_START) & (completed < TEST_START)
    testing = created >= TEST_START

    clean["selection_split"] = np.select(
        [training, validation, testing], ["train", "validation", "test"],
        default="crosses_cutoff",
    )
    clean["eligible_for_final_fit"] = final_training
    parts = [clean.loc[mask].copy() for mask in (training, validation, final_training, testing)]
    for part in parts:
        require(len(part) > 0 and part["is_shifted"].nunique() == 2,
                "Each chronological split needs both shift outcomes")
    return parts


def pipeline(estimator):
    preprocess = ColumnTransformer([
        ("lead", StandardScaler(), ["lead_days"]),
        ("categories", OneHotEncoder(handle_unknown="ignore", sparse_output=False),
         ["priority", "recurrence", "category"]),
    ])
    return Pipeline([("preprocess", preprocess), ("model", estimator)])


def classifiers():
    return {
        "Logistic regression": pipeline(LogisticRegression(
            C=1.0, solver="liblinear", max_iter=1000, random_state=RANDOM_SEED)),
        "Random forest": pipeline(RandomForestClassifier(
            n_estimators=300, max_depth=7, min_samples_leaf=20,
            random_state=RANDOM_SEED, n_jobs=2)),
        "Histogram gradient boosting": pipeline(HistGradientBoostingClassifier(
            max_iter=150, max_leaf_nodes=15, min_samples_leaf=30,
            learning_rate=0.05, l2_regularization=3, early_stopping=False,
            random_state=RANDOM_SEED)),
    }


def regressors():
    return {
        "Ridge regression": pipeline(Ridge(alpha=5.0)),
        "Median linear regression": pipeline(QuantileRegressor(quantile=0.5, alpha=0.002)),
        "Random forest": pipeline(RandomForestRegressor(
            n_estimators=300, max_depth=9, min_samples_leaf=20,
            random_state=RANDOM_SEED, n_jobs=2)),
        "Histogram gradient boosting": pipeline(HistGradientBoostingRegressor(
            loss="absolute_error", max_iter=180, max_leaf_nodes=15, min_samples_leaf=30,
            learning_rate=0.05, l2_regularization=1, early_stopping=False,
            random_state=RANDOM_SEED)),
    }


def lead_bucket(lead):
    return np.digitize(lead, [5, 10, 15], right=True)


def classification_baselines(history, target):
    prior = history["is_shifted"].mean()
    bucket_rates = history.groupby(lead_bucket(history["lead_days"]))["is_shifted"].mean()
    bucket_scores = pd.Series(lead_bucket(target["lead_days"])).map(bucket_rates).fillna(prior)
    return {
        "Majority class": np.full(len(target), prior),
        "Lead-time bucket rate": bucket_scores.to_numpy(),
    }


def regression_baselines(history, target):
    offsets = history.groupby("lead_days")["completion_offset_days"].median()
    estimates = target["lead_days"].map(offsets).fillna(history["completion_offset_days"].median())
    return {
        "Original due date": np.zeros(len(target)),
        "Historical lead-time median": estimates.to_numpy(),
    }


def choose_threshold(labels, scores):
    precision, recall, thresholds = precision_recall_curve(labels, scores)
    denominator = precision[:-1] + recall[:-1]
    f1 = np.divide(2 * precision[:-1] * recall[:-1], denominator,
                   out=np.zeros_like(denominator), where=denominator != 0)
    # Prefer the higher threshold when validation F1 ties, to reduce alerts.
    best = np.flatnonzero(np.isclose(f1, f1.max()))[-1]
    return float(thresholds[best])


def classification_metrics(name, split, labels, scores, threshold):
    predicted = scores >= threshold
    tn, fp, fn, tp = confusion_matrix(labels, predicted, labels=[0, 1]).ravel()
    return {
        "model": name, "split": split, "threshold": float(threshold),
        "average_precision": float(average_precision_score(labels, scores)),
        "roc_auc": float(roc_auc_score(labels, scores)),
        "accuracy": float(accuracy_score(labels, predicted)),
        "balanced_accuracy": float(balanced_accuracy_score(labels, predicted)),
        "precision": float(precision_score(labels, predicted, zero_division=0)),
        "recall": float(recall_score(labels, predicted, zero_division=0)),
        "f1": float(f1_score(labels, predicted, zero_division=0)),
        "brier": float(brier_score_loss(labels, scores)),
        "true_negative": int(tn), "false_positive": int(fp),
        "false_negative": int(fn), "true_positive": int(tp),
    }


def calendar_offsets(estimates, lead_days):
    # A suggested date must be a whole calendar day on or after creation.
    return np.maximum(np.rint(estimates), -np.asarray(lead_days)).astype(int)


def regression_metrics(name, split, target, estimates):
    actual = target["completion_offset_days"].to_numpy()
    predicted = calendar_offsets(estimates, target["lead_days"])
    error = predicted - actual
    return {
        "model": name, "split": split,
        "mae_days": float(mean_absolute_error(actual, predicted)),
        "median_absolute_error_days": float(median_absolute_error(actual, predicted)),
        "rmse_days": float(root_mean_squared_error(actual, predicted)),
        "within_1_day": float(np.mean(np.abs(error) <= 1)),
        "within_2_days": float(np.mean(np.abs(error) <= 2)),
        "within_3_days": float(np.mean(np.abs(error) <= 3)),
        "mean_signed_error_days": float(np.mean(error)),
        "p90_absolute_error_days": float(np.quantile(np.abs(error), 0.9)),
    }


def fit_and_compare(training, validation, final_training, testing):
    shift_models = classifiers()
    completion_models = regressors()
    shift_scores = classification_baselines(training, validation)
    date_estimates = regression_baselines(training, validation)

    for name, model in shift_models.items():
        print(f"Validating shift model: {name}", flush=True)
        model.fit(training[FEATURES], training["is_shifted"])
        shift_scores[name] = model.predict_proba(validation[FEATURES])[:, 1]
    for name, model in completion_models.items():
        print(f"Validating completion model: {name}", flush=True)
        model.fit(training[FEATURES], training["completion_offset_days"])
        date_estimates[name] = model.predict(validation[FEATURES])

    thresholds = {name: choose_threshold(validation["is_shifted"], scores)
                  for name, scores in shift_scores.items() if name != "Majority class"}
    thresholds["Majority class"] = 0.5
    shift_results = [classification_metrics(name, "validation", validation["is_shifted"],
                                            scores, thresholds[name])
                     for name, scores in shift_scores.items()]
    date_results = [regression_metrics(name, "validation", validation, estimates)
                    for name, estimates in date_estimates.items()]

    # Selection uses only the validation period. Refit every candidate on all
    # available pre-test outcomes, then evaluate once on later-created tasks.
    selected_shift = max((r for r in shift_results if r["model"] in shift_models),
                         key=lambda r: (r["average_precision"], -r["brier"]))["model"]
    selected_date = min((r for r in date_results if r["model"] in completion_models),
                        key=lambda r: (r["mae_days"], r["rmse_days"]))["model"]
    print(f"Validation selections: {selected_shift} / {selected_date}", flush=True)

    shift_scores = classification_baselines(final_training, testing)
    date_estimates = regression_baselines(final_training, testing)
    for name, model in shift_models.items():
        model.fit(final_training[FEATURES], final_training["is_shifted"])
        shift_scores[name] = model.predict_proba(testing[FEATURES])[:, 1]
    for name, model in completion_models.items():
        model.fit(final_training[FEATURES], final_training["completion_offset_days"])
        date_estimates[name] = model.predict(testing[FEATURES])

    shift_results.extend(classification_metrics(name, "test", testing["is_shifted"],
                                                scores, thresholds[name])
                         for name, scores in shift_scores.items())
    date_results.extend(regression_metrics(name, "test", testing, estimates)
                        for name, estimates in date_estimates.items())

    models = {
        "shift": shift_models[selected_shift],
        "completion": completion_models[selected_date],
        "shift_name": selected_shift,
        "completion_name": selected_date,
        "shift_threshold": thresholds[selected_shift],
    }
    return (models, pd.DataFrame(shift_results), pd.DataFrame(date_results),
            shift_scores[selected_shift], date_estimates[selected_date])


def plot_confusion_matrix(labels, scores, threshold, model_name, path):
    matrix = confusion_matrix(labels, scores >= threshold, labels=[0, 1])
    fig, ax = plt.subplots(figsize=(7.6, 6.2), layout="constrained")
    ConfusionMatrixDisplay(matrix, display_labels=["No shift", "Shift"]).plot(
        ax=ax, cmap="Blues", colorbar=False, values_format=",d")
    for r in range(2):
        for c in range(2):
            percentage = matrix[r, c] / matrix[r].sum()
            text = ax.text(c, r + 0.21, f"{percentage:.1%} of actual",
                           ha="center", va="center", fontsize=10)
            if matrix[r, c] > matrix.max() / 2:
                text.set_color("white")
    ax.set_title(f"Due date shift confusion matrix\n{model_name} · threshold {threshold:.1%}",
                 fontsize=14, pad=16)
    ax.set_xlabel("Predicted outcome", labelpad=10)
    ax.set_ylabel("Actual outcome", labelpad=10)
    fig.savefig(path, dpi=180, facecolor="white")
    plt.close(fig)


def plot_model_comparison(shift_metrics, date_metrics, selected_shift, selected_date, path):
    fig, axes = plt.subplots(1, 2, figsize=(15, 5.8), layout="constrained")
    specs = [
        (axes[0], shift_metrics, "average_precision", selected_shift,
         "Shift prediction", "Average precision (higher is better)", True),
        (axes[1], date_metrics, "mae_days", selected_date,
         "Completion date estimation", "Mean absolute error in days (lower is better)", False),
    ]
    for ax, metrics, metric, selected, title, xlabel, ascending in specs:
        data = metrics.loc[metrics["split"].eq("test")].sort_values(metric, ascending=ascending)
        names = data["model"].tolist()
        colors = ["#116b65" if name == selected else "#a8b8c9" for name in names]
        bars = ax.barh(names, data[metric], color=colors)
        labels = [f"{value:.3f}" if metric == "average_precision" else f"{value:.2f}"
                  for value in data[metric]]
        ax.bar_label(bars, labels=labels, padding=5, fontsize=10)
        ax.set_xlim(0, max(data[metric]) * 1.2)
        ax.set_title(title, loc="left", fontsize=14, fontweight="bold")
        ax.set_xlabel(xlabel)
        ax.spines[["top", "right", "left"]].set_visible(False)
        ax.tick_params(axis="y", length=0)
        ax.grid(axis="x", alpha=0.2)
        ax.set_axisbelow(True)
    fig.suptitle("Model performance on October–December 2025 test tasks\n"
                 "Teal indicates the model selected on earlier validation data",
                 fontsize=15)
    fig.savefig(path, dpi=180, facecolor="white")
    plt.close(fig)


def summarise_split(data):
    return {"tasks": len(data), "shifted": int(data["is_shifted"].sum()),
            "first_creation_date": data["creation_date"].min().date().isoformat(),
            "last_creation_date": data["creation_date"].max().date().isoformat(),
            "last_completion_date": data["completion_date"].max().date().isoformat()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset", type=Path, help="Path to todolist.csv")
    parser.add_argument("--output", type=Path, default=Path(__file__).parent / "artifacts")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)

    clean, audit = clean_data(args.dataset)
    training, validation, final_training, testing = split_data(clean)
    clean.to_csv(args.output / "cleaned_tasks.csv", index=False, date_format="%Y-%m-%d")

    models, shift_metrics, date_metrics, shift_scores, date_estimates = fit_and_compare(
        training, validation, final_training, testing)
    shift_metrics.to_csv(args.output / "classification_metrics.csv", index=False)
    date_metrics.to_csv(args.output / "regression_metrics.csv", index=False)

    shift_threshold = models["shift_threshold"]
    offsets = calendar_offsets(date_estimates, testing["lead_days"])
    predictions = testing[["task_id", "creation_date", "original_due_date", "priority",
                           "recurrence", "category", "lead_days", "is_shifted",
                           "completion_date", "completion_offset_days"]].copy()
    predictions["shift_probability"] = shift_scores
    predictions["predicted_shift"] = (shift_scores >= shift_threshold).astype(int)
    predictions["suggested_completion_date"] = (
        predictions["original_due_date"] + pd.to_timedelta(offsets, unit="D"))
    predictions["completion_error_days"] = offsets - predictions["completion_offset_days"]
    predictions.to_csv(args.output / "test_predictions.csv", index=False, date_format="%Y-%m-%d")

    joblib.dump(models["shift"], args.output / "shift_classifier.joblib", compress=3)
    joblib.dump(models["completion"], args.output / "completion_regressor.joblib", compress=3)
    manifest = {
        "source_sha256": hashlib.sha256(args.dataset.read_bytes()).hexdigest(),
        "versions": {"scikit_learn": sklearn.__version__, "pandas": pd.__version__,
                     "numpy": np.__version__, "matplotlib": matplotlib.__version__,
                     "joblib": joblib.__version__, "scipy": scipy.__version__},
        "random_seed": RANDOM_SEED,
        "features": FEATURES,
        "training_lead_range": [int(final_training["lead_days"].min()),
                                int(final_training["lead_days"].max())],
        "training_categories": sorted(final_training["category"].unique().tolist()),
        "audit": audit,
        "splits": {"training": summarise_split(training), "validation": summarise_split(validation),
                   "final_training": summarise_split(final_training), "test": summarise_split(testing)},
        "selection": {"shift_model": models["shift_name"], "shift_threshold": shift_threshold,
                      "shift_selection_metric": "validation average precision",
                      "completion_model": models["completion_name"],
                      "completion_selection_metric": "validation mean absolute error in calendar days",
                      "completion_target": "signed calendar-day offset from original due date"},
    }
    (args.output / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    plot_confusion_matrix(testing["is_shifted"], shift_scores, shift_threshold,
                          models["shift_name"], args.output / "confusion_matrix.png")
    plot_model_comparison(shift_metrics, date_metrics, models["shift_name"],
                          models["completion_name"], args.output / "model_comparison.png")

    print("\nClassification test metrics:\n", shift_metrics.query("split == 'test'").to_string(index=False))
    print("\nRegression test metrics:\n", date_metrics.query("split == 'test'").to_string(index=False))
    print(f"\nArtifacts saved to {args.output.resolve()}")


if __name__ == "__main__":
    main()
