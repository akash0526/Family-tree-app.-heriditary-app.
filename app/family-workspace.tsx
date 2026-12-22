'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { addRelative, createTree, exampleTree, NAME_LIMIT, relativesOf } from '../lib/family-tree';
import type { Parentage, Person, RelativeKind } from '../lib/family-tree';

const groupLabels = { parent: 'Parents', partner: 'Partners', child: 'Children' };
const parentageLabels = { unspecified: 'Not specified', biological: 'Biological', adoptive: 'Adoptive', step: 'Step' };

function Icon({ name }: { name: 'tree' | 'plus' | 'search' | 'arrow' }) {
  const paths = {
    tree: <><path d="M12 8v4m-7 4v-4h14v4"/><rect x="9" y="2" width="6" height="6" rx="2"/><rect x="2" y="16" width="6" height="6" rx="2"/><rect x="16" y="16" width="6" height="6" rx="2"/></>,
    plus: <path d="M12 5v14M5 12h14"/>,
    search: <><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/></>,
    arrow: <path d="m9 6 6 6-6 6"/>,
  };
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

function Initials({ person }: { person: Person }) {
  const initials = person.name.split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join('').toLocaleUpperCase();
  return <span className="initials" aria-hidden="true">{initials}</span>;
}

function Modal({ title, description, onDismiss, children }: {
  title: string;
  description: string;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} aria-labelledby="modal-title" aria-describedby="modal-description" onCancel={(event) => {
      event.preventDefault();
      onDismiss();
    }}>
      <h2 id="modal-title">{title}</h2>
      <p id="modal-description" className="muted">{description}</p>
      {children}
    </dialog>
  );
}

