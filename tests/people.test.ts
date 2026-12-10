// Bringing people into the portal (A1): the spreadsheet readers (.xlsx without dependencies, CSV), the row checks
// for the policyholder import, matching against what is on file, the core policy system check, the role ladder,
// maker-checker, and the database guards on import batches (in an in-memory Postgres).
// Run: node --test tests/people.test.ts

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

import { readXlsx, writeXlsx, writeZip, SpreadsheetError } from '../src/server/import/xlsx.ts';
import { parseCsv, readSpreadsheet, writeCsv } from '../src/server/import/spreadsheet.ts';
import {
  IMPORT_COLUMNS, checkRow, checkWithinFile, describePlan, mapHeader, planRows, readDay, readEmail, readMembers, readMobile,
  readRegistration, readRupees, reconcileWithCore, templateRows,
  type CheckedRow, type CoreAnswer, type ImportRowData, type OnFile, type ProductRef,
} from '../src/server/import/policyholders.ts';
import {
  ADDS, ROLE_LEVEL, accountKindFor, assertCanPropose, assertRoleFitsAccount, authorityCap, proposableRoles,
} from '../src/server/domain/role-ladder.ts';
import { checkRowsWithCore } from '../src/server/domain/people.ts';
import { DEFAULT_AUTHORITY_MATRIX } from '../src/server/domain/claims/checklists.ts';
import { assertMakerChecker } from '../src/server/policy.ts';
import { ADMIN_ROLES, OPS_ROLES, ROLE_LABELS, type Role, type UserActor } from '../src/server/core/types.ts';

const TODAY = '2026-12-10';
const PRODUCTS: ProductRef[] = [
  { code: 'HEALTH-FLEX', line: 'health', name: 'Abhaya Health Flex' },
  { code: 'MOTOR-SECURE', line: 'motor', name: 'Abhaya Motor Secure' },
];
const enc = (s: string) => new TextEncoder().encode(s);

// ---------------------------------------------------------------- spreadsheets

