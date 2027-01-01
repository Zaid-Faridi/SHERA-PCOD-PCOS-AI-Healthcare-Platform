from flask import Flask, request, jsonify
from flask_cors import CORS
from werkzeug.exceptions import RequestEntityTooLarge, BadRequest
import os
import json
import numpy as np
import pandas as pd
import joblib
from PIL import Image
from ultrasound import UltrasoundReader

app = Flask(__name__)

# Upload configuration: 10 MB maximum request payload
app.config["MAX_CONTENT_LENGTH"] = 10 * 1024 * 1024

# CORS configuration: configurable via ALLOWED_ORIGINS env var
allowed_origins_raw = os.environ.get("ALLOWED_ORIGINS", "http://localhost:5173,http://localhost:5001")
allowed_origins = [orig.strip() for orig in allowed_origins_raw.split(",") if orig.strip()]
CORS(app, origins=allowed_origins)

# Service authentication middleware
@app.before_request
def authenticate_service_key():
    # Allow CORS preflight requests
    if request.method == "OPTIONS":
        return None

    ai_service_key = os.environ.get("AI_SERVICE_KEY")
    # Only enforce if AI_SERVICE_KEY is configured in the environment
    if ai_service_key and request.path.startswith("/api/predict/"):
        client_key = request.headers.get("X-Service-Key")
        if not client_key or client_key != ai_service_key:
            return jsonify({"error": "Unauthorized: invalid or missing service key."}), 401

# Global Error Handlers
@app.errorhandler(413)
@app.errorhandler(RequestEntityTooLarge)
def handle_payload_too_large(e):
    return jsonify({"error": "File size exceeds the 10MB limit."}), 413

@app.errorhandler(400)
@app.errorhandler(BadRequest)
def handle_bad_request(e):
    return jsonify({"error": "Bad request. Please verify your input parameters and format."}), 400

@app.errorhandler(500)
def handle_internal_server_error(e):
    app.logger.exception("Internal server error")
    return jsonify({"error": "An internal server error occurred."}), 500

@app.route('/', methods=['GET'])
def index():
    return jsonify({"status": "running", "service": "PCOS AI Inference Engine"})

@app.route('/api/health', methods=['GET'])
def health():
    tabular_loaded = bool(clinical_models)
    image_loaded = ultrasound_reader is not None
    return jsonify({
        "status": "healthy",
        "service": "PCOS AI Inference Engine",
        "tabular_model_loaded": tabular_loaded,
        "image_model_loaded": image_loaded,
        "ultrasound_scoring_enabled": ULTRASOUND_SCORING_ENABLED,
        "models": {
            "tabular_loaded": tabular_loaded,
            "image_loaded": image_loaded
        }
    })

# Load the models
model_dir = "models"

# "profile" needs only the answers every user gives. "full" also uses follicle counts and
# lab values. See train_tabular.py for why there are two.
clinical_models = {}
clinical_tests = {}
ultrasound_reader = None

try:
    with open(os.path.join(model_dir, "tabular_metrics.json")) as f:
        clinical_tests = json.load(f)["tests"]
    clinical_models = {name: joblib.load(os.path.join(model_dir, f"clinical_{name}.pkl")) for name in ("profile", "full")}
    app.logger.info("Clinical models loaded successfully.")
except Exception as e:
    app.logger.exception(f"Failed to load clinical models: {e}")

# The scan reading is shown next to the risk score and never changes it. The reader was
# tested on one ultrasound machine with only 10 plain normal scans, and the clinical and
# scan data come from different people, so there is no evidence for how to combine them.
ULTRASOUND_SCORING_ENABLED = os.environ.get("ULTRASOUND_SCORING_ENABLED", "true").strip().lower() == "true"

if ULTRASOUND_SCORING_ENABLED:
    try:
        ultrasound_reader = UltrasoundReader(model_dir)
        app.logger.info("Ultrasound reader loaded successfully.")
    except Exception as e:
        app.logger.exception(f"Failed to load ultrasound reader: {e}")

