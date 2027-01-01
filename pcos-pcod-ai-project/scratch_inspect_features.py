import joblib
import os

for name in ("profile", "full"):
    path = os.path.join("models", f"clinical_{name}.pkl")
    if os.path.exists(path):
        print(name, list(joblib.load(path).feature_names_in_))
    else:
        print(path, "not found")
