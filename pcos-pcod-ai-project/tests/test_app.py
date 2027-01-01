"""Run from pcos-pcod-ai-project: python -m unittest discover tests"""
import io
import json
import os
import unittest

os.environ.pop("ULTRASOUND_SCORING_ENABLED", None)
os.environ.pop("AI_SERVICE_KEY", None)

from PIL import Image

import app as service

CLINICAL = {"Age (yrs)": 26, "Weight (Kg)": 80, "Height(Cm)": 160, "BMI": 31.25, "Cycle(R/I)": 4}


class UltrasoundScoringDisabledTest(unittest.TestCase):
    def setUp(self):
        self.client = service.app.test_client()

    def assess(self, with_scan):
        data = {"clinical_data": json.dumps(CLINICAL)}
        if with_scan:
            scan = io.BytesIO()
            Image.new("RGB", (200, 200)).save(scan, "PNG")
            scan.seek(0)
            data["file"] = (scan, "scan.png")
        res = self.client.post("/api/predict/combined", data=data, content_type="multipart/form-data")
        self.assertEqual(res.status_code, 200)
        return res.get_json()

    def test_scan_does_not_change_the_score(self):
        without, with_scan = self.assess(False), self.assess(True)
        self.assertEqual(with_scan["risk_score"], without["risk_score"])
        self.assertFalse(with_scan["image_provided"])
        self.assertIsNone(with_scan["image_risk"])
        self.assertIsNone(with_scan["heatmap_image"])
        self.assertIn("not used", with_scan["image_confidence_note"])
        self.assertEqual(without["image_confidence_note"], "")

    def test_image_endpoint_is_unavailable(self):
        self.assertEqual(self.client.post("/api/predict/image").status_code, 503)
        self.assertFalse(self.client.get("/api/health").get_json()["ultrasound_scoring_enabled"])


if __name__ == "__main__":
    unittest.main()
