'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { findConnection, neighborsOf, sampleAtlas } from '../../lib/atlas';
import type { AtlasPerson, Hop } from '../../lib/atlas';
import { deriveKinships, formatKinship, kinshipLabel } from '../../lib/kinship';
import { anchorBand, bandTitle, buildThread, depthFor, generationBands, pushTrail, scrollOptions, stepBand, stepThread, threadLine } from '../../lib/tree-motion';
import { lookOptions } from '../../lib/tree-look';
import type { Depth, Thread } from '../../lib/tree-motion';
import { DepthGauge, GenerationRail, LandedLine, ScrollModePicker, ThreadRail, TrailStrip, useScrollMode } from './scroll-ui';
import { TreeLookPicker, useTreeLook } from './look-ui';
import { extendInk } from '../../lib/tree-look';
import type { ScrollMode } from '../../lib/tree-motion';
import type { KinshipLocale } from '../../lib/kinship';
import { invitationKey, invitationPoint, isDistant } from '../../lib/living-branches';
import { RelationshipLanguage, useRelationshipLanguage } from '../relationship-language';
import type { DemoInvitation, InvitationKind } from '../../lib/living-branches';
import { oakPeople } from '../../lib/oak-layout';
import InviteDemo from './invite-demo';
import OakCanvas from './oak-canvas';
import type { Movement } from './oak-canvas';
import styles from './atlas.module.css';
import scroll from './tree-controls.module.css';
import oak from './real-oak.module.css';
import livingStyles from './living-tree.module.css';

const people = new Map(sampleAtlas.people.map((person) => [person.id, person]));
const startingPerson = 'mira';
/**
 * Every caption on the canvas and in the side panel is measured from the demo's anchor
 * person, not from whoever is selected. Saying "Relationship to you" while the sample data
 * is Mira's family asserted something untrue, so the label names the anchor instead — the
 * same wording the practice-invite dialog already uses ("Relationship to Mira Wren").
 */
const viewerName = people.get(startingPerson)?.name ?? 'Mira Wren';
const unknownPerson: AtlasPerson = { id: 'unknown', name: 'Unknown person', initials: '—', bio: 'This person is not in the sample tree.' };

/**
 * Canvas and list ids always come from `sampleAtlas`, so a miss is a data bug rather than
 * user input — but rendering a placeholder keeps that bug inside the tree instead of
 * turning it into a blank page for everyone looking at it.
 */
function person(id: string): AtlasPerson {
  return people.get(id) ?? unknownPerson;
}
const relationshipsToViewer = new Map(sampleAtlas.people.map(({ id }) => [id, deriveKinships(sampleAtlas, startingPerson, id)]));
/** The generation stops come from the canvas layout, so they move with it. */
const bands = generationBands();
const anchorIndex = anchorBand(bands, startingPerson);
type Trace = { path: Hop[] | null; error?: string };

function Avatar({ person }: { person: AtlasPerson }) {
  return <span className={styles.avatar} aria-hidden="true">{person.initials}</span>;
}

/**
 * `reveal` is the peel-mode ladder: 0 initials only, 1 a first name, 2 the full name, 3 the
 * name plus how this person relates to the anchor. The accessible name always keeps the full
 * name, so collapsing the card for distance never hides who a button is.
 */
function PersonCard({ person, caption, captionLang = 'en', active, onSelect, reveal = 3 }: {
  person: AtlasPerson; caption: string; captionLang?: KinshipLocale; active?: boolean; onSelect: () => void; reveal?: number;
}) {
  const shown = reveal === 0 ? '' : reveal === 1 ? person.name.split(' ')[0] : person.name;
  // Only the two most distant levels hide the full name, and only they need to put it back for
  // assistive tech. Setting `aria-label` at the default level would replace the visible
  // "Name + relationship" name that the browser tests (and a screen reader user) rely on.
  const partial = reveal <= 1;
  return <button type="button" className={styles.personCard} aria-current={active ? 'true' : undefined}
    aria-label={partial ? person.name : undefined} onClick={onSelect}>
    <Avatar person={person} />
    <span className={styles.cardText}>
      <strong>{shown}</strong>{reveal >= 2 && <small lang={captionLang}>{caption}</small>}
    </span>
  </button>;
}

