"""Export the selected scikit-learn pipelines for local browser inference."""

import argparse
import itertools
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import LogisticRegression


def preprocessing(pipeline):
    transformer = pipeline.named_steps["preprocess"]
    scaler = transformer.named_transformers_["lead"]
    categories = transformer.named_transformers_["categories"].categories_
    return {
        "leadMean": float(scaler.mean_[0]),
        "leadScale": float(scaler.scale_[0]),
        "priorities": categories[0].tolist(),
        "recurrences": categories[1].tolist(),
        "categories": categories[2].tolist(),
    }


def export_models(artifacts, output):
    manifest = json.loads((artifacts / "manifest.json").read_text())
    shift = joblib.load(artifacts / "shift_classifier.joblib")
    completion = joblib.load(artifacts / "completion_regressor.joblib")
    transform = preprocessing(shift)
    if transform != preprocessing(completion):
        raise ValueError("The pipelines require different preprocessing")
    classifier = shift.named_steps["model"]
    regressor = completion.named_steps["model"]
    if not isinstance(classifier, LogisticRegression) or not isinstance(regressor, HistGradientBoostingRegressor):
        raise ValueError("The browser export requires the original Logistic Regression and Histogram Gradient Boosting models")
    if classifier.classes_.tolist() != [0, 1]:
        raise ValueError("Expected a binary logistic classifier with shift as positive class")

    trees = []
    for stage in regressor._predictors:
        if len(stage) != 1:
            raise ValueError("Expected a single-output regressor")
        tree = []
        for node in stage[0].nodes:
            if node["is_leaf"]:
                tree.append([float(node["value"])])
            else:
                if node["is_categorical"]:
                    raise ValueError("Expected only numerical splits following one-hot encoding")
                tree.append([int(node["feature_idx"]), float(node["num_threshold"]),
                             int(node["left"]), int(node["right"])])
        trees.append(tree)

    model = {
        "version": 1,
        "sourceSha256": manifest["source_sha256"],
        "trainingLeadRange": manifest["training_lead_range"],
        "shiftThreshold": manifest["selection"]["shift_threshold"],
        "preprocessing": transform,
        "classifier": {"intercept": float(classifier.intercept_[0]),
                       "coefficients": classifier.coef_[0].tolist()},
        "regressor": {"baseline": float(regressor._baseline_prediction[0, 0]), "trees": trees},
    }
    output.mkdir(parents=True, exist_ok=True)
    (output / "model.json").write_text(json.dumps(model, separators=(",", ":")) + "\n")

    # Independent references from the original fitted pipelines on every supported input.
    lo, hi = model["trainingLeadRange"]
    inputs = pd.DataFrame(itertools.product(range(lo, hi + 1), transform["priorities"],
                                            transform["recurrences"], transform["categories"]),
                          columns=manifest["features"])
    scores = shift.predict_proba(inputs)[:, 1]
    offsets = completion.predict(inputs)
    references = inputs.assign(shift_probability=scores, raw_offset=offsets,
                               offset_days=np.maximum(np.rint(offsets), -inputs["lead_days"]).astype(int))
    references.to_json(artifacts / "browser_reference_predictions.json", orient="records", double_precision=15)
    # Small fixed reference sample used by the application's unit tests.
    sample = references.iloc[np.linspace(0, len(references) - 1, 12, dtype=int)]
    (output / "model-reference.json").write_text(sample.to_json(orient="records", double_precision=15) + "\n")
    print(f"Exported {len(trees)} fitted trees and {len(references)} reference predictions")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    root = Path(__file__).resolve().parent.parent
    parser.add_argument("--artifacts", type=Path, default=root / "ml" / "artifacts")
    parser.add_argument("--output", type=Path, default=root / "src" / "lib" / "intelligence")
    args = parser.parse_args()
    export_models(args.artifacts, args.output)
