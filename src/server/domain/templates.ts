// Message templates for claims, cashless, motor, grievances, service requests, account changes, partners and staff
// (§6.11 proactive status messages, §7.3, §11 letters, §21 tone). The seed loads them as `template` config items so
// they go through the admin lifecycle (A3): draft → test → approve → live, with compliance sign-off and versioning.
// Plain language, no false urgency, the claim number in every message, and the same placeholders in both languages.
// Renewal templates live with the renewals domain (RENEWAL_TEMPLATES).

import type { MessageTemplate } from '../config.ts';

type Body = { subject: string; body: string };
const svc = (en: Body, hi: Body, channels: MessageTemplate['channels'] = ['whatsapp', 'sms', 'email', 'app']): MessageTemplate =>
  ({ category: 'service', channels, compliance: 'approved', en, hi });
const statutory = (en: Body, hi: Body): MessageTemplate => ({ category: 'statutory', channels: ['email', 'whatsapp', 'app'], compliance: 'approved', en, hi });
const txn = (en: Body, hi: Body): MessageTemplate => ({ category: 'transactional', channels: ['sms', 'whatsapp', 'email', 'app'], compliance: 'approved', en, hi });
const staff = (subject: string, body: string): MessageTemplate => ({ category: 'service', channels: ['app'], compliance: 'approved', en: { subject, body }, hi: { subject, body } });