describe('xlsx reader', () => {
  it('reads back the workbook it writes, template included', () => {
    const rows = templateRows();
    const book = writeXlsx(rows, { sheetName: 'Policyholders', columnWidths: IMPORT_COLUMNS.map((c) => c.width) });
    const read = readSpreadsheet(new Uint8Array(book));
    assert.equal(read.format, 'xlsx');
    assert.equal(read.rows.length, rows.length);
    read.rows.forEach((r, i) => {
      assert.equal(r.rowNo, i + 1);
      // Trailing empty cells are not kept.
      const expected = [...rows[i]];
      while (expected.length && expected[expected.length - 1] === '') expected.pop();
      assert.deepEqual(r.cells, expected);
    });
  });

  it('reads shared strings, numbers, dates as serials, gaps between cells and namespace prefixes, from the first sheet', () => {
    const files = [
      { name: '[Content_Types].xml', data: '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>' },
      { name: 'xl/workbook.xml', data: '<x:workbook xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><x:sheets><x:sheet name="People" sheetId="1" r:id="rId7"/><x:sheet name="Other" sheetId="2" r:id="rId8"/></x:sheets></x:workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', data: '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId8" Target="worksheets/sheet1.xml"/><Relationship Id="rId7" Target="/xl/worksheets/sheet2.xml"/></Relationships>' },
      { name: 'xl/sharedStrings.xml', data: '<x:sst xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><x:si><x:t>Full name</x:t></x:si><x:si><x:r><x:t>Sum insured </x:t></x:r><x:r><x:t>(₹)</x:t></x:r></x:si><x:si><x:t>Ravi &amp; Sons</x:t><x:rPh><x:t>ignored</x:t></x:rPh></x:si></x:sst>' },
      { name: 'xl/worksheets/sheet1.xml', data: '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>wrong sheet</t></is></c></row></sheetData></worksheet>' },
      {
        name: 'xl/worksheets/sheet2.xml',
        data: '<x:worksheet xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><x:sheetData>'
          + '<x:row r="1"><x:c r="A1" t="s"><x:v>0</x:v></x:c><x:c r="C1" t="s"><x:v>1</x:v></x:c></x:row>'
          + '<x:row r="3"><x:c r="A3" t="s"><x:v>2</x:v></x:c><x:c r="B3"><x:v>45748</x:v></x:c><x:c r="C3"><x:v>500000</x:v></x:c><x:c r="D3" t="b"><x:v>1</x:v></x:c><x:c r="E3" t="str"><x:f>A3</x:f><x:v>calc</x:v></x:c></x:row>'
          + '<x:row r="4"><x:c r="A4"><x:v>1.5E-3</x:v></x:c></x:row>'
          + '</x:sheetData></x:worksheet>',
      },
    ];
    const rows = readXlsx(new Uint8Array(writeZip(files)));
    assert.deepEqual(rows[0], { rowNo: 1, cells: ['Full name', '', 'Sum insured (₹)'] });
    assert.equal(rows[1].rowNo, 3);
    assert.equal(rows[1].cells[0], 'Ravi & Sons');
    assert.equal(readDay(rows[1].cells[1]), '2025-04-01');
    assert.equal(rows[1].cells[2], '500000');
    assert.equal(rows[1].cells[3], 'TRUE');
    assert.equal(rows[1].cells[4], 'calc');
    assert.equal(rows[2].cells[0], '0.0015');
  });

  it('refuses files that are not workbooks or are too long', () => {
    assert.throws(() => readSpreadsheet(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0])), /older Excel file/);
    assert.throws(() => readSpreadsheet(enc('%PDF-1.7 ...')), /PDF/);
    assert.throws(() => readSpreadsheet(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3])), SpreadsheetError);
    assert.throws(() => readSpreadsheet(new Uint8Array(0)), /empty/);
    const many = writeXlsx(Array.from({ length: 12 }, (_, i) => [`row ${i}`]));
    assert.throws(() => readSpreadsheet(new Uint8Array(many), { maxRows: 10 }), /more than 10 rows/);
    // A zip without a workbook inside.
    assert.throws(() => readXlsx(new Uint8Array(writeZip([{ name: 'readme.txt', data: 'hello' }]))), SpreadsheetError);
  });
});

describe('csv reader', () => {
  it('reads quotes, doubled quotes, line breaks in quotes, blank lines and a byte order mark', () => {
    const text = '﻿Full name,Members,City\r\n"Kulkarni, Asha","Asha (self, 1984-03-12);\nRohan (spouse, 1982-11-02)",Pune\r\n\r\n  Mohan  ,"He said ""hi""",\n';
    const rows = readSpreadsheet(enc(text)).rows;
    assert.equal(rows.length, 3);
    assert.deepEqual(rows[0].cells, ['Full name', 'Members', 'City']);
    assert.deepEqual(rows[1].cells, ['Kulkarni, Asha', 'Asha (self, 1984-03-12);\nRohan (spouse, 1982-11-02)', 'Pune']);
    assert.equal(rows[2].rowNo, 4, 'numbered like rows in Excel: a line break inside quotes stays in one row');
    assert.deepEqual(rows[2].cells, ['Mohan', 'He said "hi"']);
  });

  it('reads semicolon and tab separated files, and UTF-16 with a byte order mark', () => {
    assert.deepEqual(parseCsv('a;b;c\n1;2,5;3\n')[1].cells, ['1', '2,5', '3']);
    assert.deepEqual(parseCsv('a\tb\n1\t2\n')[1].cells, ['1', '2']);
    const utf16 = new Uint8Array([0xff, 0xfe, ...Array.from(Buffer.from('नाम,City\n', 'utf16le'))]);
    assert.deepEqual(readSpreadsheet(utf16).rows[0].cells, ['नाम', 'City']);
  });

  it('refuses an unclosed quote and too many rows', () => {
    assert.throws(() => parseCsv('a,b\n"open,1\n'), /never closed/);
    assert.throws(() => parseCsv('h\n1\n2\n3\n', { maxRows: 2 }), /more than 2 rows/);
  });

  it('writes a CSV that reads back the same', () => {
    const rows = templateRows();
    const back = readSpreadsheet(enc(writeCsv(rows))).rows;
    assert.equal(back.length, rows.length);
    back.forEach((r, i) => {
      const expected = [...rows[i]];
      while (expected.length && expected[expected.length - 1] === '') expected.pop();
      assert.deepEqual(r.cells, expected);
    });
  });
});

