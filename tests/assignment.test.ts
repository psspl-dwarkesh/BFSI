// Who may take a claim when the claims manager assigns or moves it (src/server/domain/claims/assignment.ts).
// Run: node --test tests/assignment.test.ts

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { assignBlock, handlerRoles, managerCovers, type AssignTarget } from '../src/server/domain/claims/assignment.ts';

const processor: AssignTarget = { kind: 'staff', active: true, roles: ['claims_processor'], lines: ['health', 'motor'], regions: ['west'] };
const healthClaim = { line: 'health', region: 'west', status: 'under_assessment' };
const motorClaim = { line: 'motor', region: 'west', status: 'under_assessment' };

describe('claim assignment', () => {
  it('lets an active processor on the line and region take the claim', () => {
    assert.equal(assignBlock(processor, healthClaim), null);
    assert.equal(assignBlock({ ...processor, regions: [] }, { ...healthClaim, region: 'north' }), null, 'no regions means every region');
  });

  it('refuses customers, partners and switched-off staff', () => {
    assert.match(assignBlock({ ...processor, kind: 'customer' }, healthClaim) ?? '', /not an active member of staff/);
    assert.match(assignBlock({ ...processor, kind: 'partner' }, healthClaim) ?? '', /not an active member of staff/);
    assert.match(assignBlock({ ...processor, active: false }, healthClaim) ?? '', /not an active member of staff/);
  });

  it('refuses staff whose roles do not work claims on that line', () => {
    assert.match(assignBlock({ ...processor, roles: ['contact_centre'] }, healthClaim) ?? '', /does not handle health claims/);
    assert.match(assignBlock({ ...processor, roles: ['motor_assessor'] }, healthClaim) ?? '', /does not handle health claims/);
    assert.match(assignBlock({ ...processor, roles: ['medical_officer'] }, motorClaim) ?? '', /does not handle motor claims/);
    assert.equal(assignBlock({ ...processor, roles: ['medical_officer'] }, healthClaim), null);
    assert.equal(assignBlock({ ...processor, roles: ['motor_assessor'] }, motorClaim), null);
  });

  it('refuses staff off the line or outside the region', () => {
    assert.match(assignBlock({ ...processor, lines: ['motor'] }, healthClaim) ?? '', /does not work on health claims/);
    assert.match(assignBlock(processor, { ...healthClaim, region: 'north' }) ?? '', /does not cover the north region/);
  });

  it('does not assign closed claims', () => {
    for (const status of ['paid', 'closed', 'rejected', 'withdrawn']) {
      assert.match(assignBlock(processor, { ...healthClaim, status }) ?? '', /closed/);
    }
  });

  it('keeps the manager inside their own lines and regions', () => {
    const manager = { lines: ['health'], regions: ['west'] };
    assert.equal(managerCovers(manager, { line: 'health', region: 'west' }), true);
    assert.equal(managerCovers(manager, { line: 'motor', region: 'west' }), false);
    assert.equal(managerCovers(manager, { line: 'health', region: 'north' }), false);
    assert.equal(managerCovers({ lines: ['health'], regions: [] }, { line: 'health', region: 'north' }), true);
  });

  it('names no handlers for an unknown line', () => {
    assert.deepEqual(handlerRoles('travel'), []);
  });
});
