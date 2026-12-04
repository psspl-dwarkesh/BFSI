// Renewal message templates and configuration defaults (requirements §7.3 template governance, §7.4 guardrails,
// §12.1 conduct rules). The seed loads these as live config items; the renewal services only refer to templates
// through TPL, so tests can check that every key the code sends exists here in English and Hindi.
// Copy rules: factual dates instead of urgency, no pre-ticked choices, never ask for card numbers or codes, and
// every reminder says how to stop it.

import type { MessageTemplate, OfferCatalogue, RenewalThresholds } from '../../config.ts';

export const TPL = {
  statutoryNotice: 'renewal.statutory_notice',
  reminder: 'renewal.reminder',
  reminderExplainer: 'renewal.reminder_explainer',
  graceStarted: 'renewal.grace_started',
  graceCountdown: 'renewal.grace_countdown',
  followUpQuoteViewed: 'renewal.followup_quote_viewed',
  resumeJourney: 'renewal.resume_journey',
  winBack: 'renewal.win_back',
  coverSuggestion: 'renewal.cover_suggestion',
  lapsed: 'renewal.lapsed',
  referred: 'renewal.referred',
  referralAccepted: 'renewal.referral_accepted',
  declined: 'renewal.declined',
  paymentReceived: 'renewal.payment_received',
  paymentFailed: 'renewal.payment_failed',
  policyIssued: 'renewal.policy_issued',
  cis: 'renewal.cis',
  issuanceDelayed: 'renewal.issuance_delayed',
  paymentLink: 'renewal.payment_link',
  offerApplied: 'renewal.offer_applied',
  reinstatementStarted: 'renewal.reinstatement_started',
  portOutReceived: 'renewal.port_out_received',
  portOutCompleted: 'renewal.port_out_completed',
  cancelled: 'renewal.cancelled',
  groupInvoice: 'renewal.group_invoice',
  groupEndorsement: 'renewal.group_endorsement',
  mandateCreated: 'mandate.created',
  mandatePaused: 'mandate.paused',
  mandateResumed: 'mandate.resumed',
  mandateCancelled: 'mandate.cancelled',
  mandatePreDebit: 'mandate.pre_debit',
  mandateApprovalNeeded: 'mandate.approval_needed',
  staffReferral: 'staff.underwriting_referral',
  staffOfferApproval: 'staff.offer_approval',
  staffIssuanceRetry: 'staff.issuance_retry',
  staffPortOut: 'staff.port_out_request',
  agentRenewalIssued: 'agent.renewal_issued',
  agentPaymentHelp: 'agent.payment_failed_help',
} as const;

export type RenewalTemplateKey = (typeof TPL)[keyof typeof TPL];

const ALL: MessageTemplate['channels'] = ['whatsapp', 'sms', 'email', 'app'];
const STAFF: MessageTemplate['channels'] = ['app'];
const NO_CODES_EN = 'We will never ask for your card number, PIN or one-time code.';
const NO_CODES_HI = 'हम कभी भी आपका कार्ड नंबर, PIN या वन-टाइम कोड नहीं माँगते।';

function t(category: MessageTemplate['category'], channels: MessageTemplate['channels'], en: [string, string], hi: [string, string]): MessageTemplate {
  return { category, channels, compliance: 'approved', en: { subject: en[0], body: en[1] }, hi: { subject: hi[0], body: hi[1] } };
}