export const CORE_TEMPLATES: Record<string, MessageTemplate> = {
  // ------------------------------------------------------------------ claims (customer)
  'claim.registered': svc(
    { subject: 'Claim {{claim_no}} registered', body: 'We have registered your claim {{claim_no}}. Your contact is {{contact}}. We need {{checklist_count}} document(s) from you. The app shows exactly which ones and why. You will get a message at every step.' },
    { subject: 'क्लेम {{claim_no}} दर्ज हुआ', body: 'आपका क्लेम {{claim_no}} दर्ज हो गया है। आपके संपर्क {{contact}} हैं। हमें आपसे {{checklist_count}} दस्तावेज़ चाहिए। ऐप में कौन-से और क्यों, साफ़ लिखा है। हर कदम पर आपको संदेश मिलेगा।' }),
  'claim.status': svc(
    { subject: 'Update on claim {{claim_no}}', body: 'Your claim {{claim_no}} is now {{status}}. You can see every step in the app.' },
    { subject: 'क्लेम {{claim_no}} की जानकारी', body: 'आपका क्लेम {{claim_no}} अब इस चरण में है: {{status}}। हर कदम ऐप में देखें।' }),
  'claim.query': svc(
    { subject: 'We need {{count}} item(s) for claim {{claim_no}}', body: 'To continue claim {{claim_no}}, please send: {{items}}. Please send them by {{deadline}}. The decision clock is paused until they arrive and restarts as soon as they do. Upload in the app or reply to this message.' },
    { subject: 'क्लेम {{claim_no}} के लिए {{count}} चीज़ें चाहिए', body: 'क्लेम {{claim_no}} आगे बढ़ाने के लिए कृपया भेजें: {{items}}। कृपया {{deadline}} तक भेजें। ये आने तक निर्णय की समय-सीमा रुकी रहेगी और आते ही फिर शुरू होगी। ऐप में अपलोड करें या इस संदेश का जवाब दें।' }),
  'claim.query_reminder': svc(
    { subject: 'Reminder: {{count}} item(s) still needed for claim {{claim_no}}', body: 'We are still waiting for {{count}} item(s) on claim {{claim_no}}. Please send them by {{deadline}}. If you have a problem getting them, reply and we will help.' },
    { subject: 'याद दिलाना: क्लेम {{claim_no}} के लिए {{count}} चीज़ें बाकी', body: 'क्लेम {{claim_no}} के लिए {{count}} चीज़ों का अभी भी इंतज़ार है। कृपया {{deadline}} तक भेजें। कोई कठिनाई हो तो जवाब दें, हम मदद करेंगे।' }),
  'claim.closed_awaiting_documents': svc(
    { subject: 'Claim {{claim_no}} is on hold', body: 'We have put claim {{claim_no}} on hold because the requested documents did not arrive. It is not rejected: send them any time and it reopens automatically.' },
    { subject: 'क्लेम {{claim_no}} रुका हुआ है', body: 'माँगे गए दस्तावेज़ नहीं आए, इसलिए क्लेम {{claim_no}} रोका गया है। यह अस्वीकृत नहीं है: कभी भी दस्तावेज़ भेजें, यह अपने आप फिर खुल जाएगा।' }),
  'claim.verification': svc(
    { subject: 'Claim {{claim_no}}: additional checks', body: 'Claim {{claim_no}} needs some additional checks before we can decide. This is a routine step. We expect to finish by {{expected}} and will update you then.' },
    { subject: 'क्लेम {{claim_no}}: अतिरिक्त जाँच', body: 'निर्णय से पहले क्लेम {{claim_no}} की कुछ अतिरिक्त जाँच ज़रूरी है। यह सामान्य प्रक्रिया है। हम {{expected}} तक पूरा करके आपको बताएँगे।' }),
  'claim.approved': svc(
    { subject: 'Claim {{claim_no}} approved: {{approved}}', body: 'We have approved {{approved}} on claim {{claim_no}} (claimed {{claimed}}, deductions {{deducted}}). The settlement sheet in the app explains every line with the policy clause. Payment is on its way.' },
    { subject: 'क्लेम {{claim_no}} स्वीकृत: {{approved}}', body: 'क्लेम {{claim_no}} पर {{approved}} स्वीकृत हुए (दावा {{claimed}}, कटौती {{deducted}})। ऐप में निपटान विवरण हर पंक्ति को पॉलिसी शर्त के साथ समझाता है। भुगतान प्रक्रिया में है।' }),
  'claim.partly_approved': statutory(
    { subject: 'Decision on claim {{claim_no}}', body: 'We have approved {{amount}} on claim {{claim_no}}. Part of the claim is not payable under {{clause}}. This decision was made by {{decided_by}}. The letter in the app gives the full reasons. You can appeal within 30 days, complain to our grievance officer, or approach the Insurance Ombudsman.' },
    { subject: 'क्लेम {{claim_no}} पर निर्णय', body: 'क्लेम {{claim_no}} पर {{amount}} स्वीकृत हुए हैं। दावे का कुछ हिस्सा {{clause}} के तहत देय नहीं है। यह निर्णय {{decided_by}} ने लिया। ऐप में पत्र में पूरे कारण हैं। आप 30 दिन में अपील कर सकते हैं, शिकायत अधिकारी से संपर्क कर सकते हैं, या बीमा लोकपाल के पास जा सकते हैं।' }),
  'claim.rejected': statutory(
    { subject: 'Decision on claim {{claim_no}}', body: 'We are unable to pay claim {{claim_no}} under {{clause}}. This decision was made by {{decided_by}} after review by at least three members. The letter in the app gives the full reasons and the documents we relied on. You can appeal within 30 days, complain to our grievance officer, or approach the Insurance Ombudsman free of charge.' },
    { subject: 'क्लेम {{claim_no}} पर निर्णय', body: 'हम {{clause}} के तहत क्लेम {{claim_no}} का भुगतान नहीं कर सकते। यह निर्णय कम से कम तीन सदस्यों की समीक्षा के बाद {{decided_by}} ने लिया। ऐप में पत्र में पूरे कारण और जिन दस्तावेज़ों पर भरोसा किया गया, वे हैं। आप 30 दिन में अपील कर सकते हैं, शिकायत अधिकारी से संपर्क कर सकते हैं, या बिना शुल्क बीमा लोकपाल के पास जा सकते हैं।' }),
  'claim.appeal_received': svc(
    { subject: 'Appeal received on claim {{claim_no}}', body: 'We have received your appeal on claim {{claim_no}}. Someone who was not involved in the original decision will review it, and we will write to you with the outcome.' },
    { subject: 'क्लेम {{claim_no}} पर अपील मिली', body: 'क्लेम {{claim_no}} पर आपकी अपील मिल गई है। मूल निर्णय से अलग कोई व्यक्ति इसकी समीक्षा करेगा और परिणाम आपको लिखकर बताया जाएगा।' }),
  'claim.appeal_upheld': statutory(
    { subject: 'Appeal outcome on claim {{claim_no}}', body: 'After an independent review, {{decided_by}} has kept the original decision on claim {{claim_no}}. The letter in the app explains why. You can still complain to our grievance officer or approach the Insurance Ombudsman free of charge.' },
    { subject: 'क्लेम {{claim_no}} पर अपील का परिणाम', body: 'स्वतंत्र समीक्षा के बाद {{decided_by}} ने क्लेम {{claim_no}} पर मूल निर्णय कायम रखा है। ऐप में पत्र में कारण हैं। आप अब भी शिकायत अधिकारी से संपर्क कर सकते हैं या बिना शुल्क बीमा लोकपाल के पास जा सकते हैं।' }),
  'claim.dispute_answered': svc(
    { subject: 'Your question on claim {{claim_no}}', body: 'You questioned "{{line}}" on claim {{claim_no}}. Our reviewer\'s answer: {{answer}} Additional amount payable: {{refund}}.' },
    { subject: 'क्लेम {{claim_no}} पर आपका प्रश्न', body: 'आपने क्लेम {{claim_no}} पर "{{line}}" के बारे में पूछा था। समीक्षक का उत्तर: {{answer}} अतिरिक्त देय राशि: {{refund}}।' }),
  'claim.withdrawn': svc(
    { subject: 'Claim {{claim_no}} withdrawn', body: 'Claim {{claim_no}} has been withdrawn as you asked. Nothing more is needed from you.' },
    { subject: 'क्लेम {{claim_no}} वापस लिया गया', body: 'आपके कहने पर क्लेम {{claim_no}} वापस ले लिया गया है। आपसे और कुछ नहीं चाहिए।' }),
  'claim.paid': txn(
    { subject: 'Claim {{claim_no}} paid: {{amount}}', body: 'We have paid {{amount}} on claim {{claim_no}} to {{account}} (bank reference {{bank_ref}}). Interest for delay, if any: {{interest}}. Total paid on this claim: {{total_paid}}.' },
    { subject: 'क्लेम {{claim_no}} का भुगतान: {{amount}}', body: 'क्लेम {{claim_no}} पर {{amount}} का भुगतान {{account}} को किया गया (बैंक संदर्भ {{bank_ref}})। देरी का ब्याज, यदि कोई हो: {{interest}}। इस क्लेम पर कुल भुगतान: {{total_paid}}।' }),
  'claim.payment_failed': txn(
    { subject: 'Payment on claim {{claim_no}} did not go through', body: 'The bank returned our payment of {{amount}} on claim {{claim_no}} ({{reason}}). Please confirm your bank account in the app. We will pay again as soon as it is confirmed.' },
    { subject: 'क्लेम {{claim_no}} का भुगतान नहीं हो सका', body: 'बैंक ने क्लेम {{claim_no}} पर {{amount}} का भुगतान लौटा दिया ({{reason}})। कृपया ऐप में अपना बैंक खाता पुष्टि करें। पुष्टि होते ही हम फिर भुगतान करेंगे।' }),
  'claim.bank_details_needed': txn(
    { subject: 'Bank account needed for claim {{claim_no}}', body: '{{amount}} is ready to pay on claim {{claim_no}}. Please add a bank account in the app so we can send it.' },
    { subject: 'क्लेम {{claim_no}} के लिए बैंक खाता चाहिए', body: 'क्लेम {{claim_no}} पर {{amount}} भुगतान के लिए तैयार है। कृपया ऐप में बैंक खाता जोड़ें ताकि हम इसे भेज सकें।' }),
  'claim.feedback': svc(
    { subject: 'How did we do on claim {{claim_no}}?', body: 'Claim {{claim_no}} is now closed. Would you rate how we handled it? It takes one tap in the app and helps us improve.' },
    { subject: 'क्लेम {{claim_no}} पर हमारी सेवा कैसी रही?', body: 'क्लेम {{claim_no}} अब बंद है। क्या आप हमारी सेवा को रेटिंग देंगे? ऐप में एक टैप लगता है और इससे हमें सुधार में मदद मिलती है।' }),

  // ------------------------------------------------------------------ cashless and motor (customer)
  'cashless.approved': svc(
    { subject: 'Cashless approved for claim {{claim_no}}', body: 'We have authorised {{amount}} for your cashless treatment (claim {{claim_no}}). Your share, if any, is {{share}}. The hospital has been informed.' },
    { subject: 'क्लेम {{claim_no}} के लिए कैशलेस स्वीकृत', body: 'आपके कैशलेस इलाज (क्लेम {{claim_no}}) के लिए {{amount}} स्वीकृत हुए हैं। आपका हिस्सा, यदि कोई हो: {{share}}। अस्पताल को सूचित कर दिया गया है।' }),
  'cashless.discharge_approved': svc(
    { subject: 'Discharge approved for claim {{claim_no}}', body: 'Your final bill on claim {{claim_no}} is approved: {{amount}} will be paid to the hospital. Your share, if any, is {{share}}. You can leave once the hospital completes discharge.' },
    { subject: 'क्लेम {{claim_no}} के लिए डिस्चार्ज स्वीकृत', body: 'क्लेम {{claim_no}} का अंतिम बिल स्वीकृत है: {{amount}} अस्पताल को भुगतान होगा। आपका हिस्सा, यदि कोई हो: {{share}}। अस्पताल की प्रक्रिया पूरी होते ही आप जा सकते हैं।' }),
  'cashless.not_approved': statutory(
    { subject: 'Cashless request on claim {{claim_no}}', body: 'We could not approve cashless treatment on claim {{claim_no}}: {{reason}}. This is not a decision on your claim. You can still pay the hospital and claim reimbursement with your bills, and we will assess it in full.' },
    { subject: 'क्लेम {{claim_no}} पर कैशलेस अनुरोध', body: 'क्लेम {{claim_no}} पर कैशलेस इलाज स्वीकृत नहीं हो सका: {{reason}}। यह आपके क्लेम पर निर्णय नहीं है। आप अस्पताल को भुगतान करके बिलों के साथ प्रतिपूर्ति का दावा कर सकते हैं, और हम उसका पूरा मूल्यांकन करेंगे।' }),
  'motor.surveyor_assigned': svc(
    { subject: 'Surveyor assigned to claim {{claim_no}}', body: 'An independent surveyor has been assigned to claim {{claim_no}}. They will contact you to arrange an inspection.' },
    { subject: 'क्लेम {{claim_no}} के लिए सर्वेयर नियुक्त', body: 'क्लेम {{claim_no}} के लिए एक स्वतंत्र सर्वेयर नियुक्त किया गया है। वे निरीक्षण तय करने के लिए आपसे संपर्क करेंगे।' }),
  'motor.inspection_scheduled': svc(
    { subject: 'Inspection booked for claim {{claim_no}}', body: 'Your vehicle inspection for claim {{claim_no}} is booked for {{when}}, {{mode}}.' },
    { subject: 'क्लेम {{claim_no}} के लिए निरीक्षण तय', body: 'क्लेम {{claim_no}} के लिए आपके वाहन का निरीक्षण {{when}} को तय है ({{mode}})।' }),
  'motor.repair_authorised': svc(
    { subject: 'Repairs authorised on claim {{claim_no}}', body: 'We have authorised repairs of {{amount}} on claim {{claim_no}}. Your share (deductible and depreciation) is {{share}}, payable to the garage at delivery.' },
    { subject: 'क्लेम {{claim_no}} पर मरम्मत स्वीकृत', body: 'क्लेम {{claim_no}} पर {{amount}} की मरम्मत स्वीकृत हुई है। आपका हिस्सा (डिडक्टिबल और मूल्यह्रास) {{share}} है, जो डिलीवरी पर गैराज को देना है।' }),
  'motor.in_repair': svc(
    { subject: 'Your vehicle is being repaired (claim {{claim_no}})', body: 'Repairs have started on claim {{claim_no}}. Expected ready date: {{ready_date}}.' },
    { subject: 'आपके वाहन की मरम्मत चल रही है (क्लेम {{claim_no}})', body: 'क्लेम {{claim_no}} पर मरम्मत शुरू हो गई है। तैयार होने की अनुमानित तारीख: {{ready_date}}।' }),
  'motor.ready': svc(
    { subject: 'Your vehicle is ready (claim {{claim_no}})', body: 'Your vehicle is ready for collection (claim {{claim_no}}, ready {{ready_date}}). Please confirm delivery in the app once you have it.' },
    { subject: 'आपका वाहन तैयार है (क्लेम {{claim_no}})', body: 'आपका वाहन लेने के लिए तैयार है (क्लेम {{claim_no}}, तैयार {{ready_date}})। वाहन मिलने पर ऐप में डिलीवरी की पुष्टि करें।' }),

  // ------------------------------------------------------------------ grievances, service, account (customer)
  'grievance.acknowledged': statutory(
    { subject: 'Complaint {{complaint_no}} received', body: 'We have received your complaint {{complaint_no}}. Our grievance officer will reply by {{due}}. If you are not satisfied with the reply, you can escalate to Bima Bharosa (IRDAI) or the Insurance Ombudsman.' },
    { subject: 'शिकायत {{complaint_no}} मिली', body: 'आपकी शिकायत {{complaint_no}} मिल गई है। हमारे शिकायत अधिकारी {{due}} तक जवाब देंगे। जवाब से संतुष्ट न हों तो आप बीमा भरोसा (IRDAI) या बीमा लोकपाल के पास जा सकते हैं।' }),
  'grievance.info_requested': svc(
    { subject: 'Question on complaint {{complaint_no}}', body: 'To resolve complaint {{complaint_no}} we need: {{question}} Reply in the app or to this message.' },
    { subject: 'शिकायत {{complaint_no}} पर प्रश्न', body: 'शिकायत {{complaint_no}} सुलझाने के लिए हमें चाहिए: {{question}} ऐप में या इस संदेश का जवाब दें।' }),
  'grievance.resolved': statutory(
    { subject: 'Reply to complaint {{complaint_no}}', body: '{{outcome}} ({{complaint_no}}). {{resolution}} {{next}}' },
    { subject: 'शिकायत {{complaint_no}} का उत्तर', body: '{{outcome}} ({{complaint_no}})। {{resolution}} {{next}}' }),
  'grievance.escalated': statutory(
    { subject: 'Complaint {{complaint_no}} escalated', body: 'Your complaint {{complaint_no}} has been escalated to {{level}}. Reference: {{reference}}. We will share everything they ask for.' },
    { subject: 'शिकायत {{complaint_no}} आगे भेजी गई', body: 'आपकी शिकायत {{complaint_no}} {{level}} को भेजी गई है। संदर्भ: {{reference}}। वे जो भी माँगेंगे, हम साझा करेंगे।' }),
  'service.request_received': svc(
    { subject: 'Request {{request_no}} received', body: 'We have received your {{kind}} request ({{request_no}}). We will complete it by {{due}}.' },
    { subject: 'अनुरोध {{request_no}} मिला', body: 'आपका {{kind}} अनुरोध ({{request_no}}) मिल गया है। हम इसे {{due}} तक पूरा करेंगे।' }),
  'service.request_done': svc(
    { subject: 'Request {{request_no}} {{outcome}}', body: 'Your request {{request_no}} {{outcome}}. {{note}}' },
    { subject: 'अनुरोध {{request_no}}: {{outcome}}', body: 'आपका अनुरोध {{request_no}}: {{outcome}}। {{note}}' }),
  'account.bank_changed': txn(
    { subject: 'Bank account changed', body: 'A bank account ending {{last4}} was added to your profile. For your safety, payments to it start after {{cooling_off}}. If you did not do this, call us right away.' },
    { subject: 'बैंक खाता बदला गया', body: '{{last4}} पर समाप्त होने वाला बैंक खाता आपकी प्रोफ़ाइल में जोड़ा गया। आपकी सुरक्षा के लिए इसमें भुगतान {{cooling_off}} के बाद शुरू होंगे। यदि यह आपने नहीं किया, तो तुरंत हमें कॉल करें।' }),
  'account.contact_changed': txn(
    { subject: 'Contact details changed', body: 'Your {{what}} was changed. If you did not do this, call us right away. Bank account changes are paused for 24 hours as a precaution.' },
    { subject: 'संपर्क विवरण बदले गए', body: 'आपका {{what}} बदला गया। यदि यह आपने नहीं किया, तो तुरंत हमें कॉल करें। सावधानी के लिए बैंक खाते में बदलाव 24 घंटे रुके रहेंगे।' }),
  // Sent once to each policyholder whose account is created by a policyholder import (domain/people.ts).
  'account.welcome': txn(
    { subject: 'Welcome to Abhaya Insurance', body: 'Hello {{name}}. Your policy {{policy_no}} is now in your Abhaya Insurance account. To see it, sign in at {{sign_in}} with this mobile number. We will never ask for your password or a one-time code.' },
    { subject: 'अभय इंश्योरेंस में आपका स्वागत है', body: 'नमस्ते {{name}}। आपकी पॉलिसी {{policy_no}} अब आपके अभय इंश्योरेंस खाते में है। इसे देखने के लिए इसी मोबाइल नंबर से {{sign_in}} पर साइन इन करें। हम कभी भी आपका पासवर्ड या एक बार वाला कोड नहीं माँगेंगे।' }),

  // ------------------------------------------------------------------ partners (in-app inbox, English)
  'partner.query': staff('Query on claim {{claim_no}}', 'The insurer needs: {{items}}. Reply on the claim in the partner portal.'),
  'partner.preauth_decided': staff('Pre-authorisation {{request_no}} decided', 'Pre-authorisation {{request_no}} on claim {{claim_no}} is authorised for {{amount}}. Patient share: {{share}}.'),
  'partner.preauth_not_approved': staff('Pre-authorisation {{request_no}} not approved', 'Pre-authorisation {{request_no}} on claim {{claim_no}} was not approved: {{reason}}. The patient may pay and claim reimbursement.'),
  'partner.survey_offered': staff('Survey offered: claim {{claim_no}}', 'A survey on claim {{claim_no}} has been offered to you. Accept or decline within 24 hours, and declare any conflict of interest.'),
  'partner.case_assigned': staff('Investigation {{case_no}} assigned', 'Field investigation {{case_no}} has been assigned to you. Findings are due by the deadline on the case.'),
  'partner.repair_authorised': staff('Repairs authorised: claim {{claim_no}}', 'Repairs on claim {{claim_no}} are authorised for {{amount}}. Update the repair stage as work progresses.'),
  'partner.estimate_under_review': staff('Estimate under review: claim {{claim_no}}', 'Your estimate on claim {{claim_no}} is with an assessor: {{reasons}}.'),
  'partner.payment_advice': staff('Payment advice: claim {{claim_no}}', '{{amount}} has been paid on claim {{claim_no}}. Bank reference {{bank_ref}}.'),
  'partner.status_changed': staff('Your network status changed', 'Status: {{status}}. Reason: {{reason}}. Contact your relationship manager with questions.'),

  // ------------------------------------------------------------------ staff (in-app inbox)
  'staff.returned': staff('Returned: claim {{claim_no}}', 'A reviewer returned claim {{claim_no}} to you: {{note}}'),
  'staff.grievance_reply': staff('Customer replied: {{complaint_no}}', 'The customer replied on complaint {{complaint_no}}. The clock has resumed.'),
  'staff.retention_assigned': staff('Retention case: {{renewal_no}}', 'You own the {{class}} retention case on renewal {{renewal_no}}. Playbook: {{playbook}}.'),
};
