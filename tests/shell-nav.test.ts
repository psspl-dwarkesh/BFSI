// Unit tests for the side menu's active link: the longest matching parent, and a portal home that matches only itself.
// Run: node --test tests/shell-nav.test.ts

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { activeHref } from '../src/ui/shell/nav.ts';

const customer = ['/c', '/c/policies', '/c/plans', '/c/claims', '/c/claims/new', '/c/network', '/c/help'];

describe('activeHref', () => {
  it('lights up the home link on the home page only', () => {
    assert.equal(activeHref('/c', customer), '/c');
    assert.equal(activeHref('/c/disclosures', customer), null);
  });

  it('picks the longest parent', () => {
    assert.equal(activeHref('/c/claims/CLM-104218', customer), '/c/claims');
    assert.equal(activeHref('/c/claims/new', customer), '/c/claims/new');
    assert.equal(activeHref('/c/policies/ABHP-5002', customer), '/c/policies');
  });

  it('does not match a sibling that shares a prefix', () => {
    assert.equal(activeHref('/c/plansx', customer), null);
  });

  it('ignores a query or a hash on the link', () => {
    assert.equal(activeHref('/c/network', ['/c', '/c/network?type=hospital']), '/c/network?type=hospital');
    assert.equal(activeHref('/ops/queue', ['/ops', '/ops/queue#mine']), '/ops/queue#mine');
  });

  it('treats every portal home the same way', () => {
    assert.equal(activeHref('/admin/plans', ['/admin', '/admin/users']), null);
    assert.equal(activeHref('/ops', ['/ops', '/ops/claims']), '/ops');
    assert.equal(activeHref('/p/claims/CLM-1', ['/p', '/p/claims']), '/p/claims');
  });
});