export const RENEWAL_TEMPLATES: Record<RenewalTemplateKey, MessageTemplate> = {
  [TPL.statutoryNotice]: t('statutory', ALL,
    ['Renewal notice for policy {{policy_no}}',
      `Dear {{name}}, your policy {{policy_no}} ({{plan}}) ends on {{due_date}}. Renewal premium: {{premium}}, including GST of {{gst}}. This price is honoured until {{quote_valid}}. You have earned {{bonus}}. Renewing on time keeps {{at_risk}}. Review and renew: {{link}}. ${NO_CODES_EN}`],
    ['पॉलिसी {{policy_no}} का रिन्यूअल नोटिस',
      `प्रिय {{name}}, आपकी पॉलिसी {{policy_no}} ({{plan}}) {{due_date}} को समाप्त हो रही है। रिन्यूअल प्रीमियम: {{premium}}, जिसमें {{gst}} GST शामिल है। यह कीमत {{quote_valid}} तक मान्य है। आपने {{bonus_hi}} अर्जित किया है। समय पर रिन्यू करने से {{at_risk_hi}} बना रहता है। देखें और रिन्यू करें: {{link}}। ${NO_CODES_HI}`]),

  [TPL.reminder]: t('renewal', ALL,
    ['Policy {{policy_no}} renews on {{due_date}}',
      'Hi {{name}}, policy {{policy_no}} is due for renewal {{when_text}} ({{due_date}}). Premium: {{premium}}. This year your policy paid {{paid_this_year}} in claims, and you have {{bonus}}. Renew in one step: {{link}}. To stop renewal reminders, change your preferences in the app.'],
    ['पॉलिसी {{policy_no}} का रिन्यूअल {{due_date}} को',
      'नमस्ते {{name}}, पॉलिसी {{policy_no}} का रिन्यूअल {{when_text_hi}} ({{due_date}}) है। प्रीमियम: {{premium}}। इस साल आपकी पॉलिसी ने क्लेम में {{paid_this_year}} का भुगतान किया, और आपके पास {{bonus_hi}} है। एक कदम में रिन्यू करें: {{link}}। रिन्यूअल रिमाइंडर बंद करने के लिए ऐप में अपनी पसंद बदलें।']),

  [TPL.reminderExplainer]: t('renewal', ALL,
    ['Why your premium for {{policy_no}} changed',
      'Hi {{name}}, your renewal premium for {{policy_no}} is {{premium}} (last year {{last_year}}, a change of {{change}}). See each reason line by line, and options such as a higher deductible or instalments: {{link}}. To stop renewal reminders, change your preferences in the app.'],
    ['{{policy_no}} का प्रीमियम क्यों बदला',
      'नमस्ते {{name}}, {{policy_no}} का रिन्यूअल प्रीमियम {{premium}} है (पिछले साल {{last_year}}, बदलाव {{change}})। हर कारण पंक्ति-दर-पंक्ति देखें, और ज़्यादा डिडक्टिबल या किस्तों जैसे विकल्प भी: {{link}}। रिन्यूअल रिमाइंडर बंद करने के लिए ऐप में अपनी पसंद बदलें।']),

  [TPL.graceStarted]: t('statutory', ALL,
    ['Policy {{policy_no}} is in its grace period',
      'Dear {{name}}, policy {{policy_no}} ended on {{due_date}}. You have a grace period of {{grace_days}} days, until {{grace_ends}}, to renew for {{premium}}. During the grace period: {{grace_cover}}. Renewing within it keeps {{at_risk}}. Renew: {{link}}'],
    ['पॉलिसी {{policy_no}} ग्रेस अवधि में है',
      'प्रिय {{name}}, पॉलिसी {{policy_no}} {{due_date}} को समाप्त हो गई। {{premium}} देकर रिन्यू करने के लिए आपके पास {{grace_days}} दिन, यानी {{grace_ends}} तक की ग्रेस अवधि है। ग्रेस अवधि में: {{grace_cover_hi}}। इस अवधि में रिन्यू करने से {{at_risk_hi}} बना रहता है। रिन्यू करें: {{link}}']),

  [TPL.graceCountdown]: t('renewal', ALL,
    ['Grace period for {{policy_no}} ends on {{grace_ends}}',
      'Hi {{name}}, {{grace_left}} days of the grace period remain for policy {{policy_no}} (until {{grace_ends}}). Renewing for {{premium}} keeps {{at_risk}}. During the grace period: {{grace_cover}}. Renew: {{link}}. To stop renewal reminders, change your preferences in the app.'],
    ['{{policy_no}} की ग्रेस अवधि {{grace_ends}} को समाप्त',
      'नमस्ते {{name}}, पॉलिसी {{policy_no}} की ग्रेस अवधि के {{grace_left}} दिन बचे हैं ({{grace_ends}} तक)। {{premium}} देकर रिन्यू करने से {{at_risk_hi}} बना रहता है। ग्रेस अवधि में: {{grace_cover_hi}}। रिन्यू करें: {{link}}। रिन्यूअल रिमाइंडर बंद करने के लिए ऐप में अपनी पसंद बदलें।']),

  [TPL.followUpQuoteViewed]: t('renewal', ALL,
    ['Questions about your renewal quote?',
      'Hi {{name}}, you looked at the renewal quote for {{policy_no}} ({{premium}}). If the price is the concern, the explainer shows what changed and the choices that lower it. If it is the cover, it shows what your policy paid this year. {{link}}. To stop renewal reminders, change your preferences in the app.'],
    ['रिन्यूअल कोटेशन के बारे में कोई सवाल?',
      'नमस्ते {{name}}, आपने {{policy_no}} का रिन्यूअल कोटेशन ({{premium}}) देखा। अगर कीमत की चिंता है, तो व्याख्या में दिखता है कि क्या बदला और कौन-से विकल्प कीमत घटाते हैं। अगर कवर की, तो यह दिखता है कि इस साल पॉलिसी ने क्या भुगतान किया। {{link}}। रिन्यूअल रिमाइंडर बंद करने के लिए ऐप में अपनी पसंद बदलें।']),

  [TPL.resumeJourney]: t('renewal', ALL,
    ['Continue your renewal of {{policy_no}}',
      'Hi {{name}}, your renewal of {{policy_no}} is saved at the "{{step}}" step. This link opens it at the same place: {{link}}. To stop renewal reminders, change your preferences in the app.'],
    ['{{policy_no}} का रिन्यूअल जारी रखें',
      'नमस्ते {{name}}, {{policy_no}} का आपका रिन्यूअल "{{step}}" चरण पर सहेजा गया है। यह लिंक उसी जगह खुलेगा: {{link}}। रिन्यूअल रिमाइंडर बंद करने के लिए ऐप में अपनी पसंद बदलें।']),

  [TPL.winBack]: t('marketing', ALL,
    ['Your cover under {{policy_no}} can still be restored',
      'Hi {{name}}, policy {{policy_no}} has lapsed. Until {{last_date}} you can apply to reinstate it and keep {{continuity}}. Start here: {{link}}. To stop offers, change your preferences in the app.'],
    ['{{policy_no}} का कवर अब भी बहाल हो सकता है',
      'नमस्ते {{name}}, पॉलिसी {{policy_no}} लैप्स हो गई है। {{last_date}} तक आप इसे बहाल करने का आवेदन कर सकते हैं और {{continuity_hi}} बनाए रख सकते हैं। यहाँ शुरू करें: {{link}}। ऑफ़र बंद करने के लिए ऐप में अपनी पसंद बदलें।']),

  [TPL.coverSuggestion]: t('marketing', ALL,
    ['A cover review for {{policy_no}}',
      'Hi {{name}}, based on this year on policy {{policy_no}}: {{reason}}. You could consider {{suggestion}} at renewal ({{price}}). Nothing is added unless you choose it: {{link}}. To stop offers, change your preferences in the app.'],
    ['{{policy_no}} के कवर की समीक्षा',
      'नमस्ते {{name}}, पॉलिसी {{policy_no}} पर इस साल के आधार पर: {{reason_hi}}। रिन्यूअल पर आप {{suggestion_hi}} पर विचार कर सकते हैं ({{price}})। आपकी पसंद के बिना कुछ नहीं जोड़ा जाएगा: {{link}}। ऑफ़र बंद करने के लिए ऐप में अपनी पसंद बदलें।']),

  [TPL.lapsed]: t('transactional', ALL,
    ['Policy {{policy_no}} has lapsed',
      'Dear {{name}}, policy {{policy_no}} lapsed on {{lapsed_on}} because the renewal premium was not received. What is at stake: {{continuity}}. You can apply to reinstate it until {{last_date}}: {{link}}'],
    ['पॉलिसी {{policy_no}} लैप्स हो गई है',
      'प्रिय {{name}}, रिन्यूअल प्रीमियम न मिलने के कारण पॉलिसी {{policy_no}} {{lapsed_on}} को लैप्स हो गई। दाँव पर: {{continuity_hi}}। आप {{last_date}} तक इसे बहाल करने का आवेदन कर सकते हैं: {{link}}']),

  [TPL.referred]: t('transactional', ALL,
    ['An underwriter is reviewing your renewal {{renewal_no}}',
      'Hi {{name}}, your renewal {{renewal_no}} needs a short review by our underwriter, due by {{due}}. You do not need to do anything. We will message you with the outcome.'],
    ['अंडरराइटर आपके रिन्यूअल {{renewal_no}} की समीक्षा कर रहे हैं',
      'नमस्ते {{name}}, आपके रिन्यूअल {{renewal_no}} की हमारे अंडरराइटर द्वारा छोटी समीक्षा होनी है, जो {{due}} तक पूरी होगी। आपको कुछ नहीं करना है। नतीजे की जानकारी हम संदेश से देंगे।']),

  [TPL.referralAccepted]: t('transactional', ALL,
    ['Your renewal {{renewal_no}} is ready',
      'Hi {{name}}, the review of renewal {{renewal_no}} is complete. Your renewal premium is {{premium}}. Review and pay: {{link}}'],
    ['आपका रिन्यूअल {{renewal_no}} तैयार है',
      'नमस्ते {{name}}, रिन्यूअल {{renewal_no}} की समीक्षा पूरी हो गई है। आपका रिन्यूअल प्रीमियम {{premium}} है। देखें और भुगतान करें: {{link}}']),

  [TPL.declined]: t('transactional', ALL,
    ['About the renewal of policy {{policy_no}}',
      'Dear {{name}}, we cannot renew policy {{policy_no}}. Reason: {{reason}}. This decision is never based on claims you made. You can raise a complaint with our grievance officer, then Bima Bharosa or the Insurance Ombudsman, and you can port your cover to another insurer with your continuity benefits: {{link}}'],
    ['पॉलिसी {{policy_no}} के रिन्यूअल के बारे में',
      'प्रिय {{name}}, हम पॉलिसी {{policy_no}} का रिन्यूअल नहीं कर सकते। कारण: {{reason}}। यह निर्णय कभी भी आपके किए गए क्लेम के आधार पर नहीं होता। आप हमारे शिकायत अधिकारी, फिर बीमा भरोसा या बीमा लोकपाल से शिकायत कर सकते हैं, और अपने निरंतरता लाभों के साथ किसी दूसरी बीमा कंपनी में पोर्ट कर सकते हैं: {{link}}']),

  [TPL.paymentReceived]: t('transactional', ALL,
    ['Payment received for {{policy_no}}',
      'Hi {{name}}, we received {{amount}} for policy {{policy_no}}. Receipt {{receipt_no}}. Your renewed policy is being issued.'],
    ['{{policy_no}} का भुगतान मिला',
      'नमस्ते {{name}}, पॉलिसी {{policy_no}} के लिए {{amount}} प्राप्त हुए। रसीद {{receipt_no}}। आपकी रिन्यू की गई पॉलिसी जारी की जा रही है।']),

  [TPL.paymentFailed]: t('transactional', ALL,
    ['Payment for {{policy_no}} did not go through',
      'Hi {{name}}, your payment of {{amount}} for policy {{policy_no}} did not go through ({{reason}}). No premium was collected. If your bank shows a debit, it is reversed automatically. Try again or choose another method: {{link}}'],
    ['{{policy_no}} का भुगतान पूरा नहीं हुआ',
      'नमस्ते {{name}}, पॉलिसी {{policy_no}} के लिए आपका {{amount}} का भुगतान पूरा नहीं हुआ ({{reason}})। कोई प्रीमियम नहीं लिया गया। अगर बैंक में राशि कटी दिखे, तो वह अपने-आप वापस आ जाएगी। फिर से कोशिश करें या दूसरा तरीका चुनें: {{link}}']),

  [TPL.policyIssued]: t('transactional', ALL,
    ['Renewed: your new policy {{new_policy_no}}',
      'Hi {{name}}, your policy is renewed. New policy {{new_policy_no}}, cover from {{period}}, premium {{premium}}. Your policy schedule, tax certificate, receipt{{e_card}} are in the app: {{link}}. Free-look period until {{free_look_until}}: if the renewed terms do not suit you, you can cancel and the refund is paid within 7 days.'],
    ['रिन्यू हो गई: आपकी नई पॉलिसी {{new_policy_no}}',
      'नमस्ते {{name}}, आपकी पॉलिसी रिन्यू हो गई है। नई पॉलिसी {{new_policy_no}}, कवर {{period}}, प्रीमियम {{premium}}। पॉलिसी शेड्यूल, टैक्स सर्टिफिकेट, रसीद{{e_card_hi}} ऐप में हैं: {{link}}। फ़्री-लुक अवधि {{free_look_until}} तक: अगर नई शर्तें आपके लिए ठीक नहीं हैं, तो आप रद्द कर सकते हैं और रिफ़ंड 7 दिन में मिलेगा।']),

  [TPL.cis]: t('statutory', ['email', 'app', 'whatsapp'],
    ['Customer information sheet for {{new_policy_no}}',
      'Dear {{name}}, please read the customer information sheet for policy {{new_policy_no}}: what is covered and not covered, waiting periods, and how to make a claim. Acknowledge it in the app: {{link}}. It is available in Hindi and other Indian languages on request.'],
    ['{{new_policy_no}} की ग्राहक सूचना पत्रिका',
      'प्रिय {{name}}, कृपया पॉलिसी {{new_policy_no}} की ग्राहक सूचना पत्रिका पढ़ें: क्या कवर है और क्या नहीं, प्रतीक्षा अवधि, और क्लेम कैसे करें। ऐप में इसकी पुष्टि करें: {{link}}। अनुरोध पर यह हिंदी और अन्य भारतीय भाषाओं में उपलब्ध है।']),

  [TPL.issuanceDelayed]: t('transactional', ALL,
    ['Your payment is safe',
      'Hi {{name}}, your payment of {{amount}} (receipt {{receipt_no}}) is received. Your new policy document is taking longer than usual. Your cover continues from {{paid_at}}. You do not need to do anything.'],
    ['आपका भुगतान सुरक्षित है',
      'नमस्ते {{name}}, आपका {{amount}} का भुगतान (रसीद {{receipt_no}}) मिल गया है। नई पॉलिसी का दस्तावेज़ बनने में सामान्य से ज़्यादा समय लग रहा है। आपका कवर {{paid_at}} से जारी है। आपको कुछ नहीं करना है।']),

  [TPL.paymentLink]: t('transactional', ALL,
    ['Your renewal link for {{policy_no}}',
      `Hi {{name}}, as discussed with {{agent}}, here is your secure link to review and renew policy {{policy_no}} ({{premium}}). It asks for a one-time code before showing your details and expires on {{expires}}: {{link}}. ${NO_CODES_EN}`],
    ['{{policy_no}} का रिन्यूअल लिंक',
      `नमस्ते {{name}}, {{agent}} से हुई बातचीत के अनुसार, पॉलिसी {{policy_no}} ({{premium}}) देखने और रिन्यू करने का आपका सुरक्षित लिंक यह है। आपकी जानकारी दिखाने से पहले यह वन-टाइम कोड माँगता है और {{expires}} को समाप्त हो जाएगा: {{link}}। ${NO_CODES_HI}`]),

  [TPL.offerApplied]: t('transactional', ALL,
    ['Your renewal quote for {{policy_no}} is updated',
      'Hi {{name}}, {{offer}} is applied to your renewal of {{policy_no}}: {{saving}} off. New renewal premium: {{premium}}. Review: {{link}}'],
    ['{{policy_no}} का रिन्यूअल कोटेशन अपडेट हुआ',
      'नमस्ते {{name}}, {{policy_no}} के रिन्यूअल पर {{offer}} लागू किया गया है: {{saving}} की छूट। नया रिन्यूअल प्रीमियम: {{premium}}। देखें: {{link}}']),

  [TPL.reinstatementStarted]: t('transactional', ALL,
    ['Reinstating policy {{policy_no}}',
      'Hi {{name}}, we have started reinstating policy {{policy_no}}. Next step: {{next_step}}. Track it here: {{link}}'],
    ['पॉलिसी {{policy_no}} की बहाली',
      'नमस्ते {{name}}, हमने पॉलिसी {{policy_no}} की बहाली शुरू कर दी है। अगला कदम: {{next_step_hi}}। यहाँ देखें: {{link}}']),

  [TPL.portOutReceived]: t('transactional', ALL,
    ['Portability request {{request_no}} received',
      'Hi {{name}}, we received your request to port policy {{policy_no}} to {{new_insurer}}. We will share your policy and claim history with them through the industry portal by {{data_due}}. You do not need to speak to anyone to complete this.'],
    ['पोर्टेबिलिटी अनुरोध {{request_no}} मिला',
      'नमस्ते {{name}}, पॉलिसी {{policy_no}} को {{new_insurer}} में पोर्ट करने का आपका अनुरोध मिला। हम {{data_due}} तक उद्योग पोर्टल के ज़रिए आपकी पॉलिसी और क्लेम का इतिहास उनके साथ साझा करेंगे। इसे पूरा करने के लिए आपको किसी से बात करने की ज़रूरत नहीं है।']),

  [TPL.portOutCompleted]: t('transactional', ALL,
    ['Portability of {{policy_no}} completed',
      'Hi {{name}}, your policy {{policy_no}} details have been shared with {{new_insurer}} for portability. Your waiting-period credit moves with you.'],
    ['{{policy_no}} की पोर्टेबिलिटी पूरी हुई',
      'नमस्ते {{name}}, पोर्टेबिलिटी के लिए आपकी पॉलिसी {{policy_no}} की जानकारी {{new_insurer}} के साथ साझा कर दी गई है। आपकी प्रतीक्षा अवधि का क्रेडिट आपके साथ जाता है।']),

  [TPL.cancelled]: t('transactional', ALL,
    ['Renewal of {{policy_no}} stopped',
      'Hi {{name}}, as you asked, we have stopped the renewal of policy {{policy_no}}. Your current cover runs until {{due_date}}. No renewal reminders or debits will be sent for this renewal.'],
    ['{{policy_no}} का रिन्यूअल रोका गया',
      'नमस्ते {{name}}, आपके अनुरोध पर हमने पॉलिसी {{policy_no}} का रिन्यूअल रोक दिया है। आपका मौजूदा कवर {{due_date}} तक चलेगा। इस रिन्यूअल के लिए कोई रिमाइंडर या कटौती नहीं होगी।']),

  [TPL.groupInvoice]: t('transactional', ['email', 'app'],
    ['Invoice {{invoice_no}} for group policy {{policy_no}}',
      'Dear {{group_name}} team, invoice {{invoice_no}} for the renewal of group policy {{policy_no}} is ready: {{amount}}, including GST of {{gst}}. Payment is due by {{due}}. The member list and quote are in the HR console.'],
    ['ग्रुप पॉलिसी {{policy_no}} का इनवॉइस {{invoice_no}}',
      'प्रिय {{group_name}} टीम, ग्रुप पॉलिसी {{policy_no}} के रिन्यूअल का इनवॉइस {{invoice_no}} तैयार है: {{amount}}, जिसमें {{gst}} GST शामिल है। भुगतान {{due}} तक करना है। सदस्य सूची और कोटेशन HR कंसोल में हैं।']),

  [TPL.groupEndorsement]: t('transactional', ['email', 'app'],
    ['Endorsement {{request_no}} on group policy {{policy_no}}',
      'Dear {{group_name}} team, your request to {{action}} {{member}} on group policy {{policy_no}} is recorded as {{request_no}}. We will confirm when it is complete.'],
    ['ग्रुप पॉलिसी {{policy_no}} पर एंडोर्समेंट {{request_no}}',
      'प्रिय {{group_name}} टीम, ग्रुप पॉलिसी {{policy_no}} पर {{member}} को {{action_hi}} का आपका अनुरोध {{request_no}} के रूप में दर्ज है। पूरा होने पर हम पुष्टि करेंगे।']),

  [TPL.mandateCreated]: t('transactional', ALL,
    ['Auto-renew set up ({{mandate_ref}})',
      'Hi {{name}}, auto-renew is set up on {{rail}} with a maximum of {{max_amount}} per debit. We will tell you the amount and date at least 24 hours before each debit (next planned: {{next_debit}}). You can pause or cancel it any time in the app, as easily as you set it up.'],
    ['ऑटो-रिन्यू चालू ({{mandate_ref}})',
      'नमस्ते {{name}}, {{rail}} पर ऑटो-रिन्यू चालू हो गया है, हर कटौती की अधिकतम सीमा {{max_amount}}। हर कटौती से कम से कम 24 घंटे पहले हम राशि और तारीख बताएँगे (अगली योजना: {{next_debit}})। आप इसे ऐप में कभी भी उतनी ही आसानी से रोक या रद्द कर सकते हैं जितनी आसानी से चालू किया।']),

  [TPL.mandatePaused]: t('transactional', ALL,
    ['Auto-renew paused ({{mandate_ref}})',
      'Hi {{name}}, auto-renew {{mandate_ref}} is paused. No debit will be taken until you resume it in the app.'],
    ['ऑटो-रिन्यू रोका गया ({{mandate_ref}})',
      'नमस्ते {{name}}, ऑटो-रिन्यू {{mandate_ref}} रोक दिया गया है। जब तक आप ऐप में इसे फिर से चालू नहीं करते, कोई कटौती नहीं होगी।']),

  [TPL.mandateResumed]: t('transactional', ALL,
    ['Auto-renew resumed ({{mandate_ref}})',
      'Hi {{name}}, auto-renew {{mandate_ref}} is active again. Next planned debit: {{next_debit}}, with a notice at least 24 hours before.'],
    ['ऑटो-रिन्यू फिर से चालू ({{mandate_ref}})',
      'नमस्ते {{name}}, ऑटो-रिन्यू {{mandate_ref}} फिर से चालू है। अगली योजनाबद्ध कटौती: {{next_debit}}, कम से कम 24 घंटे पहले सूचना के साथ।']),

  [TPL.mandateCancelled]: t('transactional', ALL,
    ['Auto-renew cancelled ({{mandate_ref}})',
      'Hi {{name}}, auto-renew {{mandate_ref}} is cancelled. No further debits will be taken. You can renew by paying from the app whenever you choose.'],
    ['ऑटो-रिन्यू रद्द ({{mandate_ref}})',
      'नमस्ते {{name}}, ऑटो-रिन्यू {{mandate_ref}} रद्द कर दिया गया है। आगे कोई कटौती नहीं होगी। आप जब चाहें ऐप से भुगतान करके रिन्यू कर सकते हैं।']),

  [TPL.mandatePreDebit]: t('transactional', ALL,
    ['{{amount}} will be debited on {{debit_at}}',
      'Hi {{name}}, as per your auto-renew {{mandate_ref}}, {{amount}} will be debited on {{debit_at}} to renew policy {{policy_no}}. To skip this debit, pause or cancel auto-renew in the app before then.'],
    ['{{debit_at}} को {{amount}} की कटौती होगी',
      'नमस्ते {{name}}, आपके ऑटो-रिन्यू {{mandate_ref}} के अनुसार पॉलिसी {{policy_no}} के रिन्यूअल के लिए {{debit_at}} को {{amount}} की कटौती होगी। यह कटौती न चाहें तो उससे पहले ऐप में ऑटो-रिन्यू रोकें या रद्द करें।']),

  [TPL.mandateApprovalNeeded]: t('transactional', ALL,
    ['Approve the renewal debit for {{policy_no}}',
      'Hi {{name}}, the renewal premium for {{policy_no}} is {{amount}}. Your auto-renew {{mandate_ref}} allows up to {{max_amount}} without extra approval, so we have not debited it. Approve the debit or pay another way: {{link}}'],
    ['{{policy_no}} की रिन्यूअल कटौती को मंज़ूरी दें',
      'नमस्ते {{name}}, {{policy_no}} का रिन्यूअल प्रीमियम {{amount}} है। आपका ऑटो-रिन्यू {{mandate_ref}} बिना अतिरिक्त मंज़ूरी के {{max_amount}} तक की अनुमति देता है, इसलिए हमने कटौती नहीं की। कटौती को मंज़ूरी दें या दूसरे तरीके से भुगतान करें: {{link}}']),

  [TPL.staffReferral]: t('service', STAFF,
    ['Renewal referral {{renewal_no}}', 'Renewal {{renewal_no}} needs underwriting review by {{due}}: {{reasons}}. Renewal cannot be declined because of claims.'],
    ['रिन्यूअल रेफ़रल {{renewal_no}}', 'रिन्यूअल {{renewal_no}} की अंडरराइटिंग समीक्षा {{due}} तक करनी है: {{reasons}}। क्लेम के कारण रिन्यूअल अस्वीकार नहीं किया जा सकता।']),

  [TPL.staffOfferApproval]: t('service', STAFF,
    ['Offer approval needed on {{renewal_no}}', '{{offer}} worth {{value}} ({{percent}} of premium) on {{renewal_no}} is above the discount cap and needs a second approver.'],
    ['{{renewal_no}} पर ऑफ़र की मंज़ूरी चाहिए', '{{renewal_no}} पर {{offer}}, मूल्य {{value}} (प्रीमियम का {{percent}}), छूट की सीमा से ऊपर है और किसी दूसरे व्यक्ति की मंज़ूरी चाहिए।']),

  [TPL.staffIssuanceRetry]: t('service', STAFF,
    ['Issuance failed on {{renewal_no}}', 'Payment {{receipt_no}} succeeded but policy issuance failed on {{renewal_no}}. Retry issuance. Cover is continuous from the payment time.'],
    ['{{renewal_no}} पर पॉलिसी जारी नहीं हुई', '{{renewal_no}} पर भुगतान {{receipt_no}} सफल रहा पर पॉलिसी जारी नहीं हुई। दोबारा जारी करें। कवर भुगतान के समय से जारी है।']),

  [TPL.staffPortOut]: t('service', STAFF,
    ['Port-out request {{request_no}}', 'Renewal {{renewal_no}}: send portability data by {{data_due}} (72-hour clock). Treat as a retention trigger but never delay the data.'],
    ['पोर्ट-आउट अनुरोध {{request_no}}', 'रिन्यूअल {{renewal_no}}: पोर्टेबिलिटी डेटा {{data_due}} तक भेजें (72 घंटे की समय-सीमा)। इसे रिटेंशन का संकेत मानें, पर डेटा में कभी देरी न करें।']),

  [TPL.agentRenewalIssued]: t('service', STAFF,
    ['Renewed: {{renewal_no}}', 'Your customer renewed ({{policy_no}}). Commission accrued: {{commission}}.'],
    ['रिन्यू हुआ: {{renewal_no}}', 'आपके ग्राहक ने रिन्यू किया ({{policy_no}})। अर्जित कमीशन: {{commission}}।']),

  [TPL.agentPaymentHelp]: t('service', STAFF,
    ['Payment failed on {{renewal_no}}', 'A {{amount}} renewal payment failed on {{renewal_no}}. Offer help with another method. You can send a payment link but cannot pay for the customer.'],
    ['{{renewal_no}} पर भुगतान असफल', '{{renewal_no}} पर {{amount}} का रिन्यूअल भुगतान असफल रहा। दूसरे तरीके से मदद करें। आप भुगतान लिंक भेज सकते हैं, पर ग्राहक की ओर से भुगतान नहीं कर सकते।']),
};

