// Policyholder import (A1 People): the columns of the template, reading a header row in any order and with friendly
// names, checking every row, and working out what approval will do with it. Pure functions with no I/O, so the
// rules are tested directly; the domain module (domain/people.ts) supplies what is already on file.
//
// A row is one policy held by one policyholder. Health rows list the insured members; motor rows describe the
// vehicle. Amounts are typed in rupees and stored as integer paise. Dates may be typed as YYYY-MM-DD, DD-MM-YYYY or
// DD/MM/YYYY, or arrive from Excel as serial numbers.

export const IMPORT_LIMITS = { maxBytes: 512_000, maxRows: 500, maxMembers: 8 } as const;

export type ImportField =
  | 'fullName' | 'mobile' | 'email' | 'dateOfBirth' | 'policyNumber' | 'productCode' | 'line' | 'coverStart' | 'coverEnd'
  | 'sumInsured' | 'annualPremium' | 'members' | 'vehicleRegistration' | 'vehicleMake' | 'vehicleModel' | 'vehicleYear'
  | 'city' | 'language';

export type ImportColumn = { field: ImportField; header: string; need: 'always' | 'health' | 'motor' | 'optional'; aliases: string[]; hint: string; width: number };

export const IMPORT_COLUMNS: ImportColumn[] = [
  { field: 'fullName', header: 'Full name', need: 'always', aliases: ['name', 'policyholder', 'policyholdername', 'customername'], hint: 'As on the policy.', width: 22 },
  { field: 'mobile', header: 'Mobile', need: 'always', aliases: ['mobileno', 'mobilenumber', 'phone', 'phonenumber'], hint: '10 digits. The customer signs in with it.', width: 14 },
  { field: 'email', header: 'Email', need: 'always', aliases: ['emailaddress', 'emailid'], hint: 'Used for the sign-in account.', width: 26 },
  { field: 'dateOfBirth', header: 'Date of birth', need: 'always', aliases: ['dob', 'birthdate'], hint: 'YYYY-MM-DD or DD-MM-YYYY.', width: 14 },
  { field: 'policyNumber', header: 'Policy number', need: 'always', aliases: ['policyno', 'policy'], hint: 'As issued by the core policy system.', width: 15 },
  { field: 'productCode', header: 'Product code', need: 'always', aliases: ['product', 'productname', 'plan'], hint: 'HEALTH-FLEX or MOTOR-SECURE.', width: 15 },
  { field: 'line', header: 'Line', need: 'always', aliases: ['lineofbusiness', 'lob'], hint: 'health or motor.', width: 9 },
  { field: 'coverStart', header: 'Cover start', need: 'always', aliases: ['startdate', 'policystart', 'periodstart', 'coverfrom'], hint: 'First day of the current cover.', width: 13 },
  { field: 'coverEnd', header: 'Cover end', need: 'always', aliases: ['enddate', 'policyend', 'periodend', 'coverto', 'expirydate'], hint: 'Last day of the current cover.', width: 13 },
  { field: 'sumInsured', header: 'Sum insured (₹)', need: 'always', aliases: ['suminsured', 'suminsuredrs', 'suminsuredinr', 'si', 'idv'], hint: 'In rupees. For motor, the IDV.', width: 16 },
  { field: 'annualPremium', header: 'Annual premium (₹)', need: 'optional', aliases: ['premium', 'annualpremium', 'premiumrs'], hint: 'In rupees.', width: 17 },
  { field: 'members', header: 'Members', need: 'optional', aliases: ['insuredmembers', 'insured', 'familymembers'], hint: 'Health only. Name (relation, YYYY-MM-DD); next member. Blank means the policyholder alone.', width: 48 },
  { field: 'vehicleRegistration', header: 'Vehicle registration', need: 'motor', aliases: ['registration', 'registrationnumber', 'regno', 'vehicleregno', 'vehicleno'], hint: 'Motor only. For example MH12AB1234.', width: 18 },
  { field: 'vehicleMake', header: 'Vehicle make', need: 'motor', aliases: ['make'], hint: 'Motor only.', width: 15 },
  { field: 'vehicleModel', header: 'Vehicle model', need: 'motor', aliases: ['model'], hint: 'Motor only.', width: 15 },
  { field: 'vehicleYear', header: 'Vehicle year', need: 'optional', aliases: ['manufactureyear', 'yearofmanufacture', 'year'], hint: 'Motor only. Year of manufacture.', width: 12 },
  { field: 'city', header: 'City', need: 'optional', aliases: ['town'], hint: '', width: 14 },
  { field: 'language', header: 'Language', need: 'optional', aliases: ['preferredlanguage', 'lang'], hint: 'en or hi, for messages. Blank means English.', width: 11 },
];

