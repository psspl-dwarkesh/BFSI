// Renewal and retention engines (requirements §7, §8). Pure functions; see each module for the rules it encodes.

export * from './propensity.ts';
export * from './segment.ts';
export * from './nba.ts';
export * from './quote.ts';
export * from './c2r.ts';
export * from './cadence.ts';
export type {
  Bilingual, PropensityInput, PropensityOutput, SegmentInput, SegmentOutput, NbaAction, NbaInput, NbaOutput, QuoteInput, QuoteLine,
  QuoteOutput, C2RSignal, C2RInput, C2ROutput,
} from './types.ts';
