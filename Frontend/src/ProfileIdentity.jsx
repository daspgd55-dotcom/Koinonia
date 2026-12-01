import Loading from './Loading';
import ActionFeedback from './ActionFeedback';
import React, { useEffect, useState } from 'react';
import { api } from './api';
import Avatar from './Avatar';
import AvatarEditor from './AvatarEditor';
export default function ProfileIdentity({ user, token, onSaved, onRefresh }) {
  const snapshot = (u) => ({
      name: u.name || '',
      username: u.username || '',
      revision: u.profileRevision || 0,
    }),
    [form, setForm] = useState(() => snapshot(user)),
    [dirty, setDirty] = useState(false),
    [editing, setEditing] = useState(false),
    [busy, setBusy] = useState(false),
    [avatarBusy, setAvatarBusy] = useState(false),
    [error, setError] = useState(''),
    [stale, setStale] = useState(false),
    [message, setMessage] = useState('');
  useEffect(() => {
    if (!dirty) setForm(snapshot(user));
  }, [user.name, user.username, user.profileRevision, dirty]);
  useEffect(() => {
    const leave = (e) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    const navigate = (e) => {
      if (
        dirty &&
        e.target.closest('a[href^="#/"]') &&
        !window.confirm('¿Salir sin guardar los cambios de tu perfil?')
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', leave);
    document.addEventListener('click', navigate, true);
    return () => {
      window.removeEventListener('beforeunload', leave);
      document.removeEventListener('click', navigate, true);
    };
  }, [dirty]);
  function edit(key, value) {
    const next = { ...form, [key]: value };
    setForm(next);
    setDirty(next.name.trim() !== (user.name || '').trim() || next.username !== (user.username || ''));
    setError('');
    setMessage('');
  }
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const r = await api('/users/me', {
        token,
        method: 'PATCH',
        body: {
          name: form.name,
          ...(form.username ? { username: form.username } : {}),
          expectedRevision: form.revision,
        },
      });
      onSaved(r.data, form.revision);
      setDirty(false);
      setForm(snapshot(r.data));
      setStale(false);
      setEditing(false);
      setMessage('Perfil actualizado.');
    } catch (e) {
      if (e.code === 'VALIDATION_ERROR') {
        const issues = Array.isArray(e.details) ? e.details : [];
        console.error('Validación de perfil', issues.map(({path,message})=>({path,message})));
        setError('Datos inválidos');
        const field = issues.find(issue => ['name','username'].includes(issue.path))?.path;
        if (field) requestAnimationFrame(() => document.querySelector('#identity-editor input[name="'+field+'"]')?.focus());
      } else setError(e.message);
      setStale(e.code === 'STALE_PROFILE');
    } finally {
      setBusy(false);
    }
  }
  async function reload() {
    if (
      dirty &&
      !window.confirm(
        '¿Recargar nombre y nombre de usuario? Se descartarán las ediciones de estos dos campos.',
      )
    )
      return;
    setBusy(true);
    try {
      const r = await api('/users/me', { token });
      onRefresh(r.data);
      setForm(snapshot(r.data));
      setDirty(false);
      setStale(false);
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function cancel() {
    if (
      dirty &&
      !window.confirm(
        '¿Descartar los cambios de nombre y nombre de usuario? La foto ya guardada se conservará.',
      )
    )
      return;
    setForm(snapshot(user));
    setDirty(false);
    setEditing(false);
    setError('');
    setMessage('');
    setStale(false);
  }
  return (
    <section className="profile-block profile-identity" aria-label="Mi presentación">
      {!editing && (
        <div className="profile-person">
          <Avatar url={user.avatarUrl} className="avatar-large" />
          <div>
            <h2>{user.name || 'Tu perfil'}</h2>
            <p>{user.username ? '@' + user.username : 'Aún no has elegido un nombre de usuario'}</p>
            <small>Tu nombre y foto acompañan tus experiencias publicadas.</small>
          </div>
          <button
            type="button"
            className="secondary"
            aria-expanded={false}
            aria-controls="identity-editor"
            onClick={() => {
              setMessage('');
              setEditing(true);
            }}
          >
            Editar perfil
          </button>
        </div>
      )}
      {editing && (
        <div id="identity-editor" className="identity-editor">
          <h3>Editar perfil</h3>
          <AvatarEditor
            user={user}
            token={token}
            disabled={busy}
            onBusyChange={setAvatarBusy}
            onSaved={onRefresh}
          />
          <p className="map-note">
            La foto se guarda al subirla. Para el nombre y el nombre de usuario, pulsa Guardar
            perfil.
          </p>
          {error && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}
          {stale && (
            <button
              type="button"
              className="secondary"
              disabled={busy || avatarBusy}
              onClick={reload}
            >
              Recargar datos del perfil
            </button>
          )}
          <form onSubmit={save}>
            <fieldset disabled={busy || avatarBusy}>
              <div className="identity-fields">
                <label>
                  Nombre público
                  <input
                    name="name" aria-label="Nombre público"
                    autoComplete="name"
                    required
                    maxLength={100}
                    value={form.name}
                    onChange={(e) => edit('name', e.target.value)}
                  />
                </label>
                <label>
                  Nombre de usuario
                  <input
                    name="username" aria-label="Nombre de usuario"
                    autoComplete="username"
                    required={!!user.username}
                    minLength={3}
                    maxLength={24}
                    pattern="[a-z][a-z0-9_]{2,23}"
                    value={form.username}
                    onChange={(e) => edit('username', e.target.value.toLowerCase())}
                  />
                  <small>
                    Único, de 3 a 24 caracteres. Empieza por una letra; admite letras, números y
                    guion bajo.
                  </small>
                </label>
              </div>
              <div className="profile-edit-actions">
                <span role="status">
                  {dirty ? 'Cambios sin guardar' : 'Datos guardados'}
                </span>
                <button className="primary" disabled={!dirty || stale}>
                  {busy ? <Loading inline label="Guardando…" /> : 'Guardar perfil'}
                </button>
                <button type="button" className="secondary" onClick={cancel}>
                  {dirty ? 'Cancelar edición' : 'Cerrar edición'}
                </button>
              </div>
              <ActionFeedback error={error} />
            </fieldset>
          </form>
        </div>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