ULTRASOUND_NOTES = {
    "infected": "The scan looks similar to scans labelled polycystic. This is not a diagnosis, and it did not change your risk score. Ask a doctor to review the scan.",
    "uninfected": "The polycystic pattern was not found in this scan. This does not rule out PCOS, and it did not change your risk score.",
    "unfamiliar": "This scan could not be read. It looks different from the scans the model learned from, which came from one ultrasound machine. Your result is based on clinical data only.",
    "unclear": "The scan result was too close to call, so no answer is given. Your result is based on clinical data only.",
}

def read_ultrasound(img):
    """
    Returns the scan reading: class "infected", "uninfected" or "other", with a note
    for the user. Images that are not scans are "other" too, so a wrong upload never
    blocks the clinical result.
    """
    is_valid, validation_msg = validate_ultrasound_image(img)
    if not is_valid:
        return {"class": "other", "reason": "not_ultrasound", "probability": None, "heatmap_image": None,
                "note": validation_msg + " Your result is based on clinical data only."}
    reading = ultrasound_reader.read(img)
    reading["note"] = ULTRASOUND_NOTES[reading["reason"] or reading["class"]]
    return reading

def validate_ultrasound_image(img_input):
    """
    Validates whether the uploaded image is likely an ultrasound scan.
    Accepts a PIL Image, numpy array, or image file path.
    Checks: grayscale dominance, dark background, intensity distribution.
    Returns (is_valid, reason) tuple.
    """
    try:
        if isinstance(img_input, np.ndarray):
            img_array = img_input
            height, width = img_array.shape[:2]
        elif isinstance(img_input, Image.Image):
            width, height = img_input.size
            img_rgb = img_input.convert("RGB")
            img_array = np.array(img_rgb)
        elif isinstance(img_input, (str, os.PathLike)):
            with Image.open(img_input) as img:
                width, height = img.size
                img_rgb = img.convert("RGB")
                img_array = np.array(img_rgb)
        else:
            return False, "Unsupported image data format."

        # Check 1: Image must be loadable and reasonable size
        if width < 50 or height < 50:
            return False, "Image is too small. Please upload a clear ultrasound image."

        # Check 2: Grayscale dominance — ultrasound images are near-monochrome
        # Calculate color saturation: difference between max and min channel per pixel
        r = img_array[:, :, 0].astype(float)
        g = img_array[:, :, 1].astype(float)
        b = img_array[:, :, 2].astype(float)
        max_channel = np.maximum(np.maximum(r, g), b)
        min_channel = np.minimum(np.minimum(r, g), b)

        # Saturation = (max - min) / (max + 1) to avoid division by zero
        saturation = (max_channel - min_channel) / (max_channel + 1)
        avg_saturation = float(np.mean(saturation))

        # Ultrasounds are grayscale: avg saturation should be low (threshold: 0.18)
        # Colorful photos like selfies and landscapes typically have saturation > 0.18
        if avg_saturation > 0.18:
            return False, "This does not appear to be an ultrasound image. The image contains too much color. Ultrasound scans are typically grayscale. Please upload an ovarian ultrasound scan image."

        # Check 3: Dark background ratio — ultrasound images have significant dark areas
        gray = np.mean(img_array, axis=2)
        dark_pixel_ratio = float(np.mean(gray < 40))  # pixels with intensity < 40

        # Ultrasounds typically have a dark background (threshold: 0.10)
        if dark_pixel_ratio < 0.10:
            return False, "This does not appear to be an ultrasound image. Ultrasound scans typically have a dark background. Please upload an ovarian ultrasound scan image."

        # Check 4: Intensity distribution — ultrasound images have a specific histogram
        # They tend to be dark-heavy with some bright tissue echo spots
        bright_pixel_ratio = float(np.mean(gray > 220))  # very bright pixels

        # If the image is mostly bright with very little dark background, it's likely not an ultrasound
        if bright_pixel_ratio > 0.5 and dark_pixel_ratio < 0.15:
            return False, "This does not appear to be an ultrasound image. The image is too bright to be a medical scan. Please upload an ovarian ultrasound scan image."

        return True, "Valid ultrasound image"

    except Exception as e:
        app.logger.exception("Image validation failed with exception")
        return False, "Could not process the image. Please upload a valid image file (JPG, PNG)."

