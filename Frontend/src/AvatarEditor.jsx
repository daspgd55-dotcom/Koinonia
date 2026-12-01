import ActionFeedback from './ActionFeedback';
import React, { useRef, useState } from 'react';
import Avatar from './Avatar';
import ImageCropper from './ImageCropper';
import { api } from './api';
export default function AvatarEditor({ user, token, onSaved, disabled, onBusyChange }) {
  const fileInput = useRef(null);
  const [file, setFile] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [stale, setStale] = useState(false);
  function choose(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setError('');
    setMessage('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 5 * 1024 * 1024) {
      setError('Selecciona una foto JPEG, PNG o WebP de hasta 5 MB.');
      return;
    }
    setFile(f);
  }
  async function save(blob) {
    setBusy(true);
    onBusyChange(true);
    setError('');
    setMessage('');
    try {
      const r = await api('/users/me/avatar', {
        token,
        method: blob ? 'PUT' : 'DELETE',
        raw: !!blob,
        body: blob,
        headers: {
          'If-Match': String(user.avatarVersion || 0),
          ...(blob ? { 'Content-Type': blob.type } : {}),
        },
      });
      onSaved(r.data);
      setStale(false);
      setFile(null);
      setMessage(r.warning || (blob ? 'Foto de perfil actualizada.' : 'Foto de perfil retirada.'));
    } catch (e) {
      setError(e.message);
      setStale(e.code === 'STALE_AVATAR');
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }
  async function refresh() {
    setBusy(true);
    onBusyChange(true);
    try {
      onSaved((await api('/users/me', { token })).data);
      setStale(false);
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }
  return (
    <section className="avatar-editor" aria-label="Foto de perfil">
      <Avatar url={user.avatarUrl} className="avatar-large" />
      <div>
        <h3>Foto de perfil</h3>
        <p>Se mostrará junto a tus experiencias publicadas.</p>
        <input
          ref={fileInput}
          hidden
          aria-label="Cambiar foto de perfil"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy || disabled}
          onChange={choose}
        />
        <button
          type="button"
          className="secondary"
          disabled={busy || disabled}
          onClick={() => fileInput.current?.click()}
        >
          Cambiar foto
        </button>
        <small>JPEG, PNG o WebP · Hasta 5 MB</small>
        {user.avatarUrl && (
          <button
            type="button"
            className="text-button"
            disabled={busy || disabled}
            onClick={() => save(null)}
          >
            Quitar foto de perfil
          </button>
        )}
      </div>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {stale && (
        <button type="button" className="secondary" disabled={busy} onClick={refresh}>
          Recargar foto actual
        </button>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      {file && (
        <ImageCropper
          key={file.name + file.lastModified}
          frame="circle"
          file={file}
          busy={busy || disabled}
          onApply={save}
          onCancel={() => setFile(null)}
        />
      )}
      <ActionFeedback error={file ? error : null} />
    </section>
  );
}