// ---------------------------------------------------------------- values and rows

describe('reading values', () => {
  it('reads days in ISO, Indian and Excel serial form, and refuses impossible ones', () => {
    assert.equal(readDay('2026-04-01'), '2026-04-01');
    assert.equal(readDay('1-4-2026'), '2026-04-01');
    assert.equal(readDay('01/04/2026'), '2026-04-01');
    assert.equal(readDay('46113'), '2026-04-01');
    assert.equal(readDay('2026-04-01T00:00:00.000Z'), '2026-04-01');
    assert.equal(readDay('2026-02-30'), null);
    assert.equal(readDay('April 1'), null);
  });

  it('reads mobiles, emails, rupees and registrations', () => {
    assert.equal(readMobile('+91 98765 43210'), '9876543210');
    assert.equal(readMobile('09876543210'), '9876543210');
    assert.equal(readMobile('0091-9876543210'), '9876543210');
    assert.equal(readMobile('5876543210'), null);
    assert.equal(readMobile('98765'), null);
    assert.equal(readEmail(' Asha.K@Example.COM '), 'asha.k@example.com');
    assert.equal(readEmail('asha@'), null);
    assert.equal(readEmail('a b@example.com'), null);
    assert.equal(readRupees('₹5,00,000'), 50_000_000);
    assert.equal(readRupees('Rs. 18500.50'), 1_850_050);
    assert.equal(readRupees('5 lakh'), null);
    assert.equal(readRegistration('mh-12 ab 1234'), 'MH12AB1234');
    assert.equal(readRegistration('22 BH 1234 AB'), '22BH1234AB');
    assert.equal(readRegistration('HELLO'), null);
  });

  it('reads members and names each bad entry', () => {
    const ok = readMembers('Asha Kulkarni (self, 1984-03-12); Rohan Kulkarni (Husband, 02-11-1982)');
    assert.deepEqual(ok.problems, []);
    assert.deepEqual(ok.members.map((m) => [m.relation, m.dob]), [['self', '1984-03-12'], ['spouse', '1982-11-02']]);
    const bad = readMembers('Asha; Rohan (cousin, 1982-11-02); Isha (daughter, someday)');
    assert.equal(bad.members.length, 0);
    assert.equal(bad.problems.length, 3);
  });
});

const HEADER = templateRows()[0];
const header = mapHeader(HEADER);
const row = (over: Partial<Record<string, string>> = {}) => {
  const base: Record<string, string> = {
    'Full name': 'Neha Joshi', Mobile: '9822001122', Email: 'neha.joshi@example.com', 'Date of birth': '1990-05-17',
    'Policy number': 'ABHP-70001', 'Product code': 'HEALTH-FLEX', Line: 'health', 'Cover start': '2026-06-01', 'Cover end': '2027-05-31',
    'Sum insured (₹)': '500000', 'Annual premium (₹)': '14000', Members: '', 'Vehicle registration': '', 'Vehicle make': '', 'Vehicle model': '',
    'Vehicle year': '', City: 'Nagpur', Language: 'hi',
  };
  const merged = { ...base, ...over };
  return HEADER.map((h) => merged[h] ?? '');
};
const check = (over: Partial<Record<string, string>> = {}, rowNo = 2) => checkRow(rowNo, row(over), header, { today: TODAY, products: PRODUCTS });

