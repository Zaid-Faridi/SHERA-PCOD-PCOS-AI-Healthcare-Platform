"""Reads one ovarian ultrasound image as infected, uninfected or other.

"infected" means a polycystic-looking ovary and "uninfected" means that pattern
was not seen. "other" means the image cannot be judged: it is not a scan, it does
not look like the scans the model learned from, or the result is too close to call.

Training (train_ultrasound.py) and the API both use this file, so an image is
always prepared in the same way.
"""
import base64
import json
import os

import cv2
import numpy as np

SIZE = 288
NEIGHBOURS = 5
CLASSES = ("infected", "uninfected", "other")
BACKBONE_FILE = "ultrasound_backbone.keras"
HEAD_FILE = "ultrasound_head.npz"
METRICS_FILE = "ultrasound_metrics.json"


def scan_box(gray):
    """Returns (x0, y0, x1, y1) of the scan area, leaving out black borders and side text."""
    h, w = gray.shape
    x, y, bw, bh = 0, 0, w, h
    mask = (cv2.GaussianBlur(gray, (0, 0), max(h, w) / 90) > 14).astype(np.uint8)
    count, _, stats, _ = cv2.connectedComponentsWithStats(mask)
    if count > 1:
        bx, by, cw, ch = stats[1 + stats[1:, cv2.CC_STAT_AREA].argmax()][:4]
        if cw > 0.2 * w and ch > 0.2 * h:
            x, y, bw, bh = int(bx), int(by), int(cw), int(ch)
    x0, x1 = x + int(0.04 * bw), x + int(0.96 * bw)
    y0, y1 = y + int(0.06 * bh), y + int(0.97 * bh)
    return x0, y0, max(x1, x0 + 1), max(y1, y0 + 1)


def prepare(gray):
    """Turns a 2D uint8 image into the (SIZE, SIZE, 3) input of the network."""
    x0, y0, x1, y1 = scan_box(gray)
    area = cv2.resize(gray[y0:y1, x0:x1], (SIZE * 2, SIZE * 2), interpolation=cv2.INTER_AREA)
    # Blur away the small measuring crosses an operator may have placed on the scan
    area = cv2.medianBlur(area, 7).astype(np.float32)
    low, high = np.percentile(area, (1, 99.5))
    area = np.clip((area - low) / (high - low + 1e-6), 0, 1) * 255
    area = cv2.resize(area, (SIZE, SIZE), interpolation=cv2.INTER_AREA)
    return np.repeat(area[..., None], 3, axis=2)


def feature_maps(backbone, batch):
    """Feature maps for each image and for its mirror image."""
    batch = np.asarray(batch, np.float32) / 127.5 - 1.0
    return (np.asarray(backbone(batch, training=False)),
            np.asarray(backbone(batch[:, :, ::-1], training=False)))


def embed(backbone, batch):
    maps, mirrored = feature_maps(backbone, batch)
    return (maps.mean(axis=(1, 2)) + mirrored.mean(axis=(1, 2))) / 2


def unit(vectors):
    return vectors / (np.linalg.norm(vectors, axis=1, keepdims=True) + 1e-9)


def familiarity(reference, vectors):
    """Average cosine similarity to the closest training scans."""
    similarity = unit(vectors) @ reference.T
    return np.sort(similarity, axis=1)[:, -NEIGHBOURS:].mean(axis=1)


def decide(probability, similarity, min_similarity, low, high):
    """Returns (class, reason). The reason is only set for "other"."""
    if similarity < min_similarity:
        return "other", "unfamiliar"
    if probability >= high:
        return "infected", None
    if probability <= low:
        return "uninfected", None
    return "other", "unclear"


class UltrasoundReader:
    def __init__(self, model_dir):
        import tensorflow as tf
        self.backbone = tf.keras.models.load_model(os.path.join(model_dir, BACKBONE_FILE), compile=False)
        with np.load(os.path.join(model_dir, HEAD_FILE), allow_pickle=False) as head:
            self.weights, self.bias = head["weights"], float(head["bias"])
            self.reference = head["reference"]
            self.min_similarity = float(head["min_similarity"])
            self.low, self.high = float(head["low"]), float(head["high"])
        with open(os.path.join(model_dir, METRICS_FILE)) as f:
            self.metrics = json.load(f)

    def read(self, image):
        """Reads a PIL image."""
        gray = np.asarray(image.convert("L"))
        maps, mirrored = feature_maps(self.backbone, prepare(gray)[None])
        vector = (maps.mean(axis=(1, 2)) + mirrored.mean(axis=(1, 2))) / 2
        probability = float(1 / (1 + np.exp(-(vector[0] @ self.weights + self.bias))))
        similarity = float(familiarity(self.reference, vector)[0])
        label, reason = decide(probability, similarity, self.min_similarity, self.low, self.high)
        return {
            "class": label,
            "reason": reason,
            # An unfamiliar or unclear scan has no score to report
            "probability": None if label == "other" else probability,
            "similarity": similarity,
            "heatmap_image": None if label == "other" else self.heatmap(gray, maps[0], label),
        }

    def heatmap(self, gray, maps, label):
        """Marks the areas that pushed the score towards the reported class."""
        direction = self.weights if label == "infected" else -self.weights
        heat = np.maximum(maps @ direction, 0)
        heat = heat / heat.max() if heat.max() > 0 else heat
        x0, y0, x1, y1 = scan_box(gray)
        full = np.zeros(gray.shape, np.float32)
        full[y0:y1, x0:x1] = np.clip(cv2.resize(heat.astype(np.float32), (x1 - x0, y1 - y0), interpolation=cv2.INTER_CUBIC), 0, 1)
        scan = cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR).astype(np.float32)
        colour = cv2.applyColorMap(np.uint8(255 * full), cv2.COLORMAP_JET).astype(np.float32)
        strength = 0.5 * full[..., None]
        blended = np.uint8(np.clip(scan * (1 - strength) + colour * strength, 0, 255))
        longest = max(blended.shape[:2])
        if longest > 900:
            blended = cv2.resize(blended, None, fx=900 / longest, fy=900 / longest, interpolation=cv2.INTER_AREA)
        ok, buffer = cv2.imencode(".jpg", blended)
        return "data:image/jpeg;base64," + base64.b64encode(buffer).decode() if ok else None
