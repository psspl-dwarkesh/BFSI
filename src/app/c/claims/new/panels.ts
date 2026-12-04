// Damaged parts a customer can mark when reporting motor own damage. Keys match the damage estimate's panel names.

export type Severity = 'minor' | 'moderate' | 'severe';
export const SEVERITIES: ReadonlyArray<{ value: Severity; en: string; hi: string }> = [
  { value: 'minor', en: 'Minor (scratch or small dent)', hi: 'हल्का (खरोंच या छोटा डेंट)' },
  { value: 'moderate', en: 'Moderate (dent or crack)', hi: 'मध्यम (डेंट या दरार)' },
  { value: 'severe', en: 'Severe (broken or crushed)', hi: 'गंभीर (टूटा या पिचका)' },
];

export const DAMAGE_PANELS: ReadonlyArray<{ key: string; en: string; hi: string }> = [
  { key: 'front_bumper', en: 'Front bumper', hi: 'आगे का बम्पर' },
  { key: 'rear_bumper', en: 'Rear bumper', hi: 'पीछे का बम्पर' },
  { key: 'bonnet', en: 'Bonnet', hi: 'बोनट' },
  { key: 'boot_lid', en: 'Boot lid', hi: 'डिक्की' },
  { key: 'front_door_left', en: 'Front door, left', hi: 'आगे का बायाँ दरवाज़ा' },
  { key: 'front_door_right', en: 'Front door, right', hi: 'आगे का दायाँ दरवाज़ा' },
  { key: 'rear_door_left', en: 'Rear door, left', hi: 'पीछे का बायाँ दरवाज़ा' },
  { key: 'rear_door_right', en: 'Rear door, right', hi: 'पीछे का दायाँ दरवाज़ा' },
  { key: 'fender_left', en: 'Fender, left', hi: 'बायाँ फ़ेंडर' },
  { key: 'fender_right', en: 'Fender, right', hi: 'दायाँ फ़ेंडर' },
  { key: 'headlamp_left', en: 'Headlamp, left', hi: 'बायाँ हेडलैंप' },
  { key: 'headlamp_right', en: 'Headlamp, right', hi: 'दायाँ हेडलैंप' },
  { key: 'tail_lamp_left', en: 'Tail lamp, left', hi: 'बायाँ टेल लैंप' },
  { key: 'tail_lamp_right', en: 'Tail lamp, right', hi: 'दायाँ टेल लैंप' },
  { key: 'orvm_left', en: 'Side mirror, left', hi: 'बायाँ साइड मिरर' },
  { key: 'orvm_right', en: 'Side mirror, right', hi: 'दायाँ साइड मिरर' },
  { key: 'windscreen', en: 'Windscreen', hi: 'विंडस्क्रीन' },
];

export const PANEL_KEYS = new Set(DAMAGE_PANELS.map((p) => p.key));