describe('header and row checks', () => {
  it('maps headers in any order and case, and lists missing, unknown and repeated columns', () => {
    const h = mapHeader(['MOBILE NO', 'name', 'Policy No', 'Notes', 'Name']);
    assert.equal(h.index.mobile, 0);
    assert.equal(h.index.fullName, 1);
    assert.equal(h.index.policyNumber, 2);
    assert.deepEqual(h.unknown, ['Notes']);
    assert.deepEqual(h.repeated, ['Name']);
    assert.ok(h.missing.some((c) => c.field === 'email'));
    assert.deepEqual(mapHeader(HEADER).missing, []);
  });

  it('normalises a good health row and puts the policyholder in as self when no members are listed', () => {
    const r = check({ Mobile: '+91 98220 01122', Email: 'Neha.Joshi@Example.com', 'Date of birth': '17-05-1990', 'Sum insured (₹)': '₹5,00,000' });
    assert.deepEqual(r.errors, []);
    assert.equal(r.data?.mobile, '9822001122');
    assert.equal(r.data?.email, 'neha.joshi@example.com');
    assert.equal(r.data?.dob, '1990-05-17');
    assert.equal(r.data?.sumInsuredPaise, 50_000_000);
    assert.equal(r.data?.premiumPaise, 1_400_000);
    assert.equal(r.data?.language, 'hi');
    assert.deepEqual(r.data?.members, [{ name: 'Neha Joshi', relation: 'self', dob: '1990-05-17' }]);
    assert.equal(r.data?.productName, 'Abhaya Health Flex');
  });

  it('lists every problem on a bad row, not just the first', () => {
    const r = check({ 'Full name': '', Mobile: '12345', Email: 'nope', 'Date of birth': '2015-01-01', 'Cover end': '2026-01-01', 'Sum insured (₹)': 'five lakh', Line: 'life' });
    assert.equal(r.data, null);
    assert.ok(r.errors.length >= 6, r.errors.join(' | '));
    assert.ok(r.errors.some((e) => /Mobile should be/.test(e)));
    assert.ok(r.errors.some((e) => /at least 18/.test(e)));
    assert.ok(r.errors.some((e) => /Line should be/.test(e)));
    assert.equal(r.label.policyNo, 'ABHP-70001');
  });

  it('only takes cover in force today, and refuses the template example rows', () => {
    assert.match(check({ 'Cover start': '2025-01-01', 'Cover end': '2025-12-31' }).errors.join(), /Only policies in force today/);
    assert.match(check({ 'Cover start': '2027-01-01', 'Cover end': '2027-12-31' }).errors.join(), /once the cover has started/);
    assert.match(check({ 'Policy number': 'ABHP-91001' }).errors.join(), /example row/);
  });

  it('checks product against line, and vehicle details on motor rows', () => {
    assert.match(check({ Line: 'motor' }).errors.join(), /health product/);
    const motor = check({ 'Product code': 'MOTOR-SECURE', Line: 'motor', 'Vehicle registration': 'MH 12 ZZ 0042', 'Vehicle make': 'Tata', 'Vehicle model': 'Nexon', 'Vehicle year': '2021' });
    assert.deepEqual(motor.errors, []);
    assert.deepEqual(motor.data?.vehicle, { regNo: 'MH12ZZ0042', make: 'Tata', model: 'Nexon', manufactureYear: 2021 });
    assert.deepEqual(motor.data?.members, []);
    const noCar = check({ 'Product code': 'MOTOR-SECURE', Line: 'motor' });
    assert.ok(noCar.errors.some((e) => /registration is missing/.test(e)));
  });

  it('finds rows that disagree within the file', () => {
    const rows: CheckedRow[] = [
      check({}, 2),
      check({ 'Policy number': 'ABHP-70001' }, 3),
      check({ 'Policy number': 'ABMP-70002', 'Product code': 'MOTOR-SECURE', Line: 'motor', 'Vehicle registration': 'MH12AB1234', 'Vehicle make': 'Tata', 'Vehicle model': 'Nexon' }, 4),
      check({ 'Policy number': 'ABHP-70003', Email: 'someone.else@example.com' }, 5),
    ];
    checkWithinFile(rows);
    assert.equal(rows[0].data?.policyNo, 'ABHP-70001');
    assert.match(rows[1].errors.join(), /already on row 2/);
    assert.ok(rows[2].data, 'the same person with a second policy is fine');
    assert.match(rows[3].errors.join(), /different email or date of birth/);
  });
});

