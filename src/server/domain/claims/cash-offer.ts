// Motor cash settlement offer (§6.8): for small, clean own-damage claims the customer may take a fixed amount from
// the advisory estimate, repair anywhere and be paid to their bank. Pure state rules shared by the domain command,
// the customer card and the staff view. The offer itself lives at claims.draft_data.cashOffer.

export type CashOffer = { amountPaise: number; validUntil: string; basis: string; offeredAt?: string };
export type Bi = { en: string; hi: string };

export type CashOfferKind = 'none' | 'open' | 'waiting_documents' | 'accepted' | 'declined' | 'expired' | 'ineligible' | 'closed';
export type CashOfferState = { kind: CashOfferKind; offer: CashOffer | null; reason: Bi | null; canAccept: boolean; canDecline: boolean };

/** Claim statuses in which the offer can still be taken up. */
export const CASH_OFFER_STATUSES = ['registered', 'documents_pending', 'under_validation', 'under_assessment'] as const;
const REPAIR_STARTED = ['authorised', 'in_repair', 'ready', 'delivered'];

export function readCashOffer(draft: Record<string, unknown> | null | undefined): CashOffer | null {
  const o = draft?.cashOffer as Partial<CashOffer> | undefined;
  if (!o || typeof o.amountPaise !== 'number' || typeof o.validUntil !== 'string') return null;
  return { amountPaise: o.amountPaise, validUntil: o.validUntil, basis: String(o.basis ?? ''), offeredAt: o.offeredAt };
}

export function cashOfferState(input: {
  draft: Record<string, unknown>; status: string; fraudBand: string | null; repairStage: string | null; now: Date; missingDocuments: number;
}): CashOfferState {
  const { draft } = input;
  const offer = readCashOffer(draft);
  const no = (kind: CashOfferKind, reason: Bi | null): CashOfferState => ({ kind, offer, reason, canAccept: false, canDecline: false });
  if (draft.cashAccepted) return no('accepted', { en: 'You accepted the cash settlement. Repair your vehicle anywhere. We pay the amount to your bank account.', hi: 'आपने नकद निपटान स्वीकार किया। वाहन कहीं भी ठीक कराएँ। राशि आपके बैंक खाते में भेजी जाएगी।' });
  if (!offer) {
    const inel = draft.cashOfferIneligible as { reason?: Bi } | undefined;
    return inel?.reason ? no('ineligible', inel.reason) : no('none', null);
  }
  if (draft.cashDeclined) return no('declined', { en: 'You chose the network garage route. Your claim continues as usual.', hi: 'आपने नेटवर्क गैराज वाला तरीका चुना। आपका क्लेम सामान्य तरीके से आगे बढ़ेगा।' });
  if (Date.parse(offer.validUntil) < input.now.getTime()) return no('expired', { en: 'This offer has expired. Your claim continues on the normal route.', hi: 'यह ऑफ़र समाप्त हो गया है। आपका क्लेम सामान्य तरीके से आगे बढ़ेगा।' });
  if (!(CASH_OFFER_STATUSES as readonly string[]).includes(input.status)) return no('closed', { en: 'This claim is past the point where the offer applies.', hi: 'यह क्लेम उस चरण से आगे निकल चुका है जहाँ यह ऑफ़र लागू होता है।' });
  if (input.repairStage && REPAIR_STARTED.includes(input.repairStage)) return no('closed', { en: 'A garage repair is already authorised on this claim, so the cash option no longer applies.', hi: 'इस क्लेम पर गैराज की मरम्मत पहले ही मंज़ूर हो चुकी है, इसलिए नकद विकल्प अब लागू नहीं होता।' });
  if ((input.fraudBand ?? 'low') !== 'low') return no('ineligible', { en: 'Our team needs to review this claim first, so the cash option is not available.', hi: 'हमारी टीम को पहले इस क्लेम की जाँच करनी है, इसलिए नकद विकल्प उपलब्ध नहीं है।' });
  if (input.missingDocuments > 0) {
    return { kind: 'waiting_documents', offer, canAccept: false, canDecline: true,
      reason: { en: 'You can accept once we have the documents still needed for this claim.', hi: 'इस क्लेम के बाकी दस्तावेज़ मिलने के बाद आप इसे स्वीकार कर सकते हैं।' } };
  }
  return { kind: 'open', offer, reason: null, canAccept: true, canDecline: true };
}

/** Why the estimate did not lead to an offer, in plain words. Null when it qualifies. */
export function cashOfferIneligibility(input: { estimatePaise: number; capPaise: number; anySevere: boolean; fraudBand: string | null; netPayablePaise?: number; paused?: boolean }): Bi | null {
  if (input.paused) return { en: 'Instant cash settlement is paused for now. A network garage will assess the damage.', hi: 'तुरंत नकद निपटान अभी रुका हुआ है। नेटवर्क गैराज नुकसान का आकलन करेगा।' };
  if (input.anySevere) return { en: 'You marked severe damage, so a garage inspection is needed. No instant cash option.', hi: 'आपने गंभीर नुकसान चुना है, इसलिए गैराज में जाँच ज़रूरी है। तुरंत नकद विकल्प नहीं है।' };
  if (input.estimatePaise > input.capPaise) return { en: 'The estimated repair is above the limit for an instant cash settlement. A network garage will assess it.', hi: 'अनुमानित मरम्मत खर्च तुरंत नकद निपटान की सीमा से ज़्यादा है। नेटवर्क गैराज इसका आकलन करेगा।' };
  if ((input.fraudBand ?? 'low') !== 'low') return { en: 'Our team needs to review this claim first, so the cash option is not available.', hi: 'हमारी टीम को पहले इस क्लेम की जाँच करनी है, इसलिए नकद विकल्प उपलब्ध नहीं है।' };
  if (input.netPayablePaise !== undefined && input.netPayablePaise <= 0) return { en: 'After the policy deductible nothing would be payable in cash.', hi: 'पॉलिसी की कटौती के बाद नकद में कुछ देय नहीं बनता।' };
  return null;
}
