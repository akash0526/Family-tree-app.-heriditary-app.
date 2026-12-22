'use client';

import { useState } from 'react';
import { isDistantRelationship, relationshipKinds } from '../../lib/invitations';
import type { RelationshipKind } from '../../lib/invitations';
import { kinshipLabel } from '../../lib/kinship';
import { useRelationshipLanguage } from '../relationship-language';
import flow from './connections.module.css';

export default function RelationshipPicker() {
  const locale = useRelationshipLanguage();
  const [kind, setKind] = useState<RelationshipKind | ''>('');
  const distant = kind !== '' && isDistantRelationship(kind);
  return <div>
    <label>How are they related to you?<select name="relation" required value={kind}
      aria-describedby={distant ? 'relationship-note' : undefined}
      onChange={(event) => setKind(relationshipKinds.find((option) => option === event.target.value) ?? '')}>
      <option value="" disabled>Choose a relationship</option>
      <optgroup label="Immediate family">
        {relationshipKinds.filter((option) => !isDistantRelationship(option)).map((option) =>
          <option key={option} value={option} lang={locale}>{kinshipLabel(option, locale)}</option>)}
      </optgroup>
      <optgroup label="Across generations">
        <option value="grandparent" lang={locale}>{kinshipLabel('grandparent', locale)}</option>
        <option value="grandchild" lang={locale}>{kinshipLabel('grandchild', locale)}</option>
      </optgroup>
    </select></label>
    {distant && <p id="relationship-note" className={flow.copy} role="status">You can invite them now. You don’t need to add the person in between; this only confirms the relationship between you and your guest.</p>}
  </div>;
}