def build_row(data_dict, features):
    """
    Builds a single-row DataFrame with the given features, in order.
    Missing, empty (""), None, or non-numeric values are filled with np.nan.
    Attempts lookup using both raw feature name and stripped feature name.
    """
    if not data_dict or not isinstance(data_dict, dict):
        data_dict = {}

    row_data = {}
    for feature in features:
        val = data_dict.get(feature)
        if val is None:
            val = data_dict.get(feature.strip())

        if val is None or val == "":
            row_data[feature] = [np.nan]
        else:
            try:
                row_data[feature] = [float(val)]
            except (ValueError, TypeError):
                row_data[feature] = [np.nan]

    return pd.DataFrame(row_data)

FOLLICLE_COUNTS = ["Follicle No. (L)", "Follicle No. (R)"]

def predict_clinical(data):
    """
    Picks the model that fits what was entered and returns its risk (0-100), its name,
    a note on how well it did in tests, and how many of its inputs were given.
    """
    both_counts = bool(build_row(data, FOLLICLE_COUNTS).notna().all(axis=None))
    name = "full" if both_counts else "profile"
    model = clinical_models[name]
    row = build_row(data, list(model.feature_names_in_))
    risk = float(model.predict_proba(row)[0][1] * 100)

    tests = clinical_tests[name]
    note = (f"In tests on past patients, this type of estimate found {tests['pcos_found']:.0%} of people with PCOS "
            f"and wrongly flagged {tests['wrongly_flagged']:.0%} of people without it.")
    if name == "profile":
        extra = [f for f in clinical_models["full"].feature_names_in_ if f not in row.columns]
        if build_row(data, extra).notna().any(axis=None):
            note += " The lab values you entered were not used, because they only help together with follicle counts from both ovaries."
        else:
            note += f" With follicle counts from both ovaries it finds {clinical_tests['full']['pcos_found']:.0%}."
    return risk, name, note, int(row.notna().sum(axis=1).iloc[0])

@app.route('/api/predict/tabular', methods=['POST'])
def predict_tabular():
    if not clinical_models:
        return jsonify({"error": "Clinical models are unavailable. Run train_tabular.py to create them."}), 503

    if not request.is_json:
        return jsonify({"error": "Invalid request: Content-Type must be application/json."}), 400

    data = request.get_json(silent=True)
    if data is None or not isinstance(data, dict):
        return jsonify({"error": "Invalid request: JSON object expected."}), 400

    if not data:
        return jsonify({"error": "No clinical data provided."}), 400

    invalid_fields = []
    for k, v in data.items():
        if v is not None and v != "":
            try:
                float(v)
            except (ValueError, TypeError):
                invalid_fields.append(k)

    if invalid_fields:
        return jsonify({"error": f"Invalid non-numeric value for field(s): {', '.join(invalid_fields)}"}), 400

    try:
        risk, model_name, note, _ = predict_clinical(data)
        prediction = int(risk > 50)

        result = {
            "prediction": prediction,  # 0 or 1
            "risk_score": risk,
            "clinical_model": model_name,
            "clinical_note": note,
            "message": "High Risk of PCOS/PCOD" if prediction == 1 else "Low Risk of PCOS/PCOD"
        }
        return jsonify(result)
    except Exception:
        app.logger.exception("Error in tabular prediction")
        return jsonify({"error": "An internal error occurred during tabular prediction."}), 500

