// Messages for buying a new policy. The seed loads these as live config items (kind `template`); the sales services
// refer to them only through SALES_TPL, so tests can check that every key exists in English and Hindi.
// Copy rules: facts and dates, no urgency, never ask for card numbers or codes, say what happens next.

import type { MessageTemplate } from '../../config.ts';

export const SALES_TPL = {
  referred: 'sales.proposal_referred',
  accepted: 'sales.proposal_accepted',
  declined: 'sales.proposal_declined',
  paymentFailed: 'sales.payment_failed',
  paymentReceived: 'sales.payment_received',
  policyIssued: 'sales.policy_issued',
  issuanceDelayed: 'sales.issuance_delayed',
  staffReferral: 'staff.proposal_referral',
  staffIssuanceRetry: 'staff.proposal_issuance_retry',
} as const;

export type SalesTemplateKey = (typeof SALES_TPL)[keyof typeof SALES_TPL];

const ALL: MessageTemplate['channels'] = ['whatsapp', 'sms', 'email', 'app'];
const STAFF: MessageTemplate['channels'] = ['app'];

function t(category: MessageTemplate['category'], channels: MessageTemplate['channels'], en: [string, string], hi: [string, string]): MessageTemplate {
  return { category, channels, compliance: 'approved', en: { subject: en[0], body: en[1] }, hi: { subject: hi[0], body: hi[1] } };
}