export default function AtlasWorkspace({ living = false }: { living?: boolean }) {
  const locale = useRelationshipLanguage();
  const [selected, setSelected] = useState(startingPerson);
  const [demoInvites, setDemoInvites] = useState<Record<string, DemoInvitation>>({});
  const [recentKinds, setRecentKinds] = useState<Record<string, InvitationKind>>({});
  const [inviteModal, setInviteModal] = useState<'compose' | 'status' | null>(null);
  const [movement, setMovement] = useState<Movement | null>(null);
  const [mode, setMode] = useScrollMode();
  const [band, setBand] = useState(anchorIndex);
  const [thread, setThread] = useState<Thread | null>(null);
  const [step, setStep] = useState(0);
  const [depth, setDepth] = useState<Depth>(() => depthFor(1));
  const [trail, setTrail] = useState<string[]>([startingPerson]);
  const [landed, setLanded] = useState<string | null>(null);
  const [look, setLook] = useTreeLook();
  const [ink, setInk] = useState<string[]>([startingPerson]);
  const [finderOpen, setFinderOpen] = useState(false);
  const [from, setFrom] = useState('mira');
  const [to, setTo] = useState('sam');
  const [trace, setTrace] = useState<Trace>();
  const [notice, setNotice] = useState('');
  const mapHeading = useRef<HTMLHeadingElement>(null);
  const profileHeading = useRef<HTMLHeadingElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const finderHeading = useRef<HTMLHeadingElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const focus = person(selected);
  const relatives = new Map(neighborsOf(sampleAtlas, focus.id)
    .filter(({ relation }) => relation !== 'sibling')
    .map(({ person, relation }) => [person.id, relation]));
  const families = sampleAtlas.trees.filter(({ memberIds }) => memberIds.includes(focus.id)).map(({ name }) => name);
  const path = trace?.path;
  const inviteKind = recentKinds[selected] ?? 'parent';
  const invite = demoInvites[invitationKey(selected, inviteKind)];
  const anchor = oakPeople[selected];
  const slot = invitationPoint(anchor, inviteKind);
  const namesFor = (relation: 'parent' | 'child') => Array.from(relatives, ([id, kind]) => kind === relation ? person(id).name : '').filter(Boolean);

  useEffect(() => {
    if (finderOpen) finderHeading.current?.focus();
  }, [finderOpen]);

  useEffect(() => {
    if (path) resultHeading.current?.focus();
  }, [path]);

  const nameOf = (id: string) => person(id).name;

  function backToMe() {
    setSelected(startingPerson);
    setTrail((previous) => pushTrail(previous, startingPerson));
    setInk((previous) => extendInk(previous, startingPerson));
    setMovement({ home: true });
    setNotice('Back to Mira Wren.');
  }

  /** Generation stops: the rail owns the index, the canvas turns it into a camera. */
  function goToBand(at: number) {
    const next = stepBand(at, 0, bands.length);
    setBand(next);
    setMovement({ band: bands[next] });
    const title = bandTitle(next, bands.length, anchorIndex);
    setNotice(`${title.eyebrow} · ${title.relation}: ${bands[next].ids.map(nameOf).join(', ')}.`);
  }

  /** A thread always starts from the anchor person, which is whose family this preview is. */
  function threadTo(target: string, history: readonly string[]): Thread | null {
    const other = target === startingPerson ? history.find((known) => known !== startingPerson) ?? target : target;
    return buildThread(sampleAtlas, startingPerson, other);
  }

  function goToStep(at: number, route = thread) {
    if (!route) return;
    const next = stepThread(at, 0, route.hops.length);
    const hop = route.hops[next];
    if (!hop) return;
    setStep(next);
    setMovement({ id: hop.personId });
    setThread(route);
    const ahead = route.hops[next + 1];
    setNotice(threadLine(route, next, nameOf, hop.via ? kinshipLabel(hop.via, locale) : null, ahead ? nameOf(ahead.personId) : null));
  }

  /** One wheel notch, or one ↑/↓. */
  function scrollStep(delta: number) {
    if (mode === 'generations') goToBand(band + delta);
    else if (mode === 'thread') goToStep(step + delta, thread ?? threadTo(selected, trail));
  }

  function chooseMode(next: ScrollMode) {
    setMode(next);
    setLanded(null);
    // Announced, because a control that silently changes what a gesture does is invisible to
    // anyone not watching the canvas.
    const option = scrollOptions.find((entry) => entry.id === next);
    if (option) setNotice(`${option.label}. ${option.line}`);
    if (next === 'generations') { setBand(band); setMovement({ band: bands[band] }); }
    else if (next === 'thread') {
      const route = threadTo(selected, trail);
      setThread(route);
      setStep(0);
      if (route) goToStep(0, route);
    } else setThread(null);
  }

  function runTrace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (from === to) {
      setTrace({ path: null, error: 'Choose two different people.' });
      return;
    }
    const found = findConnection(sampleAtlas, from, to);
    setTrace({ path: found, error: found ? undefined : 'No shared connection found in this preview.' });
    if (found) {
      setNotice(`Found a connection between ${person(from).name} and ${person(to).name}.`);
    }
  }

  function caption(id: string) {
    return formatKinship(relationshipsToViewer.get(id)?.[0] ?? { key: 'unknown' }, locale);
  }

  function select(id: string, returnToMap = false) {
    setSelected(id);
    const history = pushTrail(trail, id);
    setTrail(history);
    setInk((previous) => extendInk(previous, id));
    // In thread mode, picking someone reroutes the walk: the thread is always between the
    // anchor and the person you are actually looking at.
    if (mode === 'thread') { const route = threadTo(id, history); setThread(route); setStep(0); }
    setMovement({ id });
    setNotice(`Viewing ${person(id).name}.`);
    if (returnToMap) mapHeading.current?.focus();
  }

  return (
    <div className={`${styles.atlas} ${oak.theme}${living ? ` ${livingStyles.theme}` : ''}`} data-look={look}>
      {living && inviteModal && <InviteDemo anchorName={focus.name} initialKind={inviteKind}
        parents={namesFor('parent')} knownChildren={namesFor('child')}
        invitation={inviteModal === 'status' ? invite : undefined}
        onClose={() => {
          setInviteModal(null);
          if (inviteModal === 'status') {
            setMovement({ point: slot });
            mapHeading.current?.focus();
          }
        }}
        onCreate={(draft) => {
          const key = invitationKey(selected, draft.kind);
          setDemoInvites((previous) => previous[key] ? previous : { ...previous, [key]: { ...draft, anchor: selected, status: 'pending' } });
          setRecentKinds((previous) => ({ ...previous, [selected]: draft.kind }));
          setInviteModal('status');
          setMovement({ point: invitationPoint(anchor, draft.kind) });
        }}
        onConfirm={() => {
          const key = invitationKey(selected, inviteKind);
          if (invite?.status === 'pending') {
            setDemoInvites((previous) => ({ ...previous, [key]: { ...invite, status: 'confirmed' } }));
            setNotice(`${invite.name} claimed the practice invitation.`);
          }
        }} />}
      <header className={styles.bar}><div className={styles.barInner}>
        <Link href="/" className={styles.brand}>
          <span className={styles.brandMark}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21v-9M12 15C9 14 5 14 4 5c6 0 8 4 8 8m0 1c0-6 3-10 9-11 0 7-4 10-9 11"/></svg></span>
          Family Atlas
        </Link>
        <nav aria-label="Main navigation" className={styles.nav}>
          {living ? <Link href="/" className={styles.secondary}>Real Oak</Link> : <Link href="/account" className={styles.secondary} prefetch={false}>Account</Link>}
          <details className={oak.menu} ref={menu}>
            <summary>More <span aria-hidden="true">⌄</span></summary>
            <div>
              <button type="button" onClick={() => {
                if (menu.current) menu.current.open = false;
                if (finderOpen) finderHeading.current?.focus();
                else setFinderOpen(true);
              }}>Find a connection</button>
              <Link href="/builder">Tree builder</Link>
            </div>
          </details>
        </nav>
      </div></header>
      <main className={styles.main}>
        <section className={oak.intro} aria-labelledby="atlas-title">
          <div><p className={styles.eyebrow}><span /> {living ? 'Interactive design preview · fictional family' : 'Sample family tree'}</p>
          <h1 id="atlas-title">{living ? 'Into the Living Tree' : 'Explore your family tree'}</h1>
          <p>{living ? 'Travel from one branch to the next, then pull back to see the canopy.' : 'Three families, one connected tree. Follow the branches or tap a person to come closer.'}</p></div>
          {living ? <div className={livingStyles.entryLinks}>
            <button type="button" className={styles.primary} onClick={() => setInviteModal('compose')}>Try an invitation</button>
            <Link href="/connections" className={styles.secondary} prefetch={false}>Invite my own relative</Link>
          </div> : <div className={livingStyles.entryLinks}>
            <Link href="/living-tree" className={styles.secondary}>Try Living Tree</Link>
            <Link href="/connections" className={styles.accountLink} prefetch={false}>Invite a relative</Link>
          </div>}
        </section>

        <div className={`${styles.workspace} ${oak.workspace}`}>
          <section className={`${styles.panel} ${oak.mapPanel}`} aria-labelledby="map-title">
            <div className={styles.panelHeader}>
              <div><p className={styles.sectionLabel}>{living ? 'Hart · Wren · Reed' : 'The Real Oak'}</p><h2 id="map-title" tabIndex={-1} ref={mapHeading}>One connected tree</h2></div>
              <div className={oak.mapActions}>
                <RelationshipLanguage />
                <button type="button" className={`${styles.secondary} ${oak.profileLink}`} onClick={() => profileHeading.current?.focus()}>About {focus.name} <span aria-hidden="true">↓</span></button>
              </div>
            </div>
            {!living && <div className={scroll.choose}>
              <ScrollModePicker value={mode} onChange={chooseMode} />
              <TreeLookPicker value={look} onChange={(next) => {
                setLook(next);
                const option = lookOptions.find((entry) => entry.id === next);
                if (option) setNotice(`${option.label}. ${option.line}`);
              }} />
            </div>}
            <OakCanvas movement={movement} onHome={backToMe} living={living} mode={living ? 'free' : mode} look={living ? 'paper' : look} focus={focus.id} ink={living ? undefined : ink}
              onStep={scrollStep} onView={(view) => { setDepth(view.depth); setLanded(view.nearest); }} onRest={(nearest) => setLanded(nearest)}
              renderPerson={(id) => <PersonCard person={person(id)} caption={caption(id)} captionLang={locale}
                active={id === focus.id} reveal={living || mode !== 'peel' ? 3 : depth.reveal} onSelect={() => select(id)} />}
              lineage={look === 'lineage' && focus.id !== startingPerson ? threadTo(focus.id, [startingPerson])?.hops.map(({ personId }) => personId) : undefined}
              marker={living ? {
              anchor, position: slot, confirmedDirect: invite?.status === 'confirmed' && !isDistant(invite.kind),
              content: <button type="button" data-status={invite?.status} onClick={() => setInviteModal(invite ? 'status' : 'compose')}>
                {invite ? <>{invite.name}<small>{invite.status === 'pending' ? 'Practice invite pending' : isDistant(invite.kind) ? 'Claimed · links unconfirmed' : 'Claimed in preview'}</small></> : <span lang={locale}>{kinshipLabel(inviteKind, locale)}</span>}
              </button>,
            } : undefined} />
            {!living && <div className={scroll.follow}>
              {mode === 'generations' && <GenerationRail bands={bands} index={band} anchor={anchorIndex} name={nameOf} onJump={goToBand} />}
              {mode === 'thread' && (thread
                ? <ThreadRail stops={thread.hops.map(({ personId }) => nameOf(personId))} index={step} onJump={(at) => goToStep(at)}
                    line={threadLine(thread, step, nameOf, thread.hops[step]?.via ? kinshipLabel(thread.hops[step].via, locale) : null, thread.hops[step + 1] ? nameOf(thread.hops[step + 1].personId) : null)} />
                : <p className={scroll.landed}>There is no recorded link between {viewerName} and {focus.name} in this preview, so there is no thread to follow. Pick someone else.</p>)}
              {mode === 'inertia' && <LandedLine name={landed ? nameOf(landed) : null} relation={landed ? caption(landed) : null} />}
              {mode === 'peel' && <DepthGauge depth={depth} />}
              <TrailStrip ids={trail} name={nameOf} onSelect={(id) => select(id, true)} />
            </div>}
          </section>

          <div className={oak.side}>
            <aside className={`${styles.panel} ${styles.profile}${living ? ` ${livingStyles.aside}` : ''}`} aria-labelledby="profile-title">
              <p className={styles.sectionLabel}>About this person</p>
              <div className={styles.profileIdentity}>
                <Avatar person={focus} />
                <div><h2 id="profile-title" ref={profileHeading} tabIndex={-1}>{focus.name}</h2><p>{families.join(' · ')}</p></div>
              </div>
              <p className={oak.viewerRelation} lang={locale}>
                <span>{locale === 'ne' ? `${viewerName} सँगको नाता` : `Relationship to ${viewerName}`}</span>
                <strong>{(relationshipsToViewer.get(focus.id) ?? []).map((term) => formatKinship(term, locale)).join(' · ')}</strong>
              </p>
              <p className={styles.bio}>{focus.bio}</p>
              {living && <div className={livingStyles.inviteActions}>
                <button type="button" className={styles.secondary} onClick={() => setInviteModal('compose')}>Invite from {focus.name.split(' ')[0]}’s branch</button>
                {invite && <button type="button" className={styles.secondary} onClick={() => setInviteModal('status')}>View {invite.name}’s practice invitation</button>}
                <p className={livingStyles.privacy}>Only a practice invite. Use fictional names.</p>
              </div>}
              <div className={oak.follow}>
                <h3>Follow this branch</h3>
                <ul role="list">{Array.from(relatives.keys(), (id) => <li key={id}>
                  <button type="button" onClick={() => select(id, true)}>
                    <span><strong>{person(id).name}</strong><small lang={locale}>{caption(id)}</small></span>
                    <span aria-hidden="true">→</span>
                  </button>
                </li>)}</ul>
              </div>
              <div className={styles.social}>
                <h3>Social profiles</h3>
                {focus.social?.length ? <>
                  <ul>{focus.social.map(({ platform, handle }) => <li key={platform}><span>{platform}</span><strong>{handle}</strong></li>)}</ul>
                  <p>Fictional handles · not linked to real accounts</p>
                </> : <p>No sample profiles for this person.</p>}
              </div>
            </aside>
            <details className={`${styles.panel} ${oak.people}`}>
              <summary>Everyone in the tree</summary>
              <ul role="list">{sampleAtlas.people.map(({ id }) => <li key={id}>
                <PersonCard person={person(id)} caption={caption(id)} captionLang={locale} active={id === focus.id} onSelect={() => select(id, true)} />
              </li>)}</ul>
            </details>
          </div>
        </div>

        {finderOpen && <section id="find-connection" className={`${styles.panel} ${styles.finder}`} aria-labelledby="finder-title">
          <div><p className={styles.sectionLabel}>Connection finder</p><h2 id="finder-title" tabIndex={-1} ref={finderHeading}>How are they connected?</h2><p>Choose any two people in this preview.</p></div>
          <form onSubmit={runTrace} className={styles.form}>
            <label>From<select value={from} onChange={(event) => { setFrom(event.target.value); setTrace(undefined); }}>
              {sampleAtlas.people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select></label>
            <label>To<select value={to} onChange={(event) => { setTo(event.target.value); setTrace(undefined); }}>
              {sampleAtlas.people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select></label>
            <button type="submit" className={styles.primary}>Trace connection</button>
          </form>
          {trace?.error && <p className={styles.finderError} role="alert">{trace.error}</p>}
          {path && <div className={oak.trace}>
            <h3 ref={resultHeading} tabIndex={-1}>Connection path · {path.length - 1} family {path.length === 2 ? 'link' : 'links'}</h3>
            <ol className={styles.path} aria-label="People on the connection path" role="list">
              {path.map(({ personId, via }) => <li key={personId}>
                {via && <div className={styles.pathConnector}><span lang={locale}>{kinshipLabel(via, locale)}</span><span aria-hidden="true">→</span></div>}
                <PersonCard person={person(personId)} caption="Show on tree" active={personId === focus.id} onSelect={() => select(personId, true)} />
              </li>)}
            </ol>
            <p className={styles.pathNote}>Each label describes the next person’s relationship to the one before.</p>
          </div>}
        </section>}
        <footer className={styles.footer}>
          {living ? 'Fictional family preview · No invitations are sent and practice changes reset on refresh.' : <>Fictional family preview · <a href="https://commons.wikimedia.org/wiki/File:Solitary_Quercus_robur.jpg">Oak photo by Krzysztof Golik</a>, cropped and color-adjusted · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></>}
          {' · '}<Link href="/privacy">Privacy</Link>
        </footer>
        <p className="sr-only" role="status">{notice}</p>
      </main>
    </div>
  );
}
