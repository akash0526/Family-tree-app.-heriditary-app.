import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  displayNameLimit, emailLimit, inviteDisplayName, inviteExpiryDays, inviteId, invitePath,
  inviteRetentionDays, isDistantRelationship, openInviteCap, relationshipKinds,
  relationshipOfInviter, sanitizeDisplayName, viewerRole,
} from '../lib/invitations.ts';

test('an invitation id is the one shape the pages and actions accept', async () => {
  // inviteId is the gate that keeps an arbitrary URL segment out of a UUID parameter, so
  // both the accepted set and the rejections matter.
  assert.equal(inviteId('00000000-0000-4000-8000-000000000012'), '00000000-0000-4000-8000-000000000012');
  assert.equal(inviteId('00000000-0000-4000-8000-0000000000FF')?.endsWith('ff'), true, 'hex is case-insensitive');
  for (const rejected of [
    undefined, null, 42, {}, [], '', '../../etc/passwd', 'not-a-uuid',
    '00000000-0000-4000-8000-00000000001', '00000000000000000000000000000012',
    '00000000-0000-4000-8000-000000000012/../..', '00000000-0000-4000-8000-000000000012 ',
  ]) {
    assert.equal(inviteId(rejected as unknown), null, `rejected ${JSON.stringify(rejected)}`);
  }
  assert.equal(invitePath('abc'), '/invite/abc');
});

test('a display name is trimmed, collapsed, clamped and stripped of markup', () => {
  assert.equal(sanitizeDisplayName('  Ana   Marei  '), 'Ana Marei');
  // Stripped set is exactly < > " ' & ; a slash is ordinary name text (see "Mary-Jane/Ann").
  assert.equal(sanitizeDisplayName('<b>Rae</b> & "Jai"'), 'bRae/b Jai');
  assert.equal(sanitizeDisplayName("O'Brien"), 'OBrien');
  assert.equal(sanitizeDisplayName(''), '');
  assert.equal(sanitizeDisplayName('   '), '');
  assert.equal(sanitizeDisplayName('x'.repeat(displayNameLimit + 40)).length, displayNameLimit);
  // Unicode counted in code units is fine for a cap this generous; it must never grow.
  assert.ok(sanitizeDisplayName('मिरा वरेन').startsWith('मिरा'));
});

test('the name read from a provider is clamped the same way', () => {
  assert.equal(inviteDisplayName({ user_metadata: { full_name: '  Mira Wren  ' } }), 'Mira Wren');
  assert.equal(inviteDisplayName({ user_metadata: { full_name: 'x'.repeat(200) } }).length, displayNameLimit);
  assert.equal(inviteDisplayName({ user_metadata: {} }), '');
  assert.equal(inviteDisplayName({ user_metadata: { full_name: 7 } }), '');
});

test('every stored relation mirrors to the term the other account sees', () => {
  // `parent` means "I am their parent", so the recipient must render "child".
  assert.deepEqual(relationshipKinds.map(relationshipOfInviter), ['child', 'parent', 'sibling', 'partner', 'grandchild', 'grandparent']);
  for (const kind of relationshipKinds) {
    assert.equal(relationshipOfInviter(relationshipOfInviter(kind)), kind, `${kind} is an involution`);
  }
  assert.equal(viewerRole('parent', true), 'parent', 'the sender keeps the stored term');
  assert.equal(viewerRole('parent', false), 'child', 'the recipient sees the mirror');
  assert.equal(viewerRole('grandchild', false), 'grandparent');
  assert.equal(isDistantRelationship('grandparent'), true);
  assert.equal(isDistantRelationship('grandchild'), true);
  assert.equal(isDistantRelationship('sibling'), false);
});

test('the numbers the copy and the database repeat are declared once', () => {
  // These are asserted against supabase/migrations in tests/invite-status.test.mts; here we
  // only keep them internally coherent, so a limit cannot shrink below what a form allows.
  assert.equal(displayNameLimit, 80);
  assert.ok(emailLimit > 250, 'an RFC-style address must fit before the database rejects it');
  assert.equal(inviteExpiryDays, 7);
  assert.ok(inviteRetentionDays >= 0 && inviteExpiryDays >= 1);
  assert.ok(openInviteCap > relationshipKinds.length);
});