function Editor({ mode, person, onClose, onCreate, onAdd }: {
  mode: 'new' | 'relative';
  person: Person;
  onClose: () => void;
  onCreate: (treeName: string, personName: string) => void;
  onAdd: (personName: string, kind: RelativeKind, parentage: Parentage) => void;
}) {
  const [kind, setKind] = useState<RelativeKind>('parent');
  const [error, setError] = useState('');
  const isNew = mode === 'new';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const name = String(fields.get('person-name') ?? '');
    try {
      if (isNew) onCreate(String(fields.get('tree-name') ?? ''), name);
      else onAdd(name, kind, (fields.get('parentage') as Parentage | null) ?? 'unspecified');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save this person.');
    }
  }

  return (
    <Modal title={isNew ? 'Start a tree' : 'Add a relative'}
      description={isNew ? 'Use fictional names while trying this preview.' : `Choose how this person is related to ${person.name}.`}
      onDismiss={onClose}>
      <form className="editor" onSubmit={submit}>
        {isNew && <label>Tree name<input name="tree-name" placeholder="e.g. The Wren family" required maxLength={NAME_LIMIT} /></label>}
        <label>{isNew ? 'Starting person’s name' : 'Person’s name'}<input name="person-name" required maxLength={NAME_LIMIT} /></label>
        {!isNew && <>
          <label>Relationship<select name="kind" value={kind} onChange={(event) => setKind(event.target.value as RelativeKind)}>
            <option value="parent">Parent</option><option value="partner">Partner</option><option value="child">Child</option>
          </select></label>
          {kind !== 'partner' && <label>Type of parent-child relationship<select name="parentage" defaultValue="unspecified">
            {Object.entries(parentageLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>}
        </>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions">
          <button className="button secondary" type="button" onClick={onClose}>Cancel</button>
          <button className="button primary" type="submit">{isNew ? 'Create tree' : 'Add person'}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function FamilyWorkspace() {
  const [tree, setTree] = useState(exampleTree);
  const [isExample, setIsExample] = useState(true);
  const [focusId, setFocusId] = useState(exampleTree.startId);
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState<'new' | 'relative' | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const focusHeading = useRef<HTMLHeadingElement>(null);
  const focusAfterRender = useRef(false);
  const editorTrigger = useRef<HTMLButtonElement | null>(null);
  const focus = tree.people.find(({ id }) => id === focusId)!;
  const groups = relativesOf(tree, focusId);
  const visible = tree.people.filter(({ name }) => name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));

  useEffect(() => {
    if (editor) return;
    if (focusAfterRender.current) {
      focusAfterRender.current = false;
      focusHeading.current?.focus();
    } else {
      editorTrigger.current?.focus();
    }
    editorTrigger.current = null;
  }, [editor, focusId]);

  function openEditor(mode: 'new' | 'relative', trigger: HTMLButtonElement) {
    editorTrigger.current = trigger;
    setEditor(mode);
  }

  function select(person: Person) {
    if (person.id === focusId) return;
    focusAfterRender.current = true;
    setFocusId(person.id);
  }

  function start(treeName: string, personName: string) {
    const next = createTree(treeName, personName, crypto.randomUUID());
    setTree(next);
    select(next.people[0]);
    setSearch('');
    setIsExample(false);
    setEditor(null);
    setAnnouncement(`Created ${next.name}.`);
  }

  function add(personName: string, kind: RelativeKind, parentage: Parentage) {
    const next = addRelative(tree, focusId, { id: crypto.randomUUID(), name: personName }, kind, parentage);
    setTree(next);
    setEditor(null);
    setAnnouncement(`Added ${next.people.at(-1)!.name} as a ${kind} of ${focus.name}.`);
  }

  function group(kind: RelativeKind) {
    return (
      <div className={`relationship-group group-${kind}`}>
        <h3 id={`group-${kind}`}>{groupLabels[kind]}</h3>
        {groups[kind].length ? (
          <ul className="relationship-list" aria-labelledby={`group-${kind}`}>
            {groups[kind].map(({ person, parentage }) => (
              <li key={person.id}>
                <button type="button" className="relative-card" onClick={() => select(person)}>
                  <Initials person={person} />
                  <span><strong>{person.name}</strong>{parentage && parentage !== 'unspecified' && <small>{parentageLabels[parentage]}</small>}</span>
                  <Icon name="arrow" />
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="empty">No {groupLabels[kind].toLowerCase()} added.</p>}
      </div>
    );
  }

  return (
    <>
      <header className="topbar"><div className="topbar-inner">
        <div className="brand"><span className="brand-mark"><Icon name="tree" /></span> Family Tree</div>
        {isExample && <button type="button" className="button secondary" onClick={(event) => openEditor('new', event.currentTarget)}><Icon name="plus" /> Start a tree</button>}
      </div></header>
      <main>
        <div className="intro">
          <p className="eyebrow"><span className="badge-dot" /> {isExample ? 'Fictional sample tree' : 'Unsaved preview tree'}</p>
          <h1>{tree.name}</h1>
          <p className="intro-copy">Explore one person at a time. Select a relative to see how their branch connects.</p>
        </div>
        <div className="workspace">
          <section className="panel tree-panel" aria-labelledby="tree-title">
            <div className="panel-heading">
              <div><h2 id="tree-title">Family connections</h2><p className="muted">Direct relationships only</p></div>
              <button className="button primary" type="button" onClick={(event) => openEditor('relative', event.currentTarget)}><Icon name="plus" /> Add relative</button>
            </div>
            <div className="tree-map">
              {group('parent')}
              <div className="stem" aria-hidden="true" />
              <div className="focus-card">
                <Initials person={focus} />
                <div><p className="focus-label">Viewing</p><h3 tabIndex={-1} ref={focusHeading}>{focus.name}</h3></div>
              </div>
              <div className="stem" aria-hidden="true" />
              {group('child')}
            </div>
            {group('partner')}
          </section>
          <aside className="panel directory" aria-labelledby="directory-title">
            <div className="panel-heading"><h2 id="directory-title">People</h2><span className="person-count">{tree.people.length}<span className="sr-only">{tree.people.length === 1 ? ' person' : ' people'}</span></span></div>
            <div className="directory-body">
              <label className="search-box">
                <Icon name="search" />
                <span className="sr-only">Find someone by name</span>
                <input type="search" placeholder="Find someone by name" value={search} onChange={(event) => setSearch(event.target.value)} />
              </label>
              {visible.length ? <ul className="directory-list">
                {visible.map((person) => (
                  <li key={person.id}><button type="button" aria-current={focusId === person.id ? 'true' : undefined} onClick={() => select(person)}>
                    <Initials person={person} /><span>{person.name}</span><Icon name="arrow" />
                  </button></li>
                ))}
              </ul> : <p className="empty" role="status">No people match that name.</p>}
            </div>
          </aside>
        </div>
        <p className="preview-note"><strong>Preview only.</strong> Changes are lost when you refresh. Use fictional names; accounts and sharing aren’t available yet.</p>
        <p className="sr-only" role="status">{announcement}</p>
      </main>
      {editor && <Editor mode={editor} person={focus} onClose={() => setEditor(null)} onCreate={start} onAdd={add} />}
    </>
  );
}