// ---------------------------------------------------------------- matching what is on file

const data = (over: Partial<ImportRowData> = {}): ImportRowData => ({ ...check().data!, ...over });
const EMPTY: OnFile = { policies: [], parties: [], usersByEmail: [], customerUsersByMobile: [], customerUsersByParty: [], authEmails: [] };

describe('planning rows against what is on file', () => {
  it('creates a new customer once, even across several rows', () => {
    const plans = planRows([{ rowNo: 2, data: data() }, { rowNo: 3, data: data({ policyNo: 'ABHP-70009' }) }], EMPTY);
    assert.equal(plans[0].plan?.customer, 'new');
    assert.equal(plans[0].plan?.account, 'new');
    assert.equal(plans[1].plan?.sameAsRow, 2);
    assert.equal(plans[1].plan?.account, 'existing');
    assert.match(describePlan(plans[1].plan!), /Same new customer as row 2/);
  });

  it('matches an existing customer by mobile, keeps their email, and leaves a policy on file alone', () => {
    const onFile: OnFile = {
      ...EMPTY,
      parties: [{ id: 'p1', partyNo: 'CUST-10001', name: 'Neha Joshi', dob: '1990-05-17', mobile: '9822001122', email: 'neha.old@example.com' }],
      policies: [{ policyNo: 'ABHP-70001', partyId: 'p1', partyNo: 'CUST-10001' }],
      customerUsersByParty: [{ id: 'u1', partyId: 'p1', email: 'neha.old@example.com' }],
    };
    const [p] = planRows([{ rowNo: 2, data: data() }], onFile);
    assert.deepEqual(p.errors, []);
    assert.equal(p.plan?.customer, 'existing');
    assert.equal(p.plan?.partyNo, 'CUST-10001');
    assert.equal(p.plan?.account, 'existing');
    assert.equal(p.plan?.accountEmail, 'neha.old@example.com');
    assert.equal(p.plan?.policy, 'on_file');
    assert.ok(p.warnings.some((w) => /email on file/.test(w)));
  });

  it('refuses ambiguous or clashing matches', () => {
    const twoByMobile: OnFile = { ...EMPTY, parties: [
      { id: 'p1', partyNo: 'CUST-1', name: 'A', dob: null, mobile: '9822001122', email: null },
      { id: 'p2', partyNo: 'CUST-2', name: 'B', dob: null, mobile: '9822001122', email: null },
    ] };
    assert.match(planRows([{ rowNo: 2, data: data() }], twoByMobile)[0].errors.join(), /More than one customer/);

    const otherDob: OnFile = { ...EMPTY, parties: [{ id: 'p1', partyNo: 'CUST-1', name: 'N', dob: '1970-01-01', mobile: '9822001122', email: null }] };
    assert.match(planRows([{ rowNo: 2, data: data() }], otherDob)[0].errors.join(), /date of birth on file is different/);

    const policyElsewhere: OnFile = { ...EMPTY, policies: [{ policyNo: 'ABHP-70001', partyId: 'p9', partyNo: 'CUST-9' }] };
    assert.match(planRows([{ rowNo: 2, data: data() }], policyElsewhere)[0].errors.join(), /another customer \(CUST-9\)/);

    const staffEmail: OnFile = { ...EMPTY, usersByEmail: [{ id: 's1', email: 'neha.joshi@example.com', kind: 'staff', partyId: null }] };
    assert.match(planRows([{ rowNo: 2, data: data() }], staffEmail)[0].errors.join(), /already used by another account/);

    const foreignIdentity: OnFile = { ...EMPTY, authEmails: [{ email: 'neha.joshi@example.com', mine: false }] };
    assert.match(planRows([{ rowNo: 2, data: data() }], foreignIdentity)[0].errors.join(), /did not create/);

    const mobileTaken: OnFile = { ...EMPTY, customerUsersByMobile: [{ id: 'c1', mobile: '9822001122', partyId: 'p7' }] };
    const taken = planRows([{ rowNo: 2, data: data() }], mobileTaken)[0];
    assert.equal(taken.plan, null);
    assert.match(taken.errors.join(), /already signs in with this mobile/);
  });
});