/** threshold/renewals (§7, §12.1). The seed publishes this as the live version. */
export const DEFAULT_RENEWAL_THRESHOLDS: RenewalThresholds = {
  highValueThresholdPaise: 50_000 * 100,     // ₹50,000 annual premium
  weeklyContactCap: 3,
  offerBudgetPaise: 5_00_000 * 100,          // ₹5,00,000 a month
  discountCapPercent: 5,                     // above this a second person approves
  seniorCapPercent: 10,                      // §12.1 senior-citizen increase cap
  quoteValidityDays: 30,
  leadUntouchedDays: 5,
  controlGroupPercent: 10,
  renewalWindowDays: 90,                     // T-90
};

/**
 * offer/renewal_offers (O9). `value` means: discount_percent → percent off the pre-tax premium; free_addon → waives
 * the add-on named after FREE_ (value unused); instalments → percent of the instalment charge waived;
 * deductible_option → no money value. `maxPercent` is the filed maximum per offer and is never exceeded.
 */
export const DEFAULT_OFFERS: OfferCatalogue = {
  budgetPaise: 5_00_000 * 100,
  offers: [
    { code: 'LOYALTY5', label: 'Loyalty discount 5%', kind: 'discount_percent', value: 5, maxPercent: 5, eligibility: 'loyal_3y+at_risk', why: 'Three or more years with us and at risk of leaving' },
    { code: 'RETAIN10', label: 'Retention discount 10%', kind: 'discount_percent', value: 10, maxPercent: 10, eligibility: 'high_value_at_risk', why: 'High-value customer at high lapse risk. The offer is above the 5% cap, so a second person approves' },
    { code: 'FREE_RSA', label: 'Roadside assistance at no cost', kind: 'free_addon', value: 0, maxPercent: 3, eligibility: 'claim_this_year', why: 'Claim this year: waives roadside assistance if the customer chooses it' },
    { code: 'EMI_NOCHARGE', label: 'Instalments without the instalment charge', kind: 'instalments', value: 100, maxPercent: 4, eligibility: 'price_sensitive', why: 'Premium rose 10% or more: spread the cost without paying extra' },
    { code: 'DEDUCTIBLE_CHOICE', label: 'Higher-deductible option explained', kind: 'deductible_option', value: 0, maxPercent: 0, eligibility: 'price_sensitive', why: 'Premium increase is the barrier: show the deductible option that lowers the price' },
  ],
};
