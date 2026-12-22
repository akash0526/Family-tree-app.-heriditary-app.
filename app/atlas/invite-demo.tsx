'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { invitationKinds, isDistant } from '../../lib/living-branches';
import type { DemoInvitation, InvitationKind } from '../../lib/living-branches';
import { kinshipLabel } from '../../lib/kinship';
import { RelationshipText, useRelationshipLanguage } from '../relationship-language';
import styles from './atlas.module.css';
import living from './living-tree.module.css';

type Draft = Pick<DemoInvitation, 'kind' | 'name' | 'via'>;

export default function InviteDemo({ anchorName, initialKind, parents, knownChildren, invitation, onClose, onCreate, onConfirm }: {
  anchorName: string;
  initialKind: InvitationKind;
  parents: string[];
  knownChildren: string[];
  invitation?: DemoInvitation;
  onClose: () => void;
  onCreate: (draft: Draft) => void;
  onConfirm: () => void;
}) {
  const locale = useRelationshipLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState(initialKind);
  const [error, setError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const intermediate = kind === 'grandparent' ? parents : knownChildren;

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  useEffect(() => {
    if (invitation) heading.current?.focus();
  }, [invitation]);

  function close() {
    dialog.current?.close();
    onClose();
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    if (name.length < 1 || name.length > 60) {
      setError('Enter a fictional name between 1 and 60 characters.');
      return;
    }
    onCreate({ kind, name, via: isDistant(kind) ? String(data.get('via') ?? '') : '' });
  }

  return <dialog ref={dialog} className={living.dialog} aria-labelledby="invite-demo-title" onCancel={(event) => { event.preventDefault(); close(); }}>
    <p className={styles.sectionLabel}>Practice invitation · nothing is sent</p>
    <h2 ref={heading} id="invite-demo-title" tabIndex={-1}>{invitation ? (invitation.status === 'pending' ? 'Invitation pending' : 'Demo spot claimed') : 'Invite from this branch'}</h2>
    {invitation ? <>
      <p><strong>{invitation.name}</strong> · <RelationshipText term={invitation.kind} /> · {anchorName}’s branch</p>
      {isDistant(invitation.kind) && <p className={living.hint}>
        {invitation.via ? `Via ${invitation.via}. ` : 'The person in between isn’t recorded. '}
        The intervening relationships are not confirmed by this invitation.
      </p>}
      <div className={living.dialogActions}>
        {invitation.status === 'pending' && <button type="button" className={styles.primary} onClick={onConfirm}>Simulate acceptance</button>}
        <button type="button" className={styles.secondary} onClick={close}>Return to the tree</button>
      </div>
    </> : <>
      <p>Choose how the guest is related to <strong>{anchorName}</strong>. Use a fictional name.</p>
      <form onSubmit={create}>
        <label>Relationship to {anchorName}<select value={kind} onChange={(event) => setKind(event.target.value as InvitationKind)}>
          {invitationKinds.map((option) => <option key={option} value={option} lang={locale}>{kinshipLabel(option, locale)}</option>)}
        </select></label>
        {isDistant(kind) && <>
          <label>Who is in between?<select key={kind} name="via" defaultValue="">
            <option value="">Not in the tree yet / not sure</option>
            {intermediate.map((name) => <option key={name} value={name}>{name}</option>)}
          </select></label>
          <p className={living.hint}>You can invite them now. You don’t have to add the person in between first.</p>
        </>}
        <label>Person’s name<input name="name" placeholder="e.g. Jamie" required maxLength={60} /></label>
        {error && <p role="alert">{error}</p>}
        <div className={living.dialogActions}>
          <button className={styles.primary} type="submit">Create practice invite</button>
          <button className={styles.secondary} type="button" onClick={close}>Cancel</button>
        </div>
      </form>
    </>}
  </dialog>;
}