export type ProductRef = { code: string; line: 'health' | 'motor'; name: string };

export type ImportMember = { name: string; relation: string; dob: string; memberNo?: string; coveredSince?: string; preExisting?: string[] };
export type ImportVehicle = { regNo: string; make: string; model: string; manufactureYear: number | null; cc?: number; use?: 'private' | 'commercial'; idvPaise?: number };

/** Terms only the core policy system knows. Present when it answered for the row. */
export type CoreTerms = {
  status: 'active' | 'grace';
  firstInception: string;
  premiumMode: 'annual' | 'half_yearly' | 'quarterly' | 'monthly';
  addOns: string[];
  cumulativeBonusPaise: number;
  deductiblePaise: number;
  copayPercent: number;
  wordingVersion: string;
  financier: string | null;
};

/** One checked row, normalised: mobile as 10 digits, email in lower case, dates as YYYY-MM-DD, money in paise. */
export type ImportRowData = {
  fullName: string;
  mobile: string;
  email: string;
  dob: string;
  policyNo: string;
  productCode: string;
  productName: string;
  line: 'health' | 'motor';
  coverStart: string;
  coverEnd: string;
  sumInsuredPaise: number;
  premiumPaise: number;
  members: ImportMember[];
  vehicle: ImportVehicle | null;
  city: string | null;
  language: 'en' | 'hi';
  /** From the core policy system when it was asked and answered; null when the file's values are used. */
  coreTerms: CoreTerms | null;
};

/** `label` is the name and policy number as typed, so a row that cannot be imported still says whose it is. */
export type CheckedRow = { rowNo: number; label: { name: string; policyNo: string }; data: ImportRowData | null; errors: string[]; warnings: string[] };

// ---------------------------------------------------------------- headers

const squash = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');

export type HeaderMap = { index: Partial<Record<ImportField, number>>; missing: ImportColumn[]; unknown: string[]; repeated: string[] };

/** Which column holds which field. Names are matched without case, spaces or punctuation. */
export function mapHeader(cells: string[]): HeaderMap {
  const index: Partial<Record<ImportField, number>> = {};
  const unknown: string[] = [];
  const repeated: string[] = [];
  cells.forEach((raw, i) => {
    const key = squash(raw);
    if (!key) return;
    const col = IMPORT_COLUMNS.find((c) => squash(c.header) === key || squash(c.field) === key || c.aliases.includes(key));
    if (!col) { unknown.push(raw); return; }
    if (index[col.field] !== undefined) { repeated.push(raw); return; }
    index[col.field] = i;
  });
  const missing = IMPORT_COLUMNS.filter((c) => c.need === 'always' && index[c.field] === undefined);
  return { index, missing, unknown, repeated };
}

// ---------------------------------------------------------------- values

const ISO = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
const DMY = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/;

function validDay(y: number, m: number, d: number): string | null {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

/** A calendar day as YYYY-MM-DD, or null. Accepts ISO, Indian day-first and Excel serial numbers. */
export function readDay(raw: string): string | null {
  const v = raw.trim().replace(/\s+00:00(:00)?$/, '').replace(/T00:00(:00(\.000)?)?Z?$/, '');
  let m = ISO.exec(v);
  if (m) return validDay(Number(m[1]), Number(m[2]), Number(m[3]));
  m = DMY.exec(v);
  if (m) return validDay(Number(m[3]), Number(m[2]), Number(m[1]));
  if (/^\d{4,5}(\.0+)?$/.test(v)) {
    // Excel's 1900 date system: day 1 is 1 January 1900, with the 1900 leap-year quirk, so count from 30 Dec 1899.
    const serial = Number(v);
    if (serial < 1 || serial > 80_000) return null;
    return new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000).toISOString().slice(0, 10);
  }
  return null;
}

