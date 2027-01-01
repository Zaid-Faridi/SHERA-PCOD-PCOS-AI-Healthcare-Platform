// src/utils/healthUtils.js

export const calculateBMI = (weight, heightCm) => {
  if (!weight || !heightCm) return null;
  const heightInMeters = heightCm / 100;
  if (heightInMeters <= 0) return null;
  const bmi = weight / (heightInMeters * heightInMeters);
  return Number(bmi.toFixed(1));
};

// UNUSED: risk scores and levels now come from the AI service.
// export const assessRisk = (userData, generateRecommendations) => {
//   let riskScore = 0;
//   const ageNum = Number(userData.age);
//   if (!Number.isNaN(ageNum) && ageNum >= 18 && ageNum <= 40) riskScore += 20;
//
//   const bmi = calculateBMI(userData.weight, userData.height);
//   if (bmi !== null && bmi >= 25) riskScore += 30;
//
//   riskScore += (userData.symptoms?.length || 0) * 5;
//   riskScore += (userData.lifestyleFactors?.length || 0) * 4;
//
//   if (userData.cycleRegularity === 'irregular') riskScore += 25;
//   riskScore = Math.min(100, riskScore);
//
//   let riskLevel = 'Low';
//   if (riskScore >= 70) riskLevel = 'High';
//   else if (riskScore >= 40) riskLevel = 'Moderate';
//
//   return {
//     score: riskScore,
//     level: riskLevel,
//     recommendations: generateRecommendations(riskScore, userData)
//   };
// };

const LAB_FEATURES = {
  lh: 'LH(mIU/mL)',
  fsh: 'FSH(mIU/mL)',
  amh: 'AMH(ng/mL)',
  tsh: 'TSH (mIU/L)',
  rbs: 'RBS(mg/dl)',
  follicleL: 'Follicle No. (L)',
  follicleR: 'Follicle No. (R)',
  endometrium: 'Endometrium (mm)'
};

/**
 * Builds the clinical model's inputs from what the user actually entered.
 * Anything unknown is left out so the model imputes it; never add "normal"
 * placeholder values here, because they skew the risk score.
 * BMI is calculated by the backend from height and weight.
 */
export const buildClinicalFeatures = (profile, labs = {}) => {
  const symptoms = profile.symptoms || [];
  const lifestyle = profile.lifestyleFactors || [];
  const yesNo = (list, item) => (list.includes(item) ? 1 : 0);

  const features = {
    'Age (yrs)': profile.age,
    'Weight (Kg)': profile.weight,
    'Height(Cm)': profile.height,
    // Dataset coding: 2 = regular, 4 = irregular. "Cycle length(days)" is left out:
    // in the training data it ranges 0-12, so it is not the 28-day style cycle length.
    'Cycle(R/I)': symptoms.includes('Irregular periods') ? 4 : 2,
    'Weight gain(Y/N)': yesNo(symptoms, 'Weight gain'),
    'hair growth(Y/N)': yesNo(symptoms, 'Excess hair growth'),
    'Skin darkening (Y/N)': yesNo(symptoms, 'Skin darkening'),
    'Hair loss(Y/N)': yesNo(symptoms, 'Hair loss'),
    'Pimples(Y/N)': yesNo(symptoms, 'Acne'),
    'Fast food (Y/N)': yesNo(lifestyle, 'High sugar diet'),
    'Reg.Exercise(Y/N)': yesNo(lifestyle, 'Regular exercise')
  };

  for (const [field, feature] of Object.entries(LAB_FEATURES)) {
    const value = parseFloat(labs[field]);
    if (Number.isFinite(value) && value >= 0) features[feature] = value;
  }

  const fsh = features[LAB_FEATURES.fsh];
  const lh = features[LAB_FEATURES.lh];
  if (fsh !== undefined && lh > 0) features['FSH/LH'] = fsh / lh;

  return features;
};
