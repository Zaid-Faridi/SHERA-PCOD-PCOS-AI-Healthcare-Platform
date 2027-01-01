"""Run from pcos-pcod-ai-project: python -m unittest discover tests"""
import io
import json
import os
import unittest
from unittest import mock

os.environ.pop("ULTRASOUND_SCORING_ENABLED", None)
os.environ.pop("AI_SERVICE_KEY", None)

import numpy as np
from PIL import Image

import app as service
from ultrasound import decide, scan_box

CLINICAL = {"Age (yrs)": 26, "Weight (Kg)": 80, "Height(Cm)": 160, "BMI": 31.25, "Cycle(R/I)": 4}


def speckle():
    """A dark, grainy picture that passes the basic checks but is not a real scan."""
    noise = np.random.default_rng(0).integers(0, 160, (300, 300), dtype=np.uint8)
    noise[:, :60] = 0
    return Image.fromarray(noise)


class AssessmentTest(unittest.TestCase):
    def setUp(self):
        self.client = service.app.test_client()

    def assess(self, image=None):
        data = {"clinical_data": json.dumps(CLINICAL)}
        if image:
            scan = io.BytesIO()
            image.save(scan, "PNG")
            scan.seek(0)
            data["file"] = (scan, "scan.png")
        res = self.client.post("/api/predict/combined", data=data, content_type="multipart/form-data")
        self.assertEqual(res.status_code, 200)
        return res.get_json()

    def test_no_scan(self):
        result = self.assess()
        self.assertFalse(result["image_provided"])
        self.assertIsNone(result["image_class"])
        self.assertEqual(result["image_confidence_note"], "")

    def test_colour_photo_is_other_and_does_not_block_the_result(self):
        result = self.assess(Image.new("RGB", (200, 200), (220, 40, 40)))
        self.assertEqual((result["image_class"], result["image_class_reason"]), ("other", "not_ultrasound"))
        self.assertEqual(result["risk_score"], self.assess()["risk_score"])

    def test_unfamiliar_image_is_other_without_a_score(self):
        result = self.assess(speckle())
        self.assertEqual((result["image_class"], result["image_class_reason"]), ("other", "unfamiliar"))
        self.assertIsNone(result["image_risk"])
        self.assertIsNone(result["heatmap_image"])

    def test_reading_is_reported_but_never_changes_the_risk_score(self):
        plain = self.assess()
        for label, probability in (("infected", 0.97), ("uninfected", 0.03)):
            reading = {"class": label, "reason": None, "probability": probability, "heatmap_image": "data:,"}
            with mock.patch.object(service.ultrasound_reader, "read", return_value=reading):
                result = self.assess(speckle())
            self.assertEqual(result["image_class"], label)
            self.assertEqual(result["image_risk"], probability * 100)
            self.assertEqual(result["risk_score"], plain["risk_score"])
            self.assertEqual(result["severity"], plain["severity"])

    def test_turned_off(self):
        with mock.patch.object(service, "ultrasound_reader", None):
            result = self.assess(speckle())
            self.assertFalse(result["image_provided"])
            self.assertIn("not used", result["image_confidence_note"])
            self.assertEqual(self.client.post("/api/predict/image").status_code, 503)


class ReaderTest(unittest.TestCase):
    def test_decide(self):
        limits = {"min_similarity": 0.8, "low": 0.35, "high": 0.65}
        self.assertEqual(decide(0.9, 0.9, **limits), ("infected", None))
        self.assertEqual(decide(0.1, 0.9, **limits), ("uninfected", None))
        self.assertEqual(decide(0.5, 0.9, **limits), ("other", "unclear"))
        self.assertEqual(decide(0.99, 0.5, **limits), ("other", "unfamiliar"))

    def test_heatmap_for_each_answer(self):
        gray = np.asarray(speckle())
        maps = np.random.default_rng(0).random((9, 9, len(service.ultrasound_reader.weights)))
        for label in ("infected", "uninfected"):
            self.assertTrue(service.ultrasound_reader.heatmap(gray, maps, label).startswith("data:image/jpeg;base64,"))

    def test_scan_box_handles_blank_and_tiny_images(self):
        for shape in ((50, 50), (400, 90)):
            x0, y0, x1, y1 = scan_box(np.zeros(shape, np.uint8))
            self.assertTrue(0 <= x0 < x1 <= shape[1] and 0 <= y0 < y1 <= shape[0])


if __name__ == "__main__":
    unittest.main()