/** Ten-digit Indian mobile, or null. Accepts +91, 0091 and a leading 0, with spaces or dashes. */
export function readMobile(raw: string): string | null {
  let d = raw.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 13 && d.startsWith('091')) d = d.slice(3);
  else if (d.length === 14 && d.startsWith('0091')) d = d.slice(4);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

export function readEmail(raw: string): string | null {
  const v = raw.trim().toLowerCase();
  return v.length <= 254 && /^[^\s@,;<>"]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(v) ? v : null;
}

/** Whole rupees (with Indian or western grouping, optional ₹, Rs or paise decimals) as paise, or null. */
export function readRupees(raw: string): number | null {
  const v = raw.trim().replace(/^(₹|rs\.?|inr)\s*/i, '').replace(/[,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return null;
  const paise = Math.round(Number(v) * 100);
  return Number.isSafeInteger(paise) ? paise : null;
}

const RELATIONS: Record<string, string> = {
  self: 'self', spouse: 'spouse', wife: 'spouse', husband: 'spouse', son: 'son', daughter: 'daughter', child: 'child',
  father: 'father', mother: 'mother', fatherinlaw: 'father_in_law', motherinlaw: 'mother_in_law', brother: 'brother', sister: 'sister',
};

/** "Asha Kulkarni (self, 1984-03-12); Rohan Kulkarni (spouse, 1982-11-02)" → members, plus a message per bad entry. */
export function readMembers(raw: string): { members: ImportMember[]; problems: string[] } {
  const members: ImportMember[] = [];
  const problems: string[] = [];
  const parts = raw.split(/[;\n]+/).map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    const m = /^(.+?)\s*\(\s*([^,()]+?)\s*,\s*([^()]+?)\s*\)$/.exec(part);
    if (!m) { problems.push(`Member "${part}" should read Name (relation, YYYY-MM-DD).`); continue; }
    const relation = RELATIONS[squash(m[2])];
    const dob = readDay(m[3]);
    if (!relation) { problems.push(`Member "${m[1]}" has an unknown relation "${m[2]}". Use self, spouse, son, daughter, father or mother.`); continue; }
    if (!dob) { problems.push(`Member "${m[1]}" has a date of birth that is not a date.`); continue; }
    members.push({ name: m[1].replace(/\s+/g, ' '), relation, dob });
  }
  return { members, problems };
}

/** Indian registration (MH12AB1234) or Bharat series (22BH1234AB), without spaces or dashes; or null. */
export function readRegistration(raw: string): string | null {
  const v = raw.toUpperCase().replace(/[\s.-]/g, '');
  return /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$/.test(v) || /^\d{2}BH\d{4}[A-Z]{1,2}$/.test(v) ? v : null;
}

const NAME = /^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u;

function addYears(day: string, years: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y + years, m - 1, d)).toISOString().slice(0, 10);
}

/** Policy numbers in the downloadable template. A row that still carries one is the example, not a customer. */
export const TEMPLATE_POLICY_NUMBERS = new Set(['ABHP-91001', 'ABHP-91002', 'ABMP-91003']);

/**
 * Checks one data row and returns it normalised, with every problem found (not just the first). `today` is the
 * IST calendar day; the import is for cover that is in force today.
 */
