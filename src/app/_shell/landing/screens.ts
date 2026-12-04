// The portal screens shown on the welcome page (ring + cards), and the claim tour stops.
// Each link opens the sign-in page for the right portal, with the profile that can use the screen
// and the screen as the destination after sign-in.

export type Copy = { en: string; hi: string };
type PortalKey = 'c' | 'p' | 'ops' | 'admin';

export function signInHref(portal: PortalKey, as: string, next: string): string {
  return `/sign-in?portal=${portal}&as=${encodeURIComponent(as)}&next=${encodeURIComponent(next)}`;
}

export const SCREENS: Array<{ n: string; title: Copy; desc: Copy; portal: Copy; href: string }> = [
  {
    n: '01', title: { en: 'Start a claim', hi: 'क्लेम शुरू करें' },
    desc: { en: 'File a health or motor claim and upload the documents.', hi: 'हेल्थ या मोटर क्लेम दर्ज करें और दस्तावेज़ अपलोड करें।' },
    portal: { en: 'Customer', hi: 'ग्राहक' }, href: signInHref('c', 'cust-clean', '/c/claims/new'),
  },
  {
    n: '02', title: { en: 'Pre-authorisation', hi: 'प्री-ऑथराइज़ेशन' },
    desc: { en: 'Hospitals request cashless approval from the desk.', hi: 'अस्पताल डेस्क से कैशलेस मंज़ूरी माँगते हैं।' },
    portal: { en: 'Partner', hi: 'पार्टनर' }, href: signInHref('p', 'partner-hospital', '/p/preauth'),
  },
  {
    n: '03', title: { en: 'Claims queue', hi: 'क्लेम कतार' },
    desc: { en: 'Every open claim, sorted by the time left on its promise.', hi: 'हर खुला क्लेम, वादे के बचे समय के क्रम में।' },
    portal: { en: 'Operations', hi: 'ऑपरेशंस' }, href: signInHref('ops', 'ops-processor', '/ops/claims'),
  },
  {
    n: '04', title: { en: 'Medical review', hi: 'मेडिकल समीक्षा' },
    desc: { en: 'Medical officers answer the clinical questions on a claim.', hi: 'मेडिकल ऑफिसर क्लेम के चिकित्सा प्रश्नों पर निर्णय लेते हैं।' },
    portal: { en: 'Operations', hi: 'ऑपरेशंस' }, href: signInHref('ops', 'ops-medical', '/ops/medical'),
  },
  {
    n: '05', title: { en: 'Approvals', hi: 'मंज़ूरियाँ' },
    desc: { en: 'Managers and committees sign off above a processor’s limit.', hi: 'प्रोसेसर की सीमा से ऊपर मैनेजर और समिति मंज़ूरी देते हैं।' },
    portal: { en: 'Operations', hi: 'ऑपरेशंस' }, href: signInHref('ops', 'ops-manager', '/ops/approvals'),
  },
  {
    n: '06', title: { en: 'Payments', hi: 'भुगतान' },
    desc: { en: 'Verify the payee, release the payout and record the reference.', hi: 'प्राप्तकर्ता जाँचें, भुगतान जारी करें और रेफ़रेंस दर्ज करें।' },
    portal: { en: 'Operations', hi: 'ऑपरेशंस' }, href: signInHref('ops', 'ops-finance', '/ops/payments'),
  },
  {
    n: '07', title: { en: 'Renewals', hi: 'रिन्यूअल' },
    desc: { en: 'Renewal risk, retention offers and premium changes.', hi: 'रिन्यूअल जोखिम, रिटेंशन ऑफ़र और प्रीमियम में बदलाव।' },
    portal: { en: 'Operations', hi: 'ऑपरेशंस' }, href: signInHref('ops', 'ops-renewal', '/ops/renewals'),
  },
  {
    n: '08', title: { en: 'Rules and audit', hi: 'नियम और ऑडिट' },
    desc: { en: 'Versioned rules, approvals and a sealed audit trail.', hi: 'वर्ज़न वाले नियम, मंज़ूरी और सील ऑडिट ट्रेल।' },
    portal: { en: 'Admin', hi: 'एडमिन' }, href: signInHref('admin', 'admin-rules', '/admin/rules'),
  },
];
