"""Trains and tests the ultrasound reader used by app.py.

    python train_ultrasound.py PATH_TO_DATASET [--other FOLDER ...]

Dataset (CC BY 4.0, not stored in this repository):
    https://github.com/HananSaadat/ovarian_ultrasound_dataset
    Unpack it so PATH_TO_DATASET holds Normal/, Dominant_Follicle/ and PCO/.

--other takes folders of images from other sources. They are never trained on.
They only test whether unfamiliar images are answered with "other".

What keeps the results honest:
  * Most Normal images are colour photos of a different machine's screen, while every
    PCO image is a grayscale export from one machine. A model could tell them apart
    without looking at the ovary, so only the grayscale exports are used for training.
  * Near-identical images always stay on the same side of a train/test split.
  * Every reported number comes from images the scoring model had not seen.
"""
import argparse
import glob
import json
import os

import cv2
import numpy as np
import tensorflow as tf
from PIL import Image
from sklearn.decomposition import PCA
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from ultrasound import (BACKBONE_FILE, HEAD_FILE, METRICS_FILE, SIZE,
                        decide, embed, familiarity, prepare, unit)

LOW, HIGH = 0.35, 0.65          # between these the result is "other" (unclear)
KEEP = 95                       # percent of unseen familiar scans the similarity check should accept
FOLDS, REPEATS = 5, 5
MODEL_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models")


def images_in(folder):
    return sorted(p for p in glob.glob(os.path.join(glob.escape(folder), "**", "*"), recursive=True)
                  if p.lower().endswith((".jpg", ".jpeg", ".png")))


def load(path):
    """Returns (gray image, whether the file is in colour)."""
    rgb = np.asarray(Image.open(path).convert("RGB"))
    return np.asarray(Image.open(path).convert("L")), float(np.ptp(rgb, axis=2).mean()) >= 1


def embed_all(backbone, grays):
    return np.vstack([embed(backbone, [prepare(g) for g in grays[i:i + 32]]) for i in range(0, len(grays), 32)])


def duplicate_groups(grays):
    small = np.array([cv2.resize(g, (48, 48), interpolation=cv2.INTER_AREA).ravel() for g in grays], np.float32)
    small = unit(small - small.mean(axis=1, keepdims=True))
    groups = np.arange(len(grays))
    for i, j in zip(*np.where(np.triu(small @ small.T, 1) > 0.93)):
        groups[groups == groups[j]] = groups[i]
    return groups


def new_classifier():
    return make_pipeline(StandardScaler(), PCA(40, random_state=0),
                         LogisticRegression(C=0.02, max_iter=2000, class_weight="balanced"))