export function checkRow(rowNo: number, cells: string[], header: HeaderMap, ctx: { today: string; products: ProductRef[] }): CheckedRow {
  const get = (f: ImportField) => {
    const i = header.index[f];
    return i === undefined ? '' : String(cells[i] ?? '').trim();
  };
  const errors: string[] = [];
  const warnings: string[] = [];

  const fullName = get('fullName').replace(/\s+/g, ' ');
  if (!fullName) errors.push('Full name is missing.');
  else if (fullName.length < 2 || fullName.length > 120 || !NAME.test(fullName)) errors.push('Full name should be letters and spaces only.');

  const mobileRaw = get('mobile');
  const mobile = readMobile(mobileRaw);
  if (!mobileRaw) errors.push('Mobile is missing.');
  else if (!mobile) errors.push('Mobile should be a 10-digit Indian number starting with 6, 7, 8 or 9.');

  const emailRaw = get('email');
  const email = readEmail(emailRaw);
  if (!emailRaw) errors.push('Email is missing. The sign-in account needs one.');
  else if (!email) errors.push('Email is not a valid address.');

  const dobRaw = get('dateOfBirth');
  const dob = readDay(dobRaw);
  if (!dobRaw) errors.push('Date of birth is missing.');
  else if (!dob) errors.push('Date of birth is not a date. Use YYYY-MM-DD or DD-MM-YYYY.');
  else if (dob > addYears(ctx.today, -18)) errors.push('The policyholder must be at least 18 years old.');
  else if (dob < addYears(ctx.today, -110)) errors.push('Date of birth is more than 110 years ago. Check it.');

  const policyNo = get('policyNumber').toUpperCase().replace(/\s+/g, '');
  if (!policyNo) errors.push('Policy number is missing.');
  else if (!/^[A-Z0-9][A-Z0-9/-]{3,29}$/.test(policyNo)) errors.push('Policy number should be 4 to 30 letters, digits, dashes or slashes.');
  else if (TEMPLATE_POLICY_NUMBERS.has(policyNo)) errors.push('This is the example row from the template. Delete it or replace it with a policyholder\'s details.');

  const lineRaw = squash(get('line'));
  const line = lineRaw === 'health' ? 'health' : lineRaw === 'motor' ? 'motor' : null;
  if (!lineRaw) errors.push('Line is missing. Use health or motor.');
  else if (!line) errors.push('Line should be health or motor.');

  const productRaw = get('productCode');
  const product = ctx.products.find((p) => squash(p.code) === squash(productRaw) || squash(p.name) === squash(productRaw));
  if (!productRaw) errors.push('Product code is missing.');
  else if (!product) errors.push(`Product "${productRaw}" is not one we sell. Use ${ctx.products.map((p) => p.code).join(' or ')}.`);
  else if (line && product.line !== line) errors.push(`Product ${product.code} is a ${product.line} product, but the line says ${line}.`);

  const startRaw = get('coverStart');
  const endRaw = get('coverEnd');
  const coverStart = readDay(startRaw);
  const coverEnd = readDay(endRaw);
  if (!startRaw) errors.push('Cover start is missing.');
  else if (!coverStart) errors.push('Cover start is not a date.');
  if (!endRaw) errors.push('Cover end is missing.');
  else if (!coverEnd) errors.push('Cover end is not a date.');
  if (coverStart && coverEnd) {
    if (coverEnd <= coverStart) errors.push('Cover end must be after cover start.');
    else if (coverEnd > addYears(coverStart, 3)) errors.push('Cover runs for more than 3 years. Check the dates.');
    else if (coverEnd < ctx.today) errors.push(`Cover ended on ${coverEnd}. Only policies in force today can be imported.`);
    else if (coverStart > ctx.today) errors.push(`Cover starts on ${coverStart}. Import it once the cover has started.`);
  }

  const siRaw = get('sumInsured');
  const sumInsuredPaise = readRupees(siRaw);
  if (!siRaw) errors.push('Sum insured is missing.');
  else if (sumInsuredPaise === null || sumInsuredPaise <= 0) errors.push('Sum insured should be an amount in rupees, for example 500000.');
  else if (sumInsuredPaise > 10_00_00_000_00) errors.push('Sum insured is above ₹10 crore. Check the amount.');

  const premiumRaw = get('annualPremium');
  const premiumPaise = premiumRaw ? readRupees(premiumRaw) : 0;
  if (premiumRaw && premiumPaise === null) errors.push('Annual premium should be an amount in rupees.');
  if (!premiumRaw) warnings.push('No annual premium given. Renewal quotes will start from the product rates.');

  let members: ImportMember[] = [];
  const membersRaw = get('members');
  if (line === 'health') {
    if (membersRaw) {
      const read = readMembers(membersRaw);
      errors.push(...read.problems);
      members = read.members;
      if (members.length > IMPORT_LIMITS.maxMembers) errors.push(`A policy can list at most ${IMPORT_LIMITS.maxMembers} members.`);
      if (members.filter((m) => m.relation === 'self').length > 1) errors.push('Only one member can be "self".');
      for (const m of members) if (m.dob > ctx.today) errors.push(`Member "${m.name}" has a date of birth in the future.`);
    } else if (fullName && dob) {
      members = [{ name: fullName, relation: 'self', dob }];
    }
  } else if (line === 'motor' && membersRaw) {
    warnings.push('Members are only for health policies. They will be left out.');
  }

  let vehicle: ImportVehicle | null = null;
  if (line === 'motor') {
    const regRaw = get('vehicleRegistration');
    const regNo = readRegistration(regRaw);
    const make = get('vehicleMake');
    const model = get('vehicleModel');
    const yearRaw = get('vehicleYear');
    const year = yearRaw ? Number(yearRaw) : null;
    if (!regRaw) errors.push('Vehicle registration is missing.');
    else if (!regNo) errors.push('Vehicle registration is not in the usual form, for example MH12AB1234.');
    if (!make) errors.push('Vehicle make is missing.');
    if (!model) errors.push('Vehicle model is missing.');
    const thisYear = Number(ctx.today.slice(0, 4));
    if (yearRaw && (!Number.isInteger(year) || year! < 1980 || year! > thisYear + 1)) errors.push('Vehicle year should be the year of manufacture, for example 2022.');
    if (regNo && make && model) vehicle = { regNo, make: make.slice(0, 60), model: model.slice(0, 60), manufactureYear: year && Number.isInteger(year) ? year : null };
  } else if (line === 'health' && (get('vehicleRegistration') || get('vehicleMake'))) {
    warnings.push('Vehicle details are only for motor policies. They will be left out.');
  }

  const city = get('city').slice(0, 60) || null;
  const langRaw = squash(get('language'));
  const language: 'en' | 'hi' = ['hi', 'hindi'].includes(langRaw) || get('language') === 'हिन्दी' || get('language') === 'हिंदी' ? 'hi' : 'en';
  if (langRaw && !['en', 'english', 'hi', 'hindi'].includes(langRaw) && language === 'en') warnings.push('Language not recognised. Messages will be in English.');

  const label = { name: fullName.slice(0, 120), policyNo: policyNo.slice(0, 30) };
  if (errors.length || !mobile || !email || !dob || !line || !product || !coverStart || !coverEnd || !sumInsuredPaise) {
    return { rowNo, label, data: null, errors, warnings };
  }
  return {
    rowNo,
    label,
    errors,
    warnings,
    data: {
      fullName, mobile, email, dob, policyNo, productCode: product.code, productName: product.name, line, coverStart, coverEnd,
      sumInsuredPaise, premiumPaise: premiumPaise ?? 0, members, vehicle, city, language, coreTerms: null,
    },
  };
}

