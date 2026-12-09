import React from 'react';
import TreeView from './components/TreeView';
import ProfileModal from './components/ProfileModal';
import PersonFormModal from './components/PersonFormModal';
import { apiMode, getHealth, loadTree, savePerson, deletePerson, loadSampleTree } from './lib/api';

export default function App() {
  const [people, setPeople] = React.useState([]);
  const [relationships, setRelationships] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const [storage, setStorage] = React.useState('');

  const [selectedId, setSelectedId] = React.useState(null);
  const [formState, setFormState] = React.useState(null); // {person|null}
  const [zoom, setZoom] = React.useState(1);

  const refresh = React.useCallback(async () => {
    try {
      const data = await loadTree();
      setPeople(data.people);
      setRelationships(data.relationships);
      setError('');
    } catch (err) {
      console.error(err);
      setError(err.message || 'Failed to load the family tree.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    refresh();
  }, [refresh]);

  React.useEffect(() => {
    if (!apiMode) return;
    let alive = true;
    getHealth().then((h) => {
      if (alive && h && h.ok) setStorage(h.storage || '');
    });
    return () => {
      alive = false;
    };
  }, []);

  const banner = apiMode
    ? `Connected to the Vansh API — every change syncs to the backend${
        storage === 'memory'
          ? ' (running with the built-in demo store; add Supabase credentials to backend/.env to persist)'
          : storage === 'supabase'
            ? ' and Supabase.'
            : '.'
      }`
    : 'Demo mode — data is saved in this browser only. Set VITE_API_URL in .env to use the backend API.';

  const handleSave = async (record, rels) => {
    try {
      await savePerson(record, rels);
      await refresh();
      setFormState(null);
      setNotice('');
    } catch (err) {
      setError(err.message || 'Failed to save.');
    }
  };

  const handleDelete = async (id) => {
    try {
      await deletePerson(id);
      setSelectedId(null);
      await refresh();
    } catch (err) {
      setError(err.message || 'Failed to delete.');
    }
  };

  const handleLoadSample = async () => {
    try {
      await loadSampleTree();
      await refresh();
      setNotice('');
    } catch (err) {
      setError(err.message || 'Failed to load the sample family.');
    }
  };

  const selectedPerson = people.find((p) => p.id === selectedId) || null;
  const setZoomClamped = (z) => setZoom(Math.min(1.6, Math.max(0.4, Math.round(z * 10) / 10)));

  return (
    <div className="app">
      <header className="toolbar">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">🌳</span>
          <div>
            <strong>Vansh</strong>
            <span className="brand__tag">family tree</span>
          </div>
        </div>

        <div className="toolbar__actions">
          <span className={`mode-pill mode-pill--${apiMode ? 'cloud' : 'local'}`}>
            {apiMode ? `☁ API${storage ? ` · ${storage}` : ''}` : '💾 Demo mode'}
          </span>
          <button className="btn btn--primary" onClick={() => setFormState({ person: null })}>
            + Add person
          </button>
        </div>
      </header>

      <div className={`banner banner--${apiMode ? 'cloud' : 'local'}`}>{banner}</div>

      {error && (
        <div className="banner banner--error" role="alert">
          {error}
          <button className="banner__close" onClick={() => setError('')} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}

      <main className="workspace">
        {loading ? (
          <div className="empty-state">
            <p className="empty-state__emoji">⏳</p>
            <p>Loading family…</p>
          </div>
        ) : people.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state__emoji">🌳</p>
            <h2>No family members yet</h2>
            <p className="muted">
              Add your first person and start building your family tree — every profile can
              carry their social media links.
            </p>
            <div className="empty-state__actions">
              <button className="btn btn--primary" onClick={() => setFormState({ person: null })}>
                + Add person
              </button>
              <button className="btn" onClick={handleLoadSample}>
                Load sample family
              </button>
            </div>
          </div>
        ) : (
          <TreeView
            people={people}
            relationships={relationships}
            selectedId={selectedId}
            onOpen={setSelectedId}
            zoom={zoom}
          />
        )}
      </main>

      {people.length > 0 && !loading && (
        <div className="zoom-controls" role="group" aria-label="Zoom">
          <button onClick={() => setZoomClamped(zoom - 0.1)} aria-label="Zoom out">−</button>
          <span onClick={() => setZoomClamped(1)} title="Reset zoom">{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoomClamped(zoom + 0.1)} aria-label="Zoom in">+</button>
        </div>
      )}

      {selectedPerson && (
        <ProfileModal
          person={selectedPerson}
          people={people}
          relationships={relationships}
          onClose={() => setSelectedId(null)}
          onNavigate={setSelectedId}
          onEdit={(p) => setFormState({ person: p })}
          onDelete={handleDelete}
        />
      )}

      {formState && (
        <PersonFormModal
          person={formState.person}
          people={people}
          relationships={relationships}
          onSave={handleSave}
          onCancel={() => setFormState(null)}
        />
      )}
    </div>
  );
}