def variants(gray):
    """The same scan as a user might save it."""
    h, w = gray.shape
    _, jpeg = cv2.imencode(".jpg", gray, [cv2.IMWRITE_JPEG_QUALITY, 60])
    return {
        "recompressed": cv2.imdecode(jpeg, cv2.IMREAD_GRAYSCALE),
        "half size": cv2.resize(gray, (w // 2, h // 2), interpolation=cv2.INTER_AREA),
        "double size": cv2.resize(gray, (w * 2, h * 2), interpolation=cv2.INTER_CUBIC),
        "black border": cv2.copyMakeBorder(gray, h // 8, h // 8, w // 8, w // 8, cv2.BORDER_CONSTANT, value=0),
        "brighter": np.uint8(np.clip(gray.astype(np.float32) * 1.25, 0, 255)),
    }


def share(values):
    return round(float(np.mean(values)), 3) if len(values) else None


def outcome(found, kind):
    return share([f[0] == kind for f in found])


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("dataset")
    parser.add_argument("--other", nargs="*", default=[])
    args = parser.parse_args()

    grays, kinds, photos = [], [], []
    for kind in ("Normal", "Dominant_Follicle", "PCO"):
        paths = images_in(os.path.join(args.dataset, kind))
        if not paths:
            parser.error(f"no images found in {kind}/")
        for path in paths:
            gray, in_colour = load(path)
            if in_colour:
                photos.append(gray)
            else:
                grays.append(gray)
                kinds.append(kind)
    kinds = np.array(kinds)
    y = (kinds == "PCO").astype(int)
    groups = duplicate_groups(grays)
    print(f"{len(y)} scans from one machine ({y.sum()} PCO), {len(set(groups))} after grouping copies; "
          f"{len(photos)} colour photos kept for testing only")

    backbone = tf.keras.applications.MobileNetV2(include_top=False, weights="imagenet", input_shape=(SIZE, SIZE, 3))
    x = embed_all(backbone, grays)
    changed = {}
    for name in variants(grays[0]):
        changed[name] = embed_all(backbone, [variants(g)[name] for g in grays])

    # Repeated cross-validation: each scan is scored by models that never saw it or a copy of it
    splits = [(r, tr, te) for r in range(REPEATS)
              for tr, te in StratifiedGroupKFold(FOLDS, shuffle=True, random_state=r).split(x, y, groups)]
    prob = np.zeros((REPEATS, len(y)))
    near = np.zeros((REPEATS, len(y)))
    prob_changed = {k: np.zeros_like(prob) for k in changed}
    near_changed = {k: np.zeros_like(prob) for k in changed}
    for r, train, test in splits:
        model, reference = new_classifier().fit(x[train], y[train]), unit(x[train])
        prob[r, test] = model.predict_proba(x[test])[:, 1]
        near[r, test] = familiarity(reference, x[test])
        for k, v in changed.items():
            prob_changed[k][r, test] = model.predict_proba(v[test])[:, 1]
            near_changed[k][r, test] = familiarity(reference, v[test])
    min_similarity = float(np.percentile(near, 100 - KEEP))

    def found(p, s, pick):
        return [decide(a, b, min_similarity, LOW, HIGH) for a, b in zip(p[:, pick].ravel(), s[:, pick].ravel())]

    rng = np.random.default_rng(0)
    mean_prob, boot = prob.mean(axis=0), []
    members = [np.flatnonzero(groups == g) for g in np.unique(groups)]
    while len(boot) < 2000:
        pick = np.concatenate([members[i] for i in rng.integers(0, len(members), len(members))])
        if 0 < y[pick].sum() < len(pick):
            boot.append(roc_auc_score(y[pick], mean_prob[pick]))

    everything = found(prob, near, np.arange(len(y)))
    answered = np.array([f[0] != "other" for f in everything])
    said_pco = np.array([f[0] == "infected" for f in everything])
    truth = np.tile(y, REPEATS)
    metrics = {
        "dataset": "Borna et al. 2025, github.com/HananSaadat/ovarian_ultrasound_dataset (CC BY 4.0)",
        "method": f"{FOLDS}-fold cross-validation repeated {REPEATS} times, near-identical images kept together",
        "images": {k: int((kinds == k).sum()) for k in ("PCO", "Dominant_Follicle", "Normal")},
        "distinct_images": len(set(groups)),
        "roc_auc": round(float(np.mean([roc_auc_score(y, p) for p in prob])), 3),
        "roc_auc_95_interval": [round(float(v), 3) for v in np.percentile(boot, (2.5, 97.5))],
        "answered": share(answered),
        "sensitivity_when_answered": share(said_pco[answered & (truth == 1)]),
        "specificity_when_answered": share(~said_pco[answered & (truth == 0)]),
        "outcomes": {k: {c: outcome(found(prob, near, np.flatnonzero(kinds == k)), c)
                         for c in ("infected", "uninfected", "other")} for k in ("PCO", "Dominant_Follicle", "Normal")},
        "same_scan_saved_differently": {
            k: {"still_recognised": share(near_changed[k] >= min_similarity),
                "opposite_answer": share([{a[0], b[0]} == {"infected", "uninfected"} for a, b in
                                          zip(everything, found(prob_changed[k], near_changed[k], np.arange(len(y))))])}
            for k in changed},
    }

    final, reference = new_classifier().fit(x, y), unit(x)
    sources = {"colour photos of another machine (this dataset)": photos}
    for folder in args.other:
        paths = images_in(folder)
        keep = rng.permutation(len(paths))[:200]
        sources[os.path.basename(os.path.normpath(folder))] = [load(paths[i])[0] for i in keep]
    metrics["unfamiliar_images_answered_other"] = {
        name: {"images": len(items), "share": share(familiarity(reference, embed_all(backbone, items)) < min_similarity)}
        for name, items in sources.items() if items}

    # Scaler, PCA and logistic regression are all linear, so they reduce to one weight per feature
    scaler, pca, regression = (step for _, step in final.steps)
    weights = (regression.coef_[0] @ pca.components_) / scaler.scale_
    bias = regression.intercept_[0] - regression.coef_[0] @ pca.components_ @ pca.mean_ - weights @ scaler.mean_
    assert np.allclose(1 / (1 + np.exp(-(x @ weights + bias))), final.predict_proba(x)[:, 1], atol=1e-4)

    backbone.save(os.path.join(MODEL_DIR, BACKBONE_FILE))
    np.savez_compressed(os.path.join(MODEL_DIR, HEAD_FILE), weights=weights.astype(np.float32), bias=bias,
                        reference=reference.astype(np.float32), min_similarity=min_similarity, low=LOW, high=HIGH)
    with open(os.path.join(MODEL_DIR, METRICS_FILE), "w") as f:
        json.dump(metrics, f, indent=2)
        f.write("\n")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