// ---------------------------------------------------------------- the core policy system

const CORE: CoreAnswer & { premiumPaidUpTo: string; endorsements: never[] } = {
  policyNo: 'ABHP-70001', status: 'active', periodStart: '2026-06-01', periodEnd: '2027-05-31', firstInception: '2022-06-01',
  premiumMode: 'annual', premiumPaidUpTo: '2027-05-31', sumInsuredPaise: 75_000_000, cumulativeBonusPaise: 0, addOns: [], deductiblePaise: 0,
  copayPercent: 0, wordingVersion: 'HF-2026.1', financier: null, vehicle: null, endorsements: [],
  members: [{ memberNo: 'M1', name: 'Neha Joshi', dob: '1990-05-17', coveredSince: '2022-06-01', preExisting: [], active: true },
    { memberNo: 'M2', name: 'Arjun Joshi', dob: '2019-02-11', coveredSince: '2023-06-01', preExisting: [], active: true }],
};

describe('core policy system', () => {
  it('uses the core values and lists every difference', () => {
    const r = reconcileWithCore(data(), CORE, TODAY);
    assert.deepEqual(r.errors, []);
    assert.equal(r.data.sumInsuredPaise, 75_000_000);
    assert.deepEqual(r.data.members.map((m) => [m.memberNo, m.relation]), [['M1', 'self'], ['M2', 'other']]);
    assert.equal(r.data.coreTerms?.firstInception, '2022-06-01');
    assert.deepEqual(r.differences.map((d) => d.field), ['Sum insured', 'Members']);
  });

  it('refuses a policy the core system shows as not in force', () => {
    const r = reconcileWithCore(data(), { ...CORE, status: 'lapsed' }, TODAY);
    assert.match(r.errors.join(), /lapsed/);
    assert.equal(r.data.coreTerms, null);
  });

  it('asks the core system per row: unknown numbers are errors, an outage keeps the file values with a warning', async () => {
    const rows = [check({}, 2), check({ 'Policy number': 'ABHP-70404', Mobile: '9822001199', Email: 'x@example.com' }, 3), check({ 'Policy number': 'ABHP-70503', Mobile: '9822001188', Email: 'y@example.com' }, 4)];
    const fetchImpl = (async (url: string | URL) => {
      const no = decodeURIComponent(String(url).split('/').pop() ?? '');
      if (no === 'ABHP-70001') return new Response(JSON.stringify(CORE), { status: 200, headers: { 'content-type': 'application/json' } });
      if (no === 'ABHP-70404') return new Response('', { status: 404 });
      return new Response('', { status: 503 });
    }) as typeof fetch;
    const out = await checkRowsWithCore(rows, TODAY, { config: { baseUrl: 'https://core.example.com/api', apiKey: 'k', timeoutMs: 2000 }, fetchImpl });
    assert.equal(out.source, 'core');
    assert.equal(out.rows[0].core.source, 'core');
    assert.equal(out.rows[0].data?.sumInsuredPaise, 75_000_000);
    assert.equal(out.rows[1].data, null);
    assert.match(out.rows[1].errors.join(), /has no policy ABHP-70404/);
    assert.equal(out.rows[2].core.source, 'core_unavailable');
    assert.ok(out.rows[2].data, 'the file values are kept');
    assert.match(out.rows[2].warnings.join(), /file's values are used/);
  });

  it('says the file was used when no core system is configured', async () => {
    const out = await checkRowsWithCore([check()], TODAY, { config: null });
    assert.equal(out.source, 'portal');
    assert.equal(out.rows[0].core.source, 'portal');
  });
});

// ---------------------------------------------------------------- the role ladder and maker-checker

const actor = (roles: Role[], over: Partial<UserActor> = {}): UserActor => ({
  kind: 'user', id: 'u-1', name: 'Test', email: 't@example.com', userKind: 'staff', roles, lines: ['health', 'motor'], regions: [],
  authorityLimitPaise: 10_00_000_00, partyId: null, partnerId: null, partnerType: null, partnerName: null, persona: null, language: 'en', conflicts: [], ...over,
} as UserActor);

describe('role ladder', () => {
  it('only ever lets a person propose roles strictly below their own', () => {
    for (const [proposer, roles] of Object.entries(ADDS) as Array<[Role, readonly Role[]]>) {
      for (const r of roles) assert.ok(ROLE_LEVEL[r] < ROLE_LEVEL[proposer], `${proposer} → ${r}`);
    }
    for (const role of Object.keys(ROLE_LABELS) as Role[]) {
      const own = proposableRoles([role]);
      assert.ok(!own.includes(role), `${role} cannot propose itself`);
      assert.ok(own.every((r) => ROLE_LEVEL[r] < ROLE_LEVEL[role]));
    }
  });

  it('never grants the two access roles from inside the portal', () => {
    const all = proposableRoles(Object.keys(ROLE_LABELS) as Role[]);
    assert.ok(!all.includes('user_admin'));
    assert.ok(!all.includes('security_admin'));
  });

  it('lets user and security administrators add console and operations roles below them', () => {
    const roles = proposableRoles(['user_admin']);
    for (const r of [...OPS_ROLES, ...ADMIN_ROLES]) {
      if (r === 'user_admin' || r === 'security_admin') continue;
      assert.ok(roles.includes(r), r);
    }
    assert.ok(!roles.includes('policyholder'));
  });

  it('keeps the claims manager to the claims team below them', () => {
    const roles = proposableRoles(['claims_manager']);
    assert.deepEqual(new Set(roles), new Set(['contact_centre', 'claims_processor', 'senior_processor', 'medical_officer', 'motor_assessor']));
    for (const forbidden of ['finance_officer', 'fraud_investigator', 'grievance_officer', 'claims_manager', 'review_committee', 'user_admin'] as Role[]) {
      assert.throws(() => assertCanPropose(actor(['claims_manager']), forbidden), /cannot propose/);
    }
    assert.doesNotThrow(() => assertCanPropose(actor(['claims_manager']), 'claims_processor'));
  });

  it('refuses people whose role adds nobody, and the system actor', () => {
    assert.throws(() => assertCanPropose(actor(['claims_processor']), 'contact_centre'), /cannot add people/);
    assert.throws(() => assertCanPropose(actor(['compliance_auditor'], { userKind: 'admin' }), 'contact_centre'), /cannot add people/);
    assert.throws(() => assertCanPropose({ kind: 'system' }, 'contact_centre'), /cannot add people/);
  });

  it('puts each role on the right kind of account', () => {
    assert.equal(accountKindFor('claims_processor'), 'staff');
    assert.equal(accountKindFor('template_admin'), 'admin');
    assert.equal(accountKindFor('garage'), 'partner');
    assert.equal(accountKindFor('policyholder'), 'customer');
    assert.throws(() => assertRoleFitsAccount('staff', 'template_admin'), /control-console account/);
    assert.throws(() => assertRoleFitsAccount('customer', 'claims_processor'), /operations account/);
    assert.doesNotThrow(() => assertRoleFitsAccount('admin', 'model_owner'));
  });

  it('caps the authority a proposer can give at the delegation matrix and their own limit', () => {
    const m = DEFAULT_AUTHORITY_MATRIX;
    assert.equal(authorityCap('claims_processor', m, actor(['claims_manager'])), m.levels.L1);
    assert.equal(authorityCap('senior_processor', m, actor(['claims_manager'], { authorityLimitPaise: 1_00_000_00 })), 1_00_000_00);
    assert.equal(authorityCap('contact_centre', m, actor(['claims_manager'])), 0);
    assert.equal(authorityCap('review_committee', m, actor(['user_admin'], { userKind: 'admin', authorityLimitPaise: 0 })), Number.MAX_SAFE_INTEGER);
  });
});

describe('maker-checker on import batches', () => {
  it('stops the uploader approving their own batch and lets someone else', () => {
    assert.throws(() => assertMakerChecker('u-1', actor(['user_admin'], { id: 'u-1' }), 'import batch'), /cannot approve it/);
    assert.doesNotThrow(() => assertMakerChecker('u-1', actor(['security_admin'], { id: 'u-2' }), 'import batch'));
  });
});

// ---------------------------------------------------------------- database guards (in-memory Postgres)

describe('import batch tables', () => {
  it('refuse a decision by the uploader, a second decision, deletes and changes to staged rows', async () => {
    const db = new PGlite();
    try {
      await db.exec(`
        create role anon; create role authenticated;
        create schema insure;
        create table insure.users (id uuid primary key);
        insert into insure.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');`);
      await db.exec(readFileSync(new URL('../supabase/migrations/20261210000200_people_import.sql', import.meta.url), 'utf8'));
      const A = '00000000-0000-0000-0000-00000000000a';
      const B = '00000000-0000-0000-0000-00000000000b';
      const stage = async (no: string) => (await db.query<{ id: string }>(
        `insert into insure.import_batches(batch_no, file_name, file_format, file_sha256, file_bytes, row_count, ready_count, error_count, core_source, uploaded_by, uploaded_at)
         values ($1, 'f.csv', 'csv', repeat('a', 64), 10, 1, 1, 0, 'portal', $2, now()) returning id`, [no, A])).rows[0].id;
      const id = await stage('IMP-1');
      await db.query("insert into insure.import_batch_rows(batch_id, row_no, data, plan) values ($1, 1, '{\"x\":1}', '{}')", [id]);

      await assert.rejects(db.query("update insure.import_batches set status = 'approved', decided_by = $2, decided_at = now() where id = $1", [id, A]), /check constraint/);
      await assert.rejects(db.query("update insure.import_batches set uploaded_by = $2 where id = $1", [id, B]), /cannot change/);
      await assert.rejects(db.query("update insure.import_batch_rows set data = '{\"x\":2}' where batch_id = $1", [id]), /cannot change/);
      await assert.rejects(db.query('delete from insure.import_batch_rows where batch_id = $1', [id]), /kept/);

      await db.query("update insure.import_batch_rows set outcome = '{\"status\":\"imported\"}' where batch_id = $1", [id]);
      await assert.rejects(db.query("update insure.import_batch_rows set outcome = '{}' where batch_id = $1", [id]), /recorded once/);
      await db.query("update insure.import_batches set status = 'approved', decided_by = $2, decided_at = now() where id = $1", [id, B]);
      await assert.rejects(db.query("update insure.import_batches set status = 'rejected' where id = $1", [id]), /already been decided/);
      await assert.rejects(db.query('delete from insure.import_batches where id = $1', [id]), /kept/);

      const other = await stage('IMP-2');
      await assert.rejects(db.query("update insure.import_batches set status = 'withdrawn', decided_by = $2, decided_at = now() where id = $1", [other, B]), /check constraint/);
      await db.query("update insure.import_batches set status = 'withdrawn', decided_by = $2, decided_at = now() where id = $1", [other, A]);
      assert.equal((await db.query<{ n: string }>("select nextval('insure.party_no_seq')::text as n")).rows[0].n, '50001');
    } finally {
      await db.close();
    }
  });
});
