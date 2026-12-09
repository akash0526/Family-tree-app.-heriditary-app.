import React from 'react';
import {
  PLATFORMS,
  linksFor,
  initialsOf,
  yearsOf,
  normalizeUrl,
} from '../lib/socials';

const GENDER_LABEL = { male: 'Male', female: 'Female', other: 'Other', unknown: 'Unknown' };

/* The profile popup: big avatar, bio, family shortcuts and — the
   point of this app — prominent social media buttons. */
export default function ProfileModal({
  person,
  people,
  relationships,
  onClose,
  onNavigate,
  onEdit,
  onDelete,
}) {
  React.useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!person) return null;

  const links = linksFor(person);
  const byId = new Map(people.map((p) => [p.id, p]));
  const parents = relationships
    .filter((r) => r.type === 'parent' && r.person_b === person.id)
    .map((r) => byId.get(r.person_a))
    .filter(Boolean);
  const children = relationships
    .filter((r) => r.type === 'parent' && r.person_a === person.id)
    .map((r) => byId.get(r.person_b))
    .filter(Boolean);
  const spouses = relationships
    .filter((r) => r.type === 'spouse' && (r.person_a === person.id || r.person_b === person.id))
    .map((r) => byId.get(r.person_a === person.id ? r.person_b : r.person_a))
    .filter(Boolean);

  const siblings = (() => {
    const parentIds = new Set(
      relationships
        .filter((r) => r.type === 'parent' && r.person_b === person.id)
        .map((r) => r.person_a)
    );
    if (!parentIds.size) return [];
    const sibIds = new Set();
    for (const r of relationships) {
      if (r.type === 'parent' && parentIds.has(r.person_a) && r.person_b !== person.id) {
        sibIds.add(r.person_b);
      }
    }
    return [...sibIds].map((id) => byId.get(id)).filter(Boolean);
  })();

  const years = yearsOf(person);
  const family = [
    ['Parents', parents],
    ['Spouse', spouses],
    ['Children', children],
    ['Siblings', siblings],
  ].filter(([, list]) => list.length);

  const confirmDelete = () => {
    if (
      window.confirm(
        `Delete ${person.name} from the family tree? Their relationships will be removed too.`
      )
    ) {
      onDelete(person.id);
    }
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="modal profile-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`${person.name} profile`}
        onClick={(e) => e.stopPropagation()}
      >
        <button className="modal-close" onClick={onClose} aria-label="Close">
          ×
        </button>

        <header className="profile-header">
          {person.photo_url ? (
            <img
              className="profile-avatar"
              src={person.photo_url}
              alt=""
              referrerPolicy="no-referrer"
            />
          ) : (
            <span className="profile-avatar profile-avatar--initials" aria-hidden="true">
              {initialsOf(person.name)}
            </span>
          )}
          <div>
            <h2>{person.name}</h2>
            <p className="profile-meta">
              {years && <span>{years}</span>}
              <span className={`gender-badge gender-${person.gender || 'unknown'}`}>
                {GENDER_LABEL[person.gender || 'unknown']}
              </span>
            </p>
          </div>
        </header>

        {person.bio && <p className="profile-bio">{person.bio}</p>}

        <section>
          <h3>Social profiles & links</h3>
          {links.length ? (
            <div className="profile-socials">
              {links.map((l) => (
                <a
                  key={l.key}
                  className="social-btn"
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ '--brand': l.color }}
                >
                  <span className="social-btn__icon">{l.icon}</span>
                  <span className="social-btn__label">{l.label}</span>
                </a>
              ))}
            </div>
          ) : (
            <p className="muted">No links added yet.</p>
          )}
        </section>

        {family.length > 0 && (
          <section>
            <h3>Family</h3>
            <div className="family-groups">
              {family.map(([label, list]) => (
                <div key={label} className="family-group">
                  <span className="family-group__label">{label}</span>
                  <div className="family-chips">
                    {list.map((f) => (
                      <button
                        key={f.id}
                        className="chip"
                        onClick={() => onNavigate(f.id)}
                        title={`Open ${f.name}'s profile`}
                      >
                        {f.name}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <footer className="modal-actions">
          <button className="btn btn--primary" onClick={() => onEdit(person)}>
            Edit
          </button>
          <button className="btn btn--danger" onClick={confirmDelete}>
            Delete
          </button>
        </footer>
      </div>
    </div>
  );
}
