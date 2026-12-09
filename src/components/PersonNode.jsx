import React from 'react';
import { linksFor, initialsOf, yearsOf } from '../lib/socials';

const GENDER_LABEL = { male: 'Male', female: 'Female', other: 'Other', unknown: 'Unknown' };

/* A node in the tree: avatar, name, years and quick social icons.
   Clicking the card opens the profile; clicking a social icon
   opens that profile's link instead. */
export default function PersonNode({ node, selected, onOpen }) {
  const p = node.person;
  if (!p) return null;
  const links = linksFor(p).slice(0, 4);
  const years = yearsOf(p);

  const open = (e) => {
    e.stopPropagation();
    onOpen(p.id);
  };

  return (
    <div
      className={`person-node gender-${p.gender || 'unknown'}${selected ? ' is-selected' : ''}`}
      style={{ left: node.x, top: node.y, width: 'var(--node-w)' }}
      role="button"
      tabIndex={0}
      aria-label={`Open profile of ${p.name}`}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(p.id);
        }
      }}
    >
      <div className="node-main">
        {p.photo_url ? (
          <img className="node-avatar" src={p.photo_url} alt="" referrerPolicy="no-referrer" />
        ) : (
          <span className="node-avatar node-avatar--initials" aria-hidden="true">
            {initialsOf(p.name)}
          </span>
        )}
        <div className="node-text">
          <span className="node-name">{p.name}</span>
          {years && <span className="node-years">{years}</span>}
        </div>
      </div>
      {links.length > 0 && (
        <div className="node-socials">
          {links.map((l) => (
            <a
              key={l.key}
              className="node-social"
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              title={`${p.name} on ${l.label}`}
              aria-label={`${p.name} on ${l.label}`}
              style={{ color: l.color }}
              onClick={(e) => e.stopPropagation()}
            >
              {l.icon}
            </a>
          ))}
        </div>
      )}
      <span className="node-gender-dot" aria-hidden="true" />
    </div>
  );
}

export { GENDER_LABEL };