// ---------------------------------------------------------------- the core policy system (rule 9)

/** The parts of the core system's answer the import uses (adapters/core-policy.ts CorePolicy). */
export type CoreAnswer = {
  policyNo: string;
  status: string;
  periodStart: string;
  periodEnd: string;
  firstInception: string;
  premiumMode: CoreTerms['premiumMode'];
  sumInsuredPaise: number;
  cumulativeBonusPaise: number;
  addOns: string[];
  deductiblePaise: number;
  copayPercent: number;
  wordingVersion: string;
  members: Array<{ memberNo: string; name: string; dob: string; coveredSince: string; preExisting: string[]; active: boolean }>;
  vehicle?: { regNo: string; make: string; model: string; cc: number; use: 'private' | 'commercial'; manufactureYear: number; idvPaise: number } | null;
  financier?: string | null;
};

export type CoreDifference = { field: string; file: string; core: string };

const rupeesText = (paise: number) => `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;

/**
 * The row with the core system's values in place of the file's (the core system is the system of record), every
 * difference between the two, and errors when the core system says the policy is not in force.
 */
export function reconcileWithCore(data: ImportRowData, core: CoreAnswer, today: string): { data: ImportRowData; errors: string[]; differences: CoreDifference[] } {
  const errors: string[] = [];
  const differences: CoreDifference[] = [];
  const note = (field: string, file: string, coreValue: string) => { if (file !== coreValue) differences.push({ field, file, core: coreValue }); };
  if (core.status !== 'active' && core.status !== 'grace') {
    errors.push(`The core policy system shows this policy as ${core.status.replace(/_/g, ' ')}. Only policies in force can be imported.`);
  }
  note('Cover start', data.coverStart, core.periodStart);
  note('Cover end', data.coverEnd, core.periodEnd);
  if (core.periodEnd < today) errors.push(`The core policy system shows the cover ended on ${core.periodEnd}.`);
  note('Sum insured', rupeesText(data.sumInsuredPaise), rupeesText(core.sumInsuredPaise));

  let members = data.members;
  if (data.line === 'health' && core.members.length) {
    const active = core.members.filter((m) => m.active);
    const key = (m: { name: string; dob: string }) => `${m.name.trim().toLowerCase()}|${m.dob}`;
    note('Members', data.members.map(key).sort().join('; '), active.map(key).sort().join('; '));
    members = active.map((m) => {
      const fromFile = data.members.find((f) => f.name.trim().toLowerCase() === m.name.trim().toLowerCase());
      return { name: m.name, relation: fromFile?.relation ?? 'other', dob: m.dob, memberNo: m.memberNo, coveredSince: m.coveredSince, preExisting: m.preExisting };
    });
    if (!members.length) errors.push('The core policy system lists no active members on this policy.');
  }

  let vehicle = data.vehicle;
  if (data.line === 'motor' && core.vehicle) {
    note('Vehicle registration', data.vehicle?.regNo ?? '', core.vehicle.regNo.toUpperCase().replace(/[\s.-]/g, ''));
    vehicle = {
      regNo: core.vehicle.regNo.toUpperCase().replace(/[\s.-]/g, ''), make: core.vehicle.make, model: core.vehicle.model,
      manufactureYear: core.vehicle.manufactureYear, cc: core.vehicle.cc, use: core.vehicle.use, idvPaise: core.vehicle.idvPaise,
    };
  }

  return {
    errors,
    differences,
    data: {
      ...data,
      coverStart: core.periodStart,
      coverEnd: core.periodEnd,
      sumInsuredPaise: core.sumInsuredPaise,
      members,
      vehicle,
      coreTerms: errors.length ? null : {
        status: core.status as CoreTerms['status'], firstInception: core.firstInception, premiumMode: core.premiumMode, addOns: core.addOns,
        cumulativeBonusPaise: core.cumulativeBonusPaise, deductiblePaise: core.deductiblePaise, copayPercent: core.copayPercent,
        wordingVersion: core.wordingVersion, financier: core.financier ?? null,
      },
    },
  };
}

/**
 * Rows that disagree with each other: a policy number listed twice, or one mobile or email given with different
 * details. The same person on several rows (one per policy) is fine.
 */
export function checkWithinFile(rows: CheckedRow[]): void {
  const byPolicy = new Map<string, number>();
  const byMobile = new Map<string, CheckedRow>();
  const byEmail = new Map<string, CheckedRow>();
  for (const row of rows) {
    const d = row.data;
    if (!d) continue;
    const problems: string[] = [];
    const firstPolicy = byPolicy.get(d.policyNo);
    if (firstPolicy !== undefined) problems.push(`Policy ${d.policyNo} is already on row ${firstPolicy}.`);
    else byPolicy.set(d.policyNo, row.rowNo);
    const sameMobile = byMobile.get(d.mobile);
    if (sameMobile?.data && (sameMobile.data.email !== d.email || sameMobile.data.dob !== d.dob)) {
      problems.push(`Mobile is also on row ${sameMobile.rowNo} with a different email or date of birth.`);
    } else if (!sameMobile) byMobile.set(d.mobile, row);
    const sameEmail = byEmail.get(d.email);
    if (sameEmail?.data && sameEmail.data.mobile !== d.mobile) problems.push(`Email is also on row ${sameEmail.rowNo} with a different mobile.`);
    else if (!sameEmail) byEmail.set(d.email, row);
    if (problems.length) { row.errors.push(...problems); row.data = null; }
  }
}

// ---------------------------------------------------------------- the plan: what approval will do

/** What is already on file for the rows, looked up by the domain in a few set-based queries. */
export type OnFile = {
  policies: Array<{ policyNo: string; partyId: string; partyNo: string }>;
  parties: Array<{ id: string; partyNo: string; name: string; dob: string | null; mobile: string | null; email: string | null }>;
  /** Every insure user whose email is one of the rows' emails, any kind. */
  usersByEmail: Array<{ id: string; email: string; kind: string; partyId: string | null }>;
  /** Customer users whose sign-in mobile is one of the rows' mobiles. */
  customerUsersByMobile: Array<{ id: string; mobile: string; partyId: string | null }>;
  /** Customer users of the matched parties. */
  customerUsersByParty: Array<{ id: string; partyId: string; email: string }>;
  /** Sign-in identities (auth.users) with one of the rows' emails, and whether this portal created them. */
  authEmails: Array<{ email: string; mine: boolean }>;
};

export type RowPlan = {
  customer: 'new' | 'existing';
  partyId: string | null;
  partyNo: string | null;
  /** For a new customer listed on an earlier row: that row. */
  sameAsRow: number | null;
  account: 'new' | 'existing';
  /** The account email: the row's, or the one already on file. */
  accountEmail: string;
  policy: 'new' | 'on_file';
};

export type PlannedRow = { rowNo: number; data: ImportRowData; errors: string[]; warnings: string[]; plan: RowPlan | null };

/** Matches checked rows against what is on file. Rows that cannot be imported get errors and no plan. */
export function planRows(rows: Array<{ rowNo: number; data: ImportRowData }>, onFile: OnFile): PlannedRow[] {
  const policyOf = new Map(onFile.policies.map((p) => [p.policyNo, p]));
  const firstNew = new Map<string, number>(); // mobile → first row creating that customer
  const out: PlannedRow[] = [];
  for (const { rowNo, data } of rows) {
    const errors: string[] = [];
    const warnings: string[] = [];
    const byMobile = onFile.parties.filter((p) => p.mobile === data.mobile);
    const byEmail = onFile.parties.filter((p) => p.email === data.email);
    let party: OnFile['parties'][number] | null = null;
    if (byMobile.length > 1) errors.push('More than one customer on file has this mobile. Resolve that in the core system first.');
    else if (byMobile.length === 1 && byEmail.length && byEmail.some((p) => p.id !== byMobile[0].id)) {
      errors.push(`The mobile matches ${byMobile[0].partyNo} but the email matches another customer.`);
    } else if (byMobile.length === 1) party = byMobile[0];
    else if (byEmail.length > 1) errors.push('More than one customer on file has this email.');
    else if (byEmail.length === 1) party = byEmail[0];
    if (party && party.dob && party.dob !== data.dob) {
      errors.push(`The ${party.mobile === data.mobile ? 'mobile' : 'email'} matches ${party.partyNo}, but the date of birth on file is different.`);
      party = null;
    }

    const policy = policyOf.get(data.policyNo);
    let policyPlan: RowPlan['policy'] = 'new';
    if (policy) {
      if (party && policy.partyId === party.id) policyPlan = 'on_file';
      else errors.push(`Policy ${data.policyNo} is already on file for another customer (${policy.partyNo}).`);
    }

    let account: RowPlan['account'] = 'new';
    let accountEmail = data.email;
    if (party) {
      const user = onFile.customerUsersByParty.find((u) => u.partyId === party!.id);
      if (user) { account = 'existing'; accountEmail = user.email; }
      if (party.email && party.email !== data.email) warnings.push(`The email on file for ${party.partyNo} is kept.`);
      if (party.mobile && party.mobile !== data.mobile) warnings.push(`The mobile on file for ${party.partyNo} is kept. They sign in with that one.`);
      if (!user && party.email) accountEmail = party.email;
    }
    if (account === 'new') {
      const emailUser = onFile.usersByEmail.find((u) => u.email === accountEmail && (!party || u.partyId !== party.id));
      if (emailUser) errors.push('This email is already used by another account on the portal.');
      else if (onFile.authEmails.some((a) => a.email === accountEmail)) errors.push('This email already has a sign-in identity that the portal did not create.');
      const mobileUser = onFile.customerUsersByMobile.find((u) => u.mobile === data.mobile && (!party || u.partyId !== party.id));
      if (mobileUser) errors.push('Another customer account already signs in with this mobile.');
    }

    let sameAsRow: number | null = null;
    if (!party && !errors.length) {
      const first = firstNew.get(data.mobile);
      if (first !== undefined) { sameAsRow = first; account = 'existing'; }
      else firstNew.set(data.mobile, rowNo);
    }
    if (policyPlan === 'on_file') warnings.push(`Policy ${data.policyNo} is already on file for this customer. It will not be added again.`);

    out.push({
      rowNo, data, errors, warnings,
      plan: errors.length ? null : {
        customer: party ? 'existing' : 'new', partyId: party?.id ?? null, partyNo: party?.partyNo ?? null,
        sameAsRow, account, accountEmail, policy: policyPlan,
      },
    });
  }
  return out;
}

/** One line a person can read for the plan of a row. */
export function describePlan(plan: RowPlan): string {
  const who = plan.customer === 'existing'
    ? `Existing customer ${plan.partyNo}`
    : plan.sameAsRow ? `Same new customer as row ${plan.sameAsRow}` : 'New customer';
  const account = plan.account === 'existing' ? 'account already set up' : 'new sign-in account and welcome message';
  const policy = plan.policy === 'on_file' ? 'policy already on file' : 'policy added';
  return `${who}: ${policy}, ${account}.`;
}

// ---------------------------------------------------------------- the downloadable template

/** Header plus three example rows. Names and numbers are made up; the emails use the reserved example.com domain. */
export function templateRows(): string[][] {
  return [
    IMPORT_COLUMNS.map((c) => c.header),
    ['Asha Kulkarni', '9000000101', 'asha.kulkarni@example.com', '1984-03-12', 'ABHP-91001', 'HEALTH-FLEX', 'health', '2026-04-01', '2027-03-31', '500000', '18500',
      'Asha Kulkarni (self, 1984-03-12); Rohan Kulkarni (spouse, 1982-11-02); Isha Kulkarni (daughter, 2012-06-25)', '', '', '', '', 'Pune', 'en'],
    ['Mohan Lal Verma', '9000000102', 'mohan.verma@example.com', '1961-08-30', 'ABHP-91002', 'HEALTH-FLEX', 'health', '2026-07-15', '2027-07-14', '300000', '24800',
      '', '', '', '', '', 'Lucknow', 'hi'],
    ['Farhan Qureshi', '9000000103', 'farhan.qureshi@example.com', '1990-01-19', 'ABMP-91003', 'MOTOR-SECURE', 'motor', '2026-09-01', '2027-08-31', '520000', '9800',
      '', 'MH12ZZ0001', 'Maruti Suzuki', 'Baleno', '2022', 'Pune', 'en'],
  ];
}
