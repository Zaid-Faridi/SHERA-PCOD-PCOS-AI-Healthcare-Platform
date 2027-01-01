"""Trains and tests the two clinical models used by app.py.

    python train_tabular.py

profile  Uses only the 12 answers every user gives. This is the default model.
full     Adds ultrasound follicle counts and lab values. Used when the follicle
         counts of both ovaries are entered.

A single model trained on all 41 columns scored 90% here, but the app never collects
most of them. With those columns filled by median values it found only about a third
of the PCOS cases, so each model is now tested with the inputs users really give.
"""
import json
import os

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold
from sklearn.pipeline import Pipeline

PROFILE = ["Age (yrs)", "Weight (Kg)", "Height(Cm)", "BMI", "Cycle(R/I)", "Weight gain(Y/N)",
           "hair growth(Y/N)", "Skin darkening (Y/N)", "Hair loss(Y/N)", "Pimples(Y/N)",
           "Fast food (Y/N)", "Reg.Exercise(Y/N)"]
FOLLICLES = ["Follicle No. (L)", "Follicle No. (R)"]
LABS = ["Endometrium (mm)", "LH(mIU/mL)", "FSH(mIU/mL)", "FSH/LH", "AMH(ng/mL)", "TSH (mIU/L)", "RBS(mg/dl)"]
MODELS = {"profile": PROFILE, "full": PROFILE + FOLLICLES + LABS}
# What the user enters in each test: (model, filled-in columns)
TESTS = {
    "profile": ("profile", PROFILE),
    "full": ("full", PROFILE + FOLLICLES),             # follicle counts only, the harder case
    "full_with_labs": ("full", PROFILE + FOLLICLES + LABS),
}
FOLDS, REPEATS = 5, 5
HERE = os.path.dirname(os.path.abspath(__file__))
MODEL_DIR = os.path.join(HERE, "models")


def new_model():
    return Pipeline([
        ("imp", SimpleImputer(strategy="median")),
        ("rf", RandomForestClassifier(n_estimators=300, min_samples_leaf=5, class_weight="balanced", random_state=42)),
    ])


def main():
    df = pd.read_csv(os.path.join(HERE, "Dataset", "clinical_data.csv"))
    df.columns = df.columns.str.strip()
    y = df["PCOS (Y/N)"].astype(int).to_numpy()
    X = df[MODELS["full"]].apply(pd.to_numeric, errors="coerce")

    # Every patient is scored by models that never saw them
    probs = {name: np.zeros((REPEATS, len(y))) for name in TESTS}
    for r in range(REPEATS):
        for train, test in StratifiedKFold(FOLDS, shuffle=True, random_state=r).split(X, y):
            fitted = {name: new_model().fit(X[cols].iloc[train], y[train]) for name, cols in MODELS.items()}
            for name, (model, given) in TESTS.items():
                rows = X[MODELS[model]].iloc[test].copy()
                rows[[c for c in rows if c not in given]] = np.nan
                probs[name][r, test] = fitted[model].predict_proba(rows)[:, 1]

    truth = np.tile(y, (REPEATS, 1))
    tests = {}
    for name, p in probs.items():
        flagged = p > 0.5
        tests[name] = {
            "roc_auc": round(float(np.mean([roc_auc_score(y, row) for row in p])), 3),
            "accuracy": round(float((flagged == truth).mean()), 3),
            "pcos_found": round(float(flagged[truth == 1].mean()), 3),
            "wrongly_flagged": round(float(flagged[truth == 0].mean()), 3),
            "pcos_rated_minimal": round(float((p[truth == 1] <= 0.3).mean()), 3),
        }

    metrics = {
        "model_version": "v2-profile-full",
        "method": f"{FOLDS}-fold cross-validation repeated {REPEATS} times",
        "patients": len(y),
        "pcos_patients": int(y.sum()),
        "accuracy_if_always_no": round(float(1 - y.mean()), 3),
        "tests": tests,
        "top_features": {},
    }
    for name, cols in MODELS.items():
        model = new_model().fit(X[cols], y)   # the saved models use every patient
        joblib.dump(model, os.path.join(MODEL_DIR, f"clinical_{name}.pkl"), compress=3)
        ranked = sorted(zip(cols, model["rf"].feature_importances_), key=lambda item: -item[1])
        metrics["top_features"][name] = {col: round(float(value), 3) for col, value in ranked[:7]}

    with open(os.path.join(MODEL_DIR, "tabular_metrics.json"), "w") as f:
        json.dump(metrics, f, indent=2)
        f.write("\n")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