export const SALES_TEMPLATES: Record<SalesTemplateKey, MessageTemplate> = {
  [SALES_TPL.referred]: t('transactional', ALL,
    ['Your application {{proposal_no}} is with our underwriter',
      'Hi {{name}}, thank you for applying for {{plan}}. Because of what you told us, an underwriter will review application {{proposal_no}} by {{due}}. You do not need to do anything now and you have not paid anything. We will message you with the outcome: {{link}}'],
    ['आपका आवेदन {{proposal_no}} हमारे अंडरराइटर के पास है',
      'नमस्ते {{name}}, {{plan}} के लिए आवेदन करने का धन्यवाद। आपकी दी गई जानकारी के कारण एक अंडरराइटर {{due}} तक आवेदन {{proposal_no}} की समीक्षा करेंगे। अभी आपको कुछ नहीं करना है और आपने कोई भुगतान नहीं किया है। नतीजे की जानकारी हम संदेश से देंगे: {{link}}']),

  [SALES_TPL.accepted]: t('transactional', ALL,
    ['Your application {{proposal_no}} is approved',
      'Hi {{name}}, our underwriter has reviewed application {{proposal_no}} for {{plan}}. Your premium is {{premium}}. {{terms}} Review and pay: {{link}}'],
    ['आपका आवेदन {{proposal_no}} मंज़ूर हो गया है',
      'नमस्ते {{name}}, हमारे अंडरराइटर ने {{plan}} के लिए आवेदन {{proposal_no}} की समीक्षा कर ली है। आपका प्रीमियम {{premium}} है। {{terms_hi}} देखें और भुगतान करें: {{link}}']),

  [SALES_TPL.declined]: t('transactional', ALL,
    ['About your application {{proposal_no}}',
      'Dear {{name}}, we cannot offer {{plan}} on application {{proposal_no}}. Reason: {{reason}}. You have not paid anything. You can ask us to look again by raising a complaint with our grievance officer, then Bima Bharosa or the Insurance Ombudsman: {{link}}'],
    ['आपके आवेदन {{proposal_no}} के बारे में',
      'प्रिय {{name}}, हम आवेदन {{proposal_no}} पर {{plan}} नहीं दे सकते। कारण: {{reason}}। आपने कोई भुगतान नहीं किया है। आप हमारे शिकायत अधिकारी, फिर बीमा भरोसा या बीमा लोकपाल से शिकायत करके दोबारा विचार का अनुरोध कर सकते हैं: {{link}}']),

  [SALES_TPL.paymentFailed]: t('transactional', ALL,
    ['Payment for application {{proposal_no}} did not go through',
      'Hi {{name}}, your payment of {{amount}} for {{plan}} did not go through ({{reason}}). No premium was collected. If your bank shows a debit, it is reversed automatically. Try again or choose another method: {{link}}'],
    ['आवेदन {{proposal_no}} का भुगतान पूरा नहीं हुआ',
      'नमस्ते {{name}}, {{plan}} के लिए आपका {{amount}} का भुगतान पूरा नहीं हुआ ({{reason}})। कोई प्रीमियम नहीं लिया गया। अगर बैंक में राशि कटी दिखे, तो वह अपने-आप वापस आ जाएगी। फिर से कोशिश करें या दूसरा तरीका चुनें: {{link}}']),

  [SALES_TPL.paymentReceived]: t('transactional', ALL,
    ['Payment received for application {{proposal_no}}',
      'Hi {{name}}, we received {{amount}} for {{plan}}. Receipt {{receipt_no}}. Your policy is being issued.'],
    ['आवेदन {{proposal_no}} का भुगतान मिला',
      'नमस्ते {{name}}, {{plan}} के लिए {{amount}} प्राप्त हुए। रसीद {{receipt_no}}। आपकी पॉलिसी जारी की जा रही है।']),

  [SALES_TPL.policyIssued]: t('transactional', ALL,
    ['Welcome: your policy {{policy_no}}',
      'Hi {{name}}, your {{plan}} policy {{policy_no}} is issued. Cover from {{period}}, premium {{premium}}. Your {{documents}} are ready in the app: {{link}}.{{free_look}}'],
    ['स्वागत है: आपकी पॉलिसी {{policy_no}}',
      'नमस्ते {{name}}, आपकी {{plan}} पॉलिसी {{policy_no}} जारी हो गई है। कवर {{period}}, प्रीमियम {{premium}}। आपके {{documents_hi}} ऐप में तैयार हैं: {{link}}।{{free_look_hi}}']),

  [SALES_TPL.issuanceDelayed]: t('transactional', ALL,
    ['Your payment is safe',
      'Hi {{name}}, your payment of {{amount}} (receipt {{receipt_no}}) is received. Your policy document is taking longer than usual. You do not need to do anything. We will tell you as soon as it is ready.'],
    ['आपका भुगतान सुरक्षित है',
      'नमस्ते {{name}}, आपका {{amount}} का भुगतान (रसीद {{receipt_no}}) मिल गया है। पॉलिसी का दस्तावेज़ बनने में सामान्य से ज़्यादा समय लग रहा है। आपको कुछ नहीं करना है। तैयार होते ही हम आपको बताएँगे।']),

  [SALES_TPL.staffReferral]: t('service', STAFF,
    ['New business referral {{proposal_no}}', 'Application {{proposal_no}} for {{plan}} needs an underwriting decision by {{due}}: {{reasons}}. The rules never decline: accept, accept with a loading, or decline with a written reason.'],
    ['नए बिज़नेस का रेफ़रल {{proposal_no}}', '{{plan}} के आवेदन {{proposal_no}} पर {{due}} तक अंडरराइटिंग निर्णय चाहिए: {{reasons}}। नियम कभी अस्वीकार नहीं करते: स्वीकार करें, लोडिंग के साथ स्वीकार करें, या लिखित कारण के साथ अस्वीकार करें।']),

  [SALES_TPL.staffIssuanceRetry]: t('service', STAFF,
    ['Issuance failed on {{proposal_no}}', 'Payment {{receipt_no}} succeeded but the policy for application {{proposal_no}} was not issued. Retry issuance.'],
    ['{{proposal_no}} पर पॉलिसी जारी नहीं हुई', 'आवेदन {{proposal_no}} पर भुगतान {{receipt_no}} सफल रहा पर पॉलिसी जारी नहीं हुई। दोबारा जारी करें।']),
};
