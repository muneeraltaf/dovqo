"""Generate Intelligent Layer predictions with the saved model pipelines."""

import argparse
from datetime import date, timedelta
import json
from pathlib import Path

import joblib
import pandas as pd


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--created", type=date.fromisoformat, required=True)
    parser.add_argument("--due", type=date.fromisoformat, required=True)
    parser.add_argument("--priority", type=str.lower, required=True,
                        choices=["low", "medium", "high", "urgent"])
    parser.add_argument("--recurrence", type=str.lower, required=True,
                        choices=["none", "non-recurring", "daily", "weekly", "bi-weekly", "monthly"])
    parser.add_argument("--category", required=True)
    parser.add_argument("--artifacts", type=Path, default=Path(__file__).parent / "artifacts")
    args = parser.parse_args()

    lead_days = (args.due - args.created).days
    if lead_days < 0:
        parser.error("The original due date must be on or after creation.")

    manifest = json.loads((args.artifacts / "manifest.json").read_text())
    categories = {name.casefold(): name for name in manifest["training_categories"]}
    category = categories.get(args.category.strip().casefold(), args.category.strip())
    recurrence = "non-recurring" if args.recurrence == "none" else args.recurrence
    features = pd.DataFrame([{
        "lead_days": lead_days,
        "priority": args.priority,
        "recurrence": recurrence,
        "category": category,
    }], columns=manifest["features"])

    classifier = joblib.load(args.artifacts / "shift_classifier.joblib")
    regressor = joblib.load(args.artifacts / "completion_regressor.joblib")
    shift_probability = float(classifier.predict_proba(features)[0, 1])
    threshold = manifest["selection"]["shift_threshold"]
    estimated_offset = max(-lead_days, round(float(regressor.predict(features)[0])))
    lower, upper = manifest["training_lead_range"]

    result = {
        "original_due_date": args.due.isoformat(),
        "shift_probability": shift_probability,
        "shift_alert_threshold": threshold,
        "predicted_shift": shift_probability >= threshold,
        "suggested_completion_date": (args.due + timedelta(days=estimated_offset)).isoformat(),
        "estimated_offset_days": estimated_offset,
        "lead_time_outside_training_range": not lower <= lead_days <= upper,
        "known_category": category in manifest["training_categories"],
    }
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
