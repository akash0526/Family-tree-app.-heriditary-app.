import React from 'react';
import { PLATFORMS, normalizeUrl } from '../lib/socials';

const emptyForm = {
  name: '',
  gender: 'unknown',
  birth_date: '',
  death_date: '',
  bio: '',
  photo_url: '',
};
PLATFORMS.forEach((p) => (emptyForm[p.key] = ''));

/* Add / edit a person: details, social links, plus the relationships
   this form manages (their parents and their spouse). */
export default function PersonFormModal({ person, people, relationships, onSave, onCancel }) {
  const editing = Boolean(person);
  const [form, setForm] = React.useState(() => {
    if (!person) return { ...emptyForm };
    const init = { ...emptyForm };
    PLATFORMS.forEach((p) => (init[p.key] = person[p.key] || ''));
    ['name', 'gender', 'birth_date', 'death_date', 'bio', 'photo_url'].forEach(
      (k) => (init[k] = person[k] || '')
    );
    return init;
  });

  const ownParents = React.useMemo(() => {
    if (!person) return [];
    return relationships
      .filter((r) => r.type === 'parent' && r.person_b === person.id)
      .map((r) => r.person_a);
  }, [person, relationships]);

  const ownSpouse = React.useMemo(() => {
    if (!person) return '';
    const r = relationships.find(
      (r) => r.type === 'spouse' && (r.person_a === person.id || r.person_b === person.id)
    );
    return r ? (r.person_a === person.id ? r.person_b : r.person_a) : '';
  }, [person, relationships]);

  const [parentA, setParentA] = React.useState(ownParents[0] || '');
  const [parentB, setParentB] = React.useState(ownParents[1] || '');
  const [spouse, setSpouse] = React.useState(ownSpouse);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) {
      setError('Name is required.');
      return;
    }
    const record = { ...form, name };
    if (person) record.id = person.id;
    onSave(record, {
      parents: [parentA, parentB].filter((id) => id && id !== record.id),
      spouse: spouse && spouse !== record.id ? spouse : '',
    });
  };

  const candidates = people.filter((p) => !person || p.id !== person.id);

  return (
    <div className="overlay" onClick={onCancel}>
      <div
        className="modal form-modal"
        role="dialog"
        aria-modal="true"
        aria-label={editing ? 'Edit person' : 'Add person'}
        onClick={(e) => e.stopPropagation()}
      >
        <button className="modal-close" onClick={onCancel} aria-label="Close">
          ×
        </button>
        <h2>{editing ? `Edit ${person.name}` : 'Add a family member'}</h2>

        <form onSubmit={submit} className="person-form">
          <div className="form-row">
            <label className="field field--wide">
              <span>Name *</span>
              <input
                autoFocus
                value={form.name}
                onChange={set('name')}
                placeholder="Full name"
                required
              />
            </label>
            <label className="field">
              <span>Gender</span>
              <select value={form.gender} onChange={set('gender')}>
                <option value="unknown">Unknown</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </label>
          </div>

          <div className="form-row">
            <label className="field">
              <span>Born</span>
              <input type="date" value={form.birth_date} onChange={set('birth_date')} />
            </label>
            <label className="field">
              <span>Died</span>
              <input type="date" value={form.death_date} onChange={set('death_date')} />
            </label>
            <label className="field field--wide">
              <span>Photo URL</span>
              <input
                value={form.photo_url}
                onChange={set('photo_url')}
                placeholder="https://…"
              />
            </label>
          </div>

          <label className="field">
            <span>Bio</span>
            <textarea
              value={form.bio}
              onChange={set('bio')}
              rows={3}
              placeholder="A few words about this person…"
            />
          </label>

          <fieldset className="social-fields">
            <legend>Social profiles & links</legend>
            <div className="form-row form-row--socials">
              {PLATFORMS.map((p) => (
                <label key={p.key} className="field">
                  <span className="field__brand" style={{ color: p.color }}>
                    {p.icon} {p.label}
                  </span>
                  <input
                    value={form[p.key]}
                    onChange={set(p.key)}
                    placeholder={p.key === 'website' ? 'yoursite.com' : 'username or URL'}
                  />
                </label>
              ))}
            </div>
          </fieldset>

          {candidates.length > 0 && (
            <fieldset className="social-fields">
              <legend>Family connections</legend>
              <div className="form-row">
                <label className="field">
                  <span>Parent 1</span>
                  <select value={parentA} onChange={(e) => setParentA(e.target.value)}>
                    <option value="">— none —</option>
                    {candidates.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Parent 2</span>
                  <select value={parentB} onChange={(e) => setParentB(e.target.value)}>
                    <option value="">— none —</option>
                    {candidates.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Spouse / partner</span>
                  <select value={spouse} onChange={(e) => setSpouse(e.target.value)}>
                    <option value="">— none —</option>
                    {candidates.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </fieldset>
          )}

          {error && <p className="form-error">{error}</p>}

          <footer className="modal-actions">
            <button type="button" className="btn" onClick={onCancel}>
              Cancel
            </button>
            <button type="submit" className="btn btn--primary">
              {editing ? 'Save changes' : 'Add person'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
