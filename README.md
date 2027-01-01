# SHEra: AI-Powered PCOS/PCOD Healthcare Platform 🌸

<div align="center">
  <p><strong>Early Detection • Ultrasound Scan Reading • Smart Tracking • Supportive Community • Medical Guidance</strong></p>
</div>

SHEra is a comprehensive, next-generation healthcare platform designed to assist women in the early detection, tracking, and ongoing management of **Polycystic Ovary Syndrome (PCOS)** and **Polycystic Ovarian Disease (PCOD)**.

Built with a premium, modern, and calming UI, SHEra combines daily health tracking with AI risk screening that users can discuss with their doctor.

---

## 🌟 The Problem & The Solution

**The Problem:** PCOS affects up to 10-15% of women worldwide, yet it remains significantly underdiagnosed. Many women struggle with fragmented health tracking apps, delayed diagnoses, and lack of access to specialized medical advice. 

**The Solution:** SHEra consolidates the entire ecosystem of women's reproductive health into a single platform. It uses a clinical AI model to provide a preliminary risk assessment, while offering daily tracking and community support to help manage the condition long-term.

---

## 💻 Tech Stack

**Frontend:**  
![React](https://img.shields.io/badge/react-%2320232a.svg?style=for-the-badge&logo=react&logoColor=%2361DAFB)
![Vite](https://img.shields.io/badge/vite-%23646CFF.svg?style=for-the-badge&logo=vite&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/tailwindcss-%2338B2AC.svg?style=for-the-badge&logo=tailwind-css&logoColor=white)

**Backend:**  
![NodeJS](https://img.shields.io/badge/node.js-6DA55F?style=for-the-badge&logo=node.js&logoColor=white)
![Express.js](https://img.shields.io/badge/express.js-%23404d59.svg?style=for-the-badge&logo=express&logoColor=%2361DAFB)
![MongoDB](https://img.shields.io/badge/MongoDB-%234ea94b.svg?style=for-the-badge&logo=mongodb&logoColor=white)

**AI & Machine Learning:**  
![Python](https://img.shields.io/badge/python-3670A0?style=for-the-badge&logo=python&logoColor=ffdd54)
![TensorFlow](https://img.shields.io/badge/TensorFlow-%23FF6F00.svg?style=for-the-badge&logo=TensorFlow&logoColor=white)
![scikit-learn](https://img.shields.io/badge/scikit--learn-%23F7931E.svg?style=for-the-badge&logo=scikit-learn&logoColor=white)
![Flask](https://img.shields.io/badge/flask-%23000.svg?style=for-the-badge&logo=flask&logoColor=white)

---

## ✨ Core Features & Modules

### 1. 🤖 AI Diagnostic Hub
SHEra estimates PCOS risk from clinical history and optional lab values. An ultrasound scan can be added and is read separately.

*   **Clinical Analysis (Tabular Random Forest):** Evaluates a 41-feature clinical matrix.
*   **Symptom Mapping:** Tracks physical symptoms (acne, hair loss, hirsutism, weight gain) and cycle regularity.
*   **Hormonal Metrics:** Evaluates hormonal balances (FSH, LH, AMH).
*   **Vitals:** Incorporates blood pressure, glucose, and body metrics (BMI, Waist:Hip Ratio).
*   **Lab Report Integration:** Users can optionally input exact clinical lab metrics. Unprovided or missing features are passed as `NaN` and dynamically imputed at inference time using the scikit-learn `Pipeline` and `SimpleImputer(strategy='median')` learned strictly from the training distribution, preventing data leakage and handling sparse inputs.
*   **Ultrasound Reading:** Sorts a scan into one of three answers: `infected` (shown as "Polycystic pattern seen"), `uninfected` ("Polycystic pattern not seen") or `other` ("Scan could not be read").
*   **Separate Results:** The scan reading never changes the risk score. The clinical records and the scans come from different people, so there is no evidence for how to combine them.
*   **Severity-Tiered Risk Levels:** Classifies screening outputs into non-diagnostic risk categories (`Higher risk - consult a doctor`, `Moderate risk`, `Low risk - monitor`, `Minimal risk`).

### 2. 🔍 Explainable AI & Trust
We believe AI in healthcare must be transparent.
*   **Scan Heatmaps:** Marks the areas of a scan that pushed the reading towards its answer. This is not a clinical finding.
*   **Confidence Scoring:** Provides an exact confidence percentage and clinical severity level.

### 3. 🛡️ Ultrasound Image Checks
A scan is answered with `other` instead of a guess when:
*   **It is not a scan:** the picture is too colourful, too bright or too small.
*   **It is unfamiliar:** it does not look like the scans the model learned from, such as scans from a different machine.
*   **It is too close to call:** the model's probability is between 35% and 65%.

The clinical result is still shown in every case.

### 4. 📝 Premium Clinical Onboarding
A beautiful, interactive profile builder that creates a complete health baseline.
*   **Demographics:** Age, height, weight (with automated BMI calculation).
*   **Medical History:** Past conditions, pregnancy history.
*   **Lifestyle Assessment:** Diet, exercise, and stress levels.
*   **Symptom Check:** Detailed toggles for irregular cycles, hair loss, skin darkening, etc.

### 5. 📄 Exportable Clinical PDF Reports
Take your data to your doctor.
*   **Instant PDF Generation:** Converts the AI risk assessment into a branded, print-ready document.
*   **Comprehensive Summary:** Includes the risk score, patient demographics, and actionable next steps.
*   **Dynamic Binding:** Automatically fetches the user's name, age, and test timestamp.

### 6. 📊 Interactive Health Tracker
A daily digital diary tailored for reproductive health.
*   **Cycle Tracking:** Log menstrual cycle dates and see estimated dates based on your average cycle length.
*   **Mood Logging:** Tag daily moods using a responsive emoji selector.
*   **Symptom Flare-ups:** Record daily symptoms to track patterns over time.
*   **Diagnostic History:** Securely saves all past AI evaluations to track your risk trajectory.

### 7. 💬 Anonymous Social Community
A built-in supportive forum.
*   **Share & Connect:** Share personal experiences, ask questions, and offer advice.
*   **Categories & Search:** Filter by General, Questions, Success Stories, Support, Lifestyle or Treatment.
*   **Anonymous by Choice:** Posts and comments can hide the author's name.
*   **Reporting:** Members can report posts and comments. Users with `role: "admin"` see a review list on the Community page and can delete content or dismiss reports.
*   **Upvotes & Comments:** Foster an encouraging digital environment.

### 8. 🩺 Finding a Doctor
*   **Visit Guide:** Explains which specialist to see, what to bring and what to ask, with Google Maps search links.
*   **No Listings Yet:** The `/api/doctors` endpoints support a directory with distance search, but the app does not use them because there are no real doctors to list.

---

## 🗺️ Application Wireframe & User Flow

```mermaid
graph TD
    A[Welcome / Landing] -->|Register/Login| B(Premium Onboarding)
    B -->|Collect Vitals & Symptoms| C{Main Dashboard}
    
    C -->|Run Analysis| D[AI Analysis]
    D -->|Upload Scan & Lab Data| E(AI Inference Engine)
    E -->|Risk Score & Scan Reading| F[Interactive Results Page]
    F -->|Export Report| G((Clinical PDF Report))
    
    C -->|Daily Tracking| H[Health Tracker]
    H -->|Log Mood & Cycle| I(Diagnostic History)
    
    C -->|Connect| J[Social Community]
    J -->|Post & Upvote| K(Anonymous Forums)
    
    C -->|Get Help| L[Finding a Doctor]
    L -->|Prepare| M(Visit Checklist & Map Search)
```

---

## 🏗️ Technical Architecture & Stack

SHEra utilizes a **Microservices-inspired Dual-Backend Architecture** to ensure high performance and strict isolation between heavy machine learning inference and core application business logic.

### 🎨 Frontend (Client)
*   **Framework:** React 19 & Vite
*   **Styling:** Tailwind CSS & Custom Glassmorphism UI
*   **PDF Generation:** `@react-pdf/renderer`
*   **Charts:** Chart.js

### 💾 Application Server (Node.js)
*   **Runtime:** Node.js v20.19+
*   **Framework:** Express.js
*   **Database:** MongoDB & Mongoose ORM
*   **Authentication:** JWT (JSON Web Tokens) & Bcrypt password hashing
*   **Data Models:** `User`, `HealthData`, `Community`, `ContactMessage`, `Doctor`

### 🧠 AI Inference Engine (Python)
*   **Runtime:** Python 3.11+
*   **Framework:** Flask & Flask-CORS
*   **Machine Learning:** TensorFlow/Keras, Scikit-Learn
*   **Data Processing:** Pandas, NumPy, OpenCV (cv2)
*   **Models & Artifacts:**
    *   **Tabular Pipeline:** `models/tabular_model.pkl` (`SimpleImputer` + balanced `RandomForestClassifier`), `models/tabular_features.pkl`, `models/tabular_metrics.json`
    *   **Ultrasound Reader:** `ultrasound.py`, `models/ultrasound_backbone.keras` (MobileNetV2), `models/ultrasound_head.npz`, `models/ultrasound_metrics.json`
    *   **Not used by the app:** `models/image_model.*`, `models/class_names.json`, `models/image_metrics.json`, `train_custom_cnn.py`, `train_image.py` and `train_transfer_learning.py` belong to the earlier model, which was trained on unsuitable images (see limitation 2)

---

## 📈 Model Performance & Metrics

Model metrics are exported automatically during training to `models/tabular_metrics.json` and `models/image_metrics.json`.

### 1. Clinical Tabular Model (Random Forest Pipeline)
- **Architecture:** scikit-learn `Pipeline` composed of `SimpleImputer(strategy='median')` followed by `RandomForestClassifier(n_estimators=100, class_weight='balanced', random_state=42)`.
- **Holdout Test Set Performance (20% Stratified Split):**
  - **Accuracy:** `90.83%` (99/109 correct)
  - **ROC-AUC Score:** `0.9414`
  - **PCOS Positive Class (1):** Precision: `0.8824`, Recall: `0.8333`, F1-Score: `0.8571` (Support: 36)
  - **Normal Class (0):** Precision: `0.9200`, Recall: `0.9452`, F1-Score: `0.9324` (Support: 73)
  - **Confusion Matrix:** 69 True Negatives, 4 False Positives, 6 False Negatives, 30 True Positives.
- **5-Fold Stratified Cross-Validation:**
  - **Mean ROC-AUC:** `0.9607 ± 0.0121`
  - **Mean Recall:** `0.8475 ± 0.0797`
- **Top Predictive Features (Gini Importance):**
  1. `Follicle No. (R)`: `17.17%`
  2. `Follicle No. (L)`: `13.44%`
  3. `hair growth(Y/N)`: `5.52%`
  4. `Cycle(R/I)`: `4.74%`
  5. `weight gain(Y/N)`: `4.62%`
  6. `Fast food (Y/N)`: `3.81%`
  7. `Skin darkening (Y/N)`: `3.48%`

### 2. Ultrasound Reader
- **Data:** 270 grayscale scans from one machine (116 polycystic, 144 dominant follicle, 10 plain normal) from [Borna et al. 2025](https://github.com/HananSaadat/ovarian_ultrasound_dataset), CC BY 4.0 ([paper](https://doi.org/10.3389/fphys.2025.1520898)). Dominant follicle and plain normal scans together form `uninfected`.
- **Left out of training:** 31 normal images that are colour photos of another machine's screen. A model could recognise those by their format instead of the ovary.
- **Method:** ImageNet-trained MobileNetV2 features with logistic regression. Tested with 5-fold cross-validation repeated 5 times, keeping near-identical images together.

| Measure (scans the model had not seen) | Result |
| :--- | :--- |
| ROC-AUC | `0.936` (95% interval `0.908` to `0.969`) |
| Scans that got an answer | `81%` |
| Polycystic scans read correctly, when answered | `92%` |
| Other scans read correctly, when answered | `91%` |
| The 10 plain normal scans | `44%` correct, `46%` `other`, `10%` wrongly called polycystic |
| Images from other sources answered `other` | 634 of 635 |

These figures are slightly optimistic because the image preparation and network were chosen using the same scans.

---

## ⚠️ Known Limitations & Medical Disclaimer

> [!IMPORTANT]
> **Medical Disclaimer:** SHEra is an assistive AI screening and educational tool. It is **not clinically validated, FDA-cleared, or a certified medical device**. All outputs are preliminary **risk screening levels**, not medical diagnoses. Users should always consult a licensed healthcare professional or gynecologist for diagnostic evaluation and clinical decisions.

1. **One Ultrasound Machine:** The reader was trained and tested on scans from one machine at one source. Scans from other machines are usually answered with `other`. It has not been tested on new patients from another hospital.
2. **Unsuitable Local Images:** `Dataset/` and `test-data/` are not used. Of 11,784 images, 3,996 are unique, and the 5,000 "noninfected" files are altered copies of about four scans, some of which also appear as "infected".
3. **Few Plain Normal Scans:** Only 10 were usable, so "pattern not seen" is the weaker answer and does not rule out PCOS.
4. **Sparse / Missing Clinical Inputs:** When fewer than 4 clinical inputs are provided, the tabular model defaults to median-imputed values from the training cohort. While safe and non-crashing, the platform flags these results with a "limited input, low reliability" notice.

---

## 📡 Core API Endpoints

### Application API (`localhost:5001`)
*   **Auth:** `POST /api/users/register`, `POST /api/users/login`, `PUT /api/users/profile`, `DELETE /api/users/me`, `GET /api/users/count`
*   **Health data:** `GET /api/health/data` (profile, tracking and assessment history), `PUT /api/health/profile`, `POST /api/health/cycle`, `DELETE /api/health/cycle/:id`, `POST /api/health/symptoms`
*   **Diagnostics:** `POST /api/health/save-diagnostic`
*   **Community:** `GET|POST /api/community/posts`, `DELETE /api/community/posts/:id`, `PUT .../:id/like`, `POST .../:id/comments`, `DELETE .../:id/comments/:commentId`, `POST .../:id/report`; admin only: `GET /api/community/reports`, `DELETE .../:id/reports`
*   **Contact:** `POST /api/contact`; admin only: `GET /api/contact`, `DELETE /api/contact/:id`
*   **Doctors:** `GET /api/doctors`, `POST /api/doctors` (admin only; set `role: "admin"` on the user in MongoDB)

### AI Engine API (`localhost:5000`)
*   **Health Check:** `GET /api/health`
    *   Returns service status and whether `tabular_loaded` and `image_loaded` are active.
*   **Assessment:** `POST /api/predict/combined`
    *   Accepts `multipart/form-data` with `file` (image) and `clinical_data` (JSON), or a pure JSON payload.
    *   Returns the clinical risk score and severity, plus `image_class` (`infected`, `uninfected` or `other`), `image_class_reason`, `image_risk` and `heatmap_image` for a scan.
*   **Standalone Image:** `POST /api/predict/image`
*   **Standalone Tabular:** `POST /api/predict/tabular`

---

## ⚙️ Environment Variables

### Python AI Engine (`pcos-pcod-ai-project/`)
| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `ALLOWED_ORIGINS` | `http://localhost:5173,http://localhost:5001` | Comma-separated CORS allowed origins |
| `AI_SERVICE_KEY` | *(None / Unset)* | Optional shared secret header `X-Service-Key` for service-to-service authentication on `/api/predict/*` |
| `ULTRASOUND_SCORING_ENABLED` | `true` | Read uploaded scans. To turn this off, set it to `false` and set `VITE_ULTRASOUND_ENABLED=false` in `frontend/.env`, which hides the upload |

### Node Backend (`backend/.env`)
| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `PORT` | `5001` | Node Express server listening port |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/pcos-pcod-app` | MongoDB connection URI |
| `JWT_SECRET` | *(secret)* | Secret used to sign and verify user JWT tokens |
| `AI_SERVICE_URL` | `http://localhost:5000` | Base URL for Python Flask AI engine |
| `AI_SERVICE_KEY` | *(None / Unset)* | Matching shared secret sent as `X-Service-Key` |

---

## 🔄 Model Retraining

To reproduce or update the trained models:

```bash
cd pcos-pcod-ai-project
source venv/bin/activate  # or active Python environment

# 1. Retrain Tabular Random Forest Pipeline with 5-fold CV & metrics export:
python3 train_tabular.py

# 2. Retrain the ultrasound reader (about 3 minutes on an Apple M4).
#    Download the dataset first: https://github.com/HananSaadat/ovarian_ultrasound_dataset
python3 train_ultrasound.py /path/to/ovarian_ultrasound_dataset
```
Trained artifacts and performance summaries are written directly to `pcos-pcod-ai-project/models/`.

---

## 🚀 Installation & Local Setup

### Prerequisites
*   **Node.js** (v20.19 or higher)
*   **Python** (v3.11 or higher)
*   **MongoDB** (Running locally on `mongodb://localhost:27017` or via MongoDB Atlas)

### Step 1: Start the AI Backend
```bash
cd pcos-pcod-ai-project
# Optional: Create virtual environment
# python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt

# Development mode:
python3 app.py

# Production mode (Gunicorn WSGI):
gunicorn -w 2 -b 0.0.0.0:5000 app:app
```
*App starts on `http://localhost:5000`*

### Step 2: Start the Node.js Application Server
```bash
cd backend
npm install
npm start
```
*App starts on `http://localhost:5001`*

### Step 3: Start the Frontend Client
```bash
cd frontend
npm install
npm run dev
```
*Access web interface at `http://localhost:5173`*

### Or run all services with one command:
```bash
chmod +x start.sh
./start.sh
```
The script uses `pcos-pcod-ai-project/venv` if it exists. Set `PYTHON=/path/to/python` to use another environment.

---

## 🔒 Security & Privacy Notice

SHEra prioritizes health data security and patient autonomy:
*   Passwords and sessions are protected via strong bcrypt hashing, strict JWT verification, rate limiting, and secure HTTP headers.
*   Ultrasound scans uploaded for diagnostic evaluation are processed entirely in temporary memory using PIL and NumPy memory buffers.
*   **No images are saved to disk** during inference. They are never permanently stored, logged, or retained for subsequent training.
*   File uploads are hard-capped at 10 MB (`MAX_CONTENT_LENGTH = 10 * 1024 * 1024`).
*   **Patient Data Export:** Users can download everything stored about them as JSON from Account Settings (`GET /api/health/export`).
*   **Account & Data Deletion:** Users have the right to be forgotten. Users can permanently erase their account, health history, community posts, comments, likes, contact messages and doctor reviews from Account Settings (`DELETE /api/users/me`) after entering their password.

---

*Built to empower women with transparent, multi-modal AI healthcare intelligence.* 🌸

