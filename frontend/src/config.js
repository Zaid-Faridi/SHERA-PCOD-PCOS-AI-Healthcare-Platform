// Shows the ultrasound upload. Keep this in step with ULTRASOUND_SCORING_ENABLED
// on the AI service: users should not be asked for a scan that is not used.
export const ULTRASOUND_ENABLED = import.meta.env.VITE_ULTRASOUND_ENABLED !== 'false';
