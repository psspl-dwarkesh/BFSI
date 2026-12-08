// Document checklists per claim type (§6.2) and the default authority matrix (§6.13, §22). The seed loads these as
// live `checklist` / `authority_matrix` config items so they go through the admin lifecycle (A2) like every other
// rule. Codes match the field specs in engines/doc-reading.ts, so an upload is read for the right fields.
// Plain data with type-only imports: the seed script (plain Node) imports this file directly.

import type { AuthorityMatrix, ChecklistItem } from '../../config.ts';

type Item = ChecklistItem;
const item = (code: string, en: string, hi: string, whyEn: string, whyHi: string, opts: Partial<Item> = {}): Item => ({
  code, label: { en, hi }, why: { en: whyEn, hi: whyHi }, mandatory: true, source: 'customer', ...opts,
});

const ID_PROOF = item('id_proof', 'Photo ID of the insured person', 'बीमित व्यक्ति का फ़ोटो पहचान पत्र',
  'Confirms the person treated or insured is the one on the policy.', 'पुष्टि करता है कि इलाज या बीमा उसी व्यक्ति का है जो पॉलिसी पर है।',
  { heldOnFile: true, mandatory: false });
const BANK_PROOF = item('bank_proof', 'Cancelled cheque or bank statement', 'रद्द चेक या बैंक स्टेटमेंट',
  'So we pay the right account. We check the name matches before any payment.', 'ताकि सही खाते में भुगतान हो। भुगतान से पहले नाम मिलान होता है।',
  { mandatory: false });

