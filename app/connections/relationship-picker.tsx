'use client';

import { useState } from 'react';
import { isDistantRelationship, relationshipKinds, inviterRelationLabels } from '../../lib/invitations';
import type { RelationshipKind } from '../../lib/invitations';
import { useRelationshipLanguage } from '../relationship-language';
import flow from './connections.module.css';

export default function RelationshipPicker() {
  const locale = useRelationshipLanguage();
  const [kind, setKind] = useState<RelationshipKind | ''>('');
  const distant = kind !== '' && isDistantRelationship(kind);
  return <div>
    <label>What is your relationship to them?<select name="relation" required value={kind}
      aria-describedby={distant ? 'relationship-note' : undefined}
      onChange={(event) => setKind(relationshipKinds.find((option) => option === event.target.value) ?? '')}>
      <option value="" disabled>Choose your relationship</option>
      <optgroup label="Immediate family">
        {relationshipKinds.filter((option) => !isDistantRelationship(option)).map((option) =>
          <option key={option} value={option} lang={locale}>{inviterRelationLabels[option]}</option>)}
      </optgroup>
      <optgroup label="Across generations">
        <option value="grandparent" lang={locale}>{inviterRelationLabels.grandparent}</option>
        <option value="grandchild" lang={locale}>{inviterRelationLabels.grandchild}</option>
      </optgroup>
    </select></label>
    {distant && <p id="relationship-note" className={flow.copy} role="status">You can invite them now. You don&apos;t need to add the person in between; this only confirms the relationship between you and your guest.</p>}
  </div>;
}