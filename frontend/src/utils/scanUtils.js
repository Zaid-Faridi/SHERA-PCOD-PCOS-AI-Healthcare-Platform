// Wording for the scan reading. The AI service sends "infected", "uninfected" or
// "other"; PCOS is not an infection, so users see plain descriptions instead.
const SCAN_RESULTS = {
  infected: { label: 'Polycystic pattern seen', color: '#BE123C' },
  uninfected: { label: 'Polycystic pattern not seen', color: '#065F46' },
  other: { label: 'Scan could not be read', color: '#92400E' },
};

export const getScanResult = (imageClass) => SCAN_RESULTS[imageClass] || null;