@app.route('/api/predict/image', methods=['POST'])
def predict_image():
    if not ultrasound_reader:
        return jsonify({"error": "Ultrasound reader unavailable."}), 503

    if 'file' not in request.files:
        return jsonify({"error": "No file uploaded. Please upload an image file."}), 400
    file = request.files['file']
    if not file or file.filename == '':
        return jsonify({"error": "No selected file."}), 400

    try:
        try:
            img = Image.open(file.stream)
            img.load()
        except Exception:
            return jsonify({"error": "Could not decode image. Please upload a valid image file."}), 400

        if img.format not in ("JPEG", "PNG"):
            return jsonify({"error": f"Unsupported image format: {img.format}. Please upload a JPEG or PNG image."}), 400

        reading = read_ultrasound(img)
        probability = reading["probability"]
        result = {
            "image_class": reading["class"],
            "image_class_reason": reading["reason"],
            "image_risk": None if probability is None else round(probability * 100, 2),
            "message": reading["note"],
            "heatmap_image": reading["heatmap_image"]
        }
        return jsonify(result)

    except Exception:
        app.logger.exception("Error during image prediction")
        return jsonify({"error": "An internal error occurred during image prediction."}), 500

@app.route('/api/predict/combined', methods=['POST'])
def predict_combined():
    try:
        if not clinical_models:
            return jsonify({
                "error": "Clinical models are unavailable. Run train_tabular.py to create them."
            }), 503

        clinical_data = {}
        image_ignored = False
        image_result = None

        # 1. Extract data based on Content-Type
        if request.is_json:
            data = request.get_json(silent=True)
            if data is None or not isinstance(data, dict):
                return jsonify({"error": "Invalid request: JSON object expected."}), 400

            # Validate numeric values
            invalid_fields = []
            for k, v in data.items():
                if v is not None and v != "":
                    try:
                        float(v)
                    except (ValueError, TypeError):
                        invalid_fields.append(k)
            if invalid_fields:
                return jsonify({"error": f"Invalid non-numeric value for field(s): {', '.join(invalid_fields)}"}), 400

            def parse_numeric(v):
                if v is None or v == "":
                    return None
                try:
                    return float(v)
                except (ValueError, TypeError):
                    return None

            # Handle age
            age_raw = data.get("age") if data.get("age") is not None else data.get("Age (yrs)")
            age_val = parse_numeric(age_raw)
            if age_val is not None:
                clinical_data["Age (yrs)"] = age_val

            # Handle bmi
            bmi_raw = data.get("bmi") if data.get("bmi") is not None else data.get("BMI")
            bmi_val = parse_numeric(bmi_raw)
            if bmi_val is not None:
                clinical_data["BMI"] = bmi_val

            # Handle cycle -> Cycle(R/I): 2 if regular (<= 35 days), 4 if irregular (> 35 days)
            cycle_raw = data.get("cycle") if data.get("cycle") is not None else data.get("Cycle length(days)")
            cycle_val = parse_numeric(cycle_raw)
            if cycle_val is not None:
                clinical_data["Cycle(R/I)"] = 2 if cycle_val <= 35 else 4
                clinical_data["Cycle length(days)"] = cycle_val
            elif "Cycle(R/I)" in data:
                c_ri = parse_numeric(data.get("Cycle(R/I)"))
                if c_ri is not None:
                    clinical_data["Cycle(R/I)"] = c_ri

            # Handle ratio
            ratio_raw = data.get("ratio") if data.get("ratio") is not None else data.get("Waist:Hip Ratio")
            ratio_val = parse_numeric(ratio_raw)
            if ratio_val is not None:
                clinical_data["Waist:Hip Ratio"] = ratio_val

            # Allow any other tabular features provided directly in JSON
            for k, v in data.items():
                if k not in ["age", "bmi", "cycle", "ratio"] and v is not None and v != "":
                    clinical_data[k] = v

        elif request.form or 'clinical_data' in request.form or 'file' in request.files:
            raw_clinical = request.form.get('clinical_data')
            if raw_clinical:
                try:
                    clinical_data = json.loads(raw_clinical)
                except Exception:
                    return jsonify({"error": "Invalid JSON in clinical_data form field."}), 400
                if not isinstance(clinical_data, dict):
                    return jsonify({"error": "clinical_data must be a JSON object."}), 400

                invalid_fields = []
                for k, v in clinical_data.items():
                    if v is not None and v != "":
                        try:
                            float(v)
                        except (ValueError, TypeError):
                            invalid_fields.append(k)
                if invalid_fields:
                    return jsonify({"error": f"Invalid non-numeric value in clinical_data: {', '.join(invalid_fields)}"}), 400
            else:
                clinical_data = {}

            # Handle image if present
            if 'file' in request.files:
                file = request.files['file']
                if file and file.filename != '' and not ultrasound_reader:
                    image_ignored = True
                elif file and file.filename != '':
                    try:
                        img = Image.open(file.stream)
                        img.load()
                    except Exception:
                        return jsonify({"error": "Could not decode uploaded image."}), 400

                    if img.format not in ("JPEG", "PNG"):
                        return jsonify({"error": f"Unsupported image format: {img.format}. Please upload a JPEG or PNG image."}), 400

                    image_result = read_ultrasound(img)
        else:
            return jsonify({"error": "Invalid request: expected JSON body or multipart form data."}), 400

        # 2. Get Tabular Prediction
        tabular_risk, model_name, clinical_note, provided_inputs_count = predict_clinical(clinical_data)

        clamped_tabular_risk = max(2.0, min(98.0, float(tabular_risk)))

        # 3. The risk score uses clinical data only. The scan reading is reported beside it.
        final_score = clamped_tabular_risk
        image_read = image_result is not None and image_result["class"] != "other"
        reported_image_risk = round(image_result["probability"] * 100, 2) if image_read else None
        image_confidence_note = image_result["note"] if image_result else ""
        if image_ignored:
            image_confidence_note = "Ultrasound reading is currently turned off. Your scan was not used, and this result is based on clinical data only."

        # 4. Risk-level based diagnosis with severity
        if final_score > 70:
            diagnosis = "Higher risk - consult a doctor"
            severity = "High"
        elif final_score > 50:
            diagnosis = "Moderate risk"
            severity = "Moderate"
        elif final_score > 30:
            diagnosis = "Low risk - monitor"
            severity = "Low"
        else:
            diagnosis = "Minimal risk"
            severity = "Minimal"

        # Check for sparse/limited clinical inputs
        limited_input = bool(provided_inputs_count < 4)

        return jsonify({
            "diagnosis": diagnosis,
            "severity": severity,
            "confidence": round(final_score, 2),
            "risk_score": round(final_score, 2),
            "tabular_risk": round(tabular_risk, 2),
            "image_risk": reported_image_risk,
            "image_provided": image_result is not None,
            "image_class": image_result["class"] if image_result else None,
            "image_class_reason": image_result["reason"] if image_result else None,
            "limited_input": limited_input,
            "clinical_model": model_name,
            "clinical_note": clinical_note,
            "image_confidence_note": image_confidence_note,
            "heatmap_image": image_result["heatmap_image"] if image_result else None,
            "message": f"Analysis complete. Risk Level: {severity}. {diagnosis}.",
            "details": {
                "clinical_model_weight": "100%",
                "imaging_model_weight": "0%",
                "raw_tabular_risk": round(tabular_risk, 2),
                "raw_image_risk": reported_image_risk,
                "clamped_tabular_risk": round(clamped_tabular_risk, 2),
                "tabular_features_provided": provided_inputs_count,
            }
        })

    except Exception:
        app.logger.exception("Error in predict_combined")
        return jsonify({"error": "An internal error occurred during combined prediction."}), 500

if __name__ == '__main__':
    app.run(port=5000, debug=False, use_reloader=False)
