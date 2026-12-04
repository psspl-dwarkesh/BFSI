// Reason codes for every line reduction and adjustment on a settlement sheet (requirements §6.9, §6.10, §6.13).
// Contractual codes follow from the policy wording and are computed by the engines.
// Discretionary codes need a person (medical officer, assessor or surveyor) and are never applied by automation.
// Clause references are prototype placeholders for the demo insurer's wording.

import type { Locale } from '../core/money.ts';
import type { ReasonCode } from './types.ts';

function code(
  value: string,
  kind: ReasonCode['kind'],
  label: string,
  clause: string,
  en: string,
  hi: string,
): ReasonCode {
  return { code: value, kind, label, clause, plain: { en, hi } };
}

export const REASON_CODES: Record<string, ReasonCode> = {
  // ---------------------------------------------------------------- contractual: health
  NON_PAYABLE_ITEM: code(
    'NON_PAYABLE_ITEM', 'contractual', 'Non-payable item',
    'Policy wording §7.1 (Non-payable items, IRDAI List I)',
    'This item is on the regulator\'s list of things health insurance does not pay for, such as toiletries or an admission kit.',
    'यह सामान नियामक (IRDAI) की उस सूची में है जिसका भुगतान स्वास्थ्य बीमा में नहीं होता, जैसे निजी उपयोग का सामान या भर्ती किट।',
  ),
  ROOM_RENT_EXCESS: code(
    'ROOM_RENT_EXCESS', 'contractual', 'Room rent above eligible limit',
    'Policy wording §4.2 (Room rent)',
    'Your plan pays room rent up to a daily limit. We paid the room up to that limit; the extra per day is yours to pay.',
    'आपकी पॉलिसी में कमरे का किराया एक तय दैनिक सीमा तक मिलता है। हमने उस सीमा तक भुगतान किया है; प्रतिदिन का अतिरिक्त किराया आपको देना होगा।',
  ),
  ROOM_RENT_PROPORTIONATE: code(
    'ROOM_RENT_PROPORTIONATE', 'contractual', 'Proportionate deduction for room category',
    'Policy wording §4.3 (Proportionate deduction)',
    'Your room cost more than your plan allows, so charges linked to the room, such as doctor, nursing and operation theatre fees, are paid in the same ratio. Medicines, implants and tests are paid in full.',
    'आपका कमरा पॉलिसी की सीमा से महँगा था, इसलिए कमरे से जुड़े खर्च, जैसे डॉक्टर, नर्सिंग और ऑपरेशन थिएटर की फ़ीस, उसी अनुपात में दिए गए हैं। दवाइयाँ, इम्प्लांट और जाँचें पूरी दी जाती हैं।',
  ),
  ICU_EXCESS: code(
    'ICU_EXCESS', 'contractual', 'ICU charges above eligible limit',
    'Policy wording §4.2 (ICU charges)',
    'Your plan pays ICU charges up to a daily limit. We paid up to that limit.',
    'आपकी पॉलिसी में आईसीयू का खर्च एक तय दैनिक सीमा तक मिलता है। हमने उस सीमा तक भुगतान किया है।',
  ),
  SUB_LIMIT: code(
    'SUB_LIMIT', 'contractual', 'Sub-limit for this treatment',
    'Policy wording §4.5 (Sub-limits)',
    'Your plan has a fixed upper limit for this treatment. We paid up to that limit.',
    'आपकी पॉलिसी में इस इलाज के लिए एक तय अधिकतम सीमा है। हमने उस सीमा तक भुगतान किया है।',
  ),
  CO_PAY: code(
    'CO_PAY', 'contractual', 'Co-payment',
    'Policy wording §5.1 (Co-payment)',
    'Your plan asks you to share a fixed percentage of every approved claim. This is your share.',
    'आपकी पॉलिसी के अनुसार हर स्वीकृत क्लेम का एक तय प्रतिशत आपको खुद देना होता है। यह आपका हिस्सा है।',
  ),
  DEDUCTIBLE: code(
    'DEDUCTIBLE', 'contractual', 'Deductible',
    'Policy wording §5.2 (Deductible)',
    'The first part of each claim, up to the deductible in your policy schedule, is paid by you.',
    'हर क्लेम का शुरुआती हिस्सा, आपकी पॉलिसी अनुसूची में लिखी कटौती (डिडक्टिबल) तक, आप खुद देते हैं।',
  ),
  SUM_INSURED_EXHAUSTED: code(
    'SUM_INSURED_EXHAUSTED', 'contractual', 'Sum insured exhausted',
    'Policy schedule (Sum insured and cumulative bonus)',
    'We paid up to the cover left in your policy. The amount above it is not covered by this policy.',
    'आपकी पॉलिसी में जितना कवर बचा था, हमने उतना भुगतान किया है। उससे ऊपर की राशि इस पॉलिसी में कवर नहीं है।',
  ),
  PACKAGE_RATE_CAP: code(
    'PACKAGE_RATE_CAP', 'contractual', 'Agreed package rate',
    'Policy wording §4.6 (Package rates) and network hospital agreement',
    'This procedure has a fixed package price agreed with network hospitals. We paid up to that price.',
    'इस इलाज के लिए नेटवर्क अस्पतालों के साथ एक तय पैकेज दर है। हमने उस दर तक भुगतान किया है।',
  ),
  CONSUMABLES_NOT_COVERED: code(
    'CONSUMABLES_NOT_COVERED', 'contractual', 'Consumables not covered',
    'Policy wording §7.2 (Consumables, covered only with the Consumables add-on)',
    'Consumable items such as gloves, syringes, nuts, bolts and oils are paid only with the Consumables add-on. Your policy does not have it.',
    'दस्ताने, सिरिंज, नट-बोल्ट और तेल जैसी खपत वाली चीज़ों का भुगतान केवल कंज़्यूमेबल्स ऐड-ऑन होने पर होता है। आपकी पॉलिसी में यह ऐड-ऑन नहीं है।',
  ),

  // ---------------------------------------------------------------- contractual: motor
  DEPRECIATION_PARTS: code(
    'DEPRECIATION_PARTS', 'contractual', 'Depreciation on replaced parts',
    'Motor policy wording, India Motor Tariff GR 8 (Depreciation for parts)',
    'Replaced parts are paid after a deduction for wear, set by the part\'s material and your vehicle\'s age. A Zero Depreciation add-on removes this deduction.',
    'बदले गए पुर्ज़ों पर घिसाई की कटौती (मूल्यह्रास) होती है, जो पुर्ज़े के मटीरियल और गाड़ी की उम्र पर निर्भर है। ज़ीरो डेप्रिसिएशन ऐड-ऑन होने पर यह कटौती नहीं होती।',
  ),
  DEPRECIATION_PAINT: code(
    'DEPRECIATION_PAINT', 'contractual', 'Depreciation on paint material',
    'Motor policy wording, India Motor Tariff GR 8 (Painting)',
    'Half of the paint material cost is deducted for wear. Material is taken as a quarter of the paint bill, so 12.5% of the paint line is deducted.',
    'पेंट के सामान की आधी कीमत घिसाई के रूप में काटी जाती है। पेंट के बिल का एक-चौथाई हिस्सा सामान माना जाता है, इसलिए पेंट की राशि का 12.5% काटा जाता है।',
  ),
  COMPULSORY_DEDUCTIBLE: code(
    'COMPULSORY_DEDUCTIBLE', 'contractual', 'Compulsory deductible',
    'Motor policy wording, India Motor Tariff GR 40 (Compulsory deductible)',
    'Every own-damage claim has a fixed amount that you pay, set by your vehicle\'s engine size.',
    'अपनी गाड़ी के नुकसान वाले हर क्लेम में एक तय राशि आपको देनी होती है, जो गाड़ी की इंजन क्षमता से तय होती है।',
  ),
  VOLUNTARY_DEDUCTIBLE: code(
    'VOLUNTARY_DEDUCTIBLE', 'contractual', 'Voluntary deductible',
    'Motor policy schedule (Voluntary deductible)',
    'You chose to pay this part of each claim yourself in return for a lower premium.',
    'कम प्रीमियम के बदले आपने हर क्लेम का यह हिस्सा खुद देने का विकल्प चुना था।',
  ),
  SALVAGE: code(
    'SALVAGE', 'contractual', 'Salvage value',
    'Motor policy wording §5.4 (Salvage)',
    'The damaged parts or vehicle that you keep still have some value. That value is deducted from the payment.',
    'जो क्षतिग्रस्त पुर्ज़े या गाड़ी आपके पास रहती है, उसकी अब भी कुछ कीमत है। वह कीमत भुगतान से घटाई जाती है।',
  ),
  BETTERMENT: code(
    'BETTERMENT', 'contractual', 'Betterment',
    'Motor policy wording §5.5 (Betterment)',
    'The repair left the vehicle better than it was before the loss, for example with an upgraded part. The cost of the upgrade is yours.',
    'मरम्मत से गाड़ी नुकसान से पहले की हालत से बेहतर हो गई, जैसे कोई बेहतर पुर्ज़ा लगा। उस सुधार का खर्च आपको देना होगा।',
  ),

  // ---------------------------------------------------------------- discretionary: need a person's decision
  NOT_MEDICALLY_NECESSARY: code(
    'NOT_MEDICALLY_NECESSARY', 'discretionary', 'Not medically necessary',
    'Policy wording §2 (Definition: medically necessary treatment)',
    'Our medical officer found that this item was not needed to treat the illness. You can dispute this deduction.',
    'हमारे मेडिकल ऑफ़िसर के अनुसार यह चीज़ इस बीमारी के इलाज के लिए ज़रूरी नहीं थी। आप इस कटौती पर आपत्ति दर्ज कर सकते हैं।',
  ),
  EXCESSIVE_VS_BENCHMARK: code(
    'EXCESSIVE_VS_BENCHMARK', 'discretionary', 'Above reasonable cost',
    'Policy wording §2 (Definition: reasonable and customary charges)',
    'This charge is higher than the usual cost of the same service in your city and hospital category. We paid the usual cost.',
    'यह शुल्क आपके शहर में उसी श्रेणी के अस्पतालों में इसी सेवा की सामान्य कीमत से ज़्यादा है। हमने सामान्य कीमत का भुगतान किया है।',
  ),
  UNRELATED_TO_DIAGNOSIS: code(
    'UNRELATED_TO_DIAGNOSIS', 'discretionary', 'Unrelated to the diagnosis',
    'Policy wording §3.1 (In-patient treatment for the illness claimed)',
    'This item is not related to the illness or injury that was treated.',
    'यह चीज़ उस बीमारी या चोट से जुड़ी नहीं है जिसका इलाज हुआ था।',
  ),
  DAMAGE_NOT_RELATED_TO_LOSS: code(
    'DAMAGE_NOT_RELATED_TO_LOSS', 'discretionary', 'Damage not from this incident',
    'Motor policy Section I (Loss or damage caused by the reported event)',
    'The surveyor found that this damage was not caused by the incident you reported.',
    'सर्वेयर के अनुसार यह नुकसान आपकी बताई गई घटना से नहीं हुआ है।',
  ),
  OLD_DAMAGE: code(
    'OLD_DAMAGE', 'discretionary', 'Old or earlier damage',
    'Motor policy Section I (Damage present before the incident)',
    'This damage was already there before the incident. It shows in the earlier inspection or claim photos.',
    'यह नुकसान घटना से पहले से मौजूद था। यह पिछली जाँच या पिछले क्लेम की तस्वीरों में दिखता है।',
  ),
  NON_APPROVED_GARAGE_RATE: code(
    'NON_APPROVED_GARAGE_RATE', 'discretionary', 'Above agreed garage rate',
    'Network garage rate card',
    'The garage charged more than the agreed rate for this work. We paid the agreed rate.',
    'गैराज ने इस काम के लिए तय दर से ज़्यादा शुल्क लिया। हमने तय दर का भुगतान किया है।',
  ),
};

/** The reason code record; throws for an unknown code because that is a programming error, not a data error. */
export function getReason(value: string): ReasonCode {
  const reason = REASON_CODES[value];
  if (!reason) throw new Error(`Unknown reason code: ${value}`);
  return reason;
}

/** Plain customer text for a reason code in the requested language. */
export function reasonText(value: string, locale: Locale = 'en'): string {
  const reason = REASON_CODES[value];
  if (!reason) {
    return locale === 'hi' ? 'इस कटौती का कारण अभी उपलब्ध नहीं है। कृपया हमसे संपर्क करें।' : 'The reason for this deduction is not available. Please contact us.';
  }
  return reason.plain[locale];
}