export const CLAIM_CHECKLISTS: Record<string, { items: ChecklistItem[] }> = {
  health_reimbursement: { items: [
    item('discharge_summary', 'Discharge summary', 'डिस्चार्ज सारांश',
      'Shows the diagnosis, treatment and dates of stay we assess against your cover.', 'निदान, इलाज और भर्ती की तारीखें दिखाता है, जिनसे कवर की जाँच होती है।',
      { sample: 'Hospital letterhead, signed by the treating doctor', catastropheRelaxed: false }),
    item('final_bill', 'Final hospital bill with break-up', 'विवरण सहित अस्पताल का अंतिम बिल',
      'Each line is checked against the policy limits, so we need the itemised bill.', 'हर पंक्ति पॉलिसी सीमा से जाँची जाती है, इसलिए विस्तृत बिल चाहिए।'),
    item('payment_receipt', 'Payment receipt from the hospital', 'अस्पताल की भुगतान रसीद',
      'Proves what you paid, which is what we reimburse.', 'आपने जो भुगतान किया उसका प्रमाण, उसी की प्रतिपूर्ति होती है।'),
    item('investigation_reports', 'Investigation and lab reports', 'जाँच और लैब रिपोर्ट',
      'Supports the diagnosis on the discharge summary.', 'डिस्चार्ज सारांश के निदान की पुष्टि करती हैं।', { mandatory: false, catastropheRelaxed: true }),
    item('pharmacy_bills', 'Pharmacy bills with prescriptions', 'पर्चे सहित दवा के बिल',
      'Medicines bought outside the hospital are paid against a prescription.', 'अस्पताल के बाहर खरीदी दवाएँ पर्चे के आधार पर दी जाती हैं।', { mandatory: false, catastropheRelaxed: true }),
    ID_PROOF, BANK_PROOF,
  ] },
  health_cashless: { items: [
    item('discharge_summary', 'Discharge summary', 'डिस्चार्ज सारांश',
      'The hospital uploads this at discharge. You do not need to send it.', 'अस्पताल डिस्चार्ज पर इसे भेजता है। आपको नहीं भेजना है।', { source: 'hospital' }),
    item('final_bill', 'Final hospital bill with break-up', 'विवरण सहित अस्पताल का अंतिम बिल',
      'The hospital uploads the itemised bill for the final approval.', 'अंतिम मंज़ूरी के लिए अस्पताल विस्तृत बिल भेजता है।', { source: 'hospital' }),
    item('investigation_reports', 'Investigation and lab reports', 'जाँच और लैब रिपोर्ट',
      'Supports the diagnosis for the pre-authorisation.', 'प्री-ऑथराइज़ेशन के निदान की पुष्टि करती हैं।', { source: 'hospital', mandatory: false }),
    ID_PROOF,
  ] },
  motor_own_damage: { items: [
    item('damage_photos', 'Photos of the damage', 'नुकसान की तस्वीरें',
      'Clear photos of each damaged panel and the number plate let us estimate quickly.', 'हर क्षतिग्रस्त हिस्से और नंबर प्लेट की साफ़ तस्वीरें जल्दी अनुमान में मदद करती हैं।',
      { sample: 'Four corners plus close-ups, number plate visible' }),
    item('driving_licence', 'Driving licence of the driver', 'चालक का ड्राइविंग लाइसेंस',
      'The person driving must hold a valid licence for the vehicle class.', 'वाहन चलाने वाले के पास उस श्रेणी का वैध लाइसेंस होना चाहिए।'),
    item('rc', 'Registration certificate (RC)', 'पंजीकरण प्रमाणपत्र (RC)',
      'Matches the vehicle to the policy.', 'वाहन को पॉलिसी से मिलाता है।', { heldOnFile: true, mandatory: false }),
    item('repair_estimate', 'Repair estimate from the garage', 'गैराज का मरम्मत अनुमान',
      'A network garage uploads this for you.', 'नेटवर्क गैराज इसे आपके लिए भेजता है।', { source: 'garage' }),
    item('final_invoice', 'Final repair invoice', 'मरम्मत का अंतिम इनवॉइस',
      'The garage uploads this when the car is ready.', 'गाड़ी तैयार होने पर गैराज इसे भेजता है।', { source: 'garage', mandatory: false }),
    BANK_PROOF,
  ] },
  motor_theft: { items: [
    item('fir', 'Police FIR', 'पुलिस FIR',
      'Theft claims need the FIR number and police station.', 'चोरी के क्लेम के लिए FIR नंबर और थाना चाहिए।'),
    item('rc', 'Registration certificate (RC)', 'पंजीकरण प्रमाणपत्र (RC)',
      'Matches the vehicle to the policy.', 'वाहन को पॉलिसी से मिलाता है।', { heldOnFile: true, mandatory: false }),
    item('driving_licence', 'Driving licence of the owner', 'मालिक का ड्राइविंग लाइसेंस',
      'Confirms the owner identity for the theft report.', 'चोरी रिपोर्ट के लिए मालिक की पहचान की पुष्टि।'),
    BANK_PROOF,
  ] },
  motor_third_party: { items: [
    item('fir', 'Police FIR or accident report', 'पुलिस FIR या दुर्घटना रिपोर्ट',
      'Third-party injury or damage claims need the police record.', 'तीसरे पक्ष की चोट या नुकसान के क्लेम के लिए पुलिस रिकॉर्ड चाहिए।'),
    item('driving_licence', 'Driving licence of the driver', 'चालक का ड्राइविंग लाइसेंस',
      'The person driving must hold a valid licence.', 'वाहन चलाने वाले के पास वैध लाइसेंस होना चाहिए।'),
    item('damage_photos', 'Photos of the scene', 'घटना स्थल की तस्वीरें',
      'Helps the tribunal and our team understand what happened.', 'क्या हुआ, यह समझने में मदद करती हैं।', { mandatory: false }),
  ] },
  death: { items: [
    item('death_certificate', 'Death certificate', 'मृत्यु प्रमाणपत्र',
      'Required to settle the claim to the nominee.', 'नामिती को क्लेम देने के लिए ज़रूरी है।'),
    item('id_proof', 'Photo ID of the nominee', 'नामिती का फ़ोटो पहचान पत्र',
      'Confirms the nominee receiving the payment.', 'भुगतान पाने वाले नामिती की पुष्टि करता है।'),
    BANK_PROOF,
  ] },
};

export const DEFAULT_AUTHORITY_MATRIX: AuthorityMatrix = {
  // L1 processor, L2 senior processor, L3 claims manager (paise). Above L3 goes to the review committee.
  levels: { L1: 50_000_00, L2: 2_00_000_00, L3: 10_00_000_00 },
  roleLevels: {
    claims_processor: 'L1', medical_officer: 'L2', motor_assessor: 'L2', senior_processor: 'L2',
    claims_manager: 'L3', review_committee: 'committee', finance_officer: 'none', contact_centre: 'none',
  },
};
