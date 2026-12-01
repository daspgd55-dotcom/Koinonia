import BibleVerse from './BibleVerse';
import { teamRoleLabels as labels } from './representativeRoles';
import React, { useState, useEffect } from 'react';
import { api } from './api';

export default function ChurchTeam({ church, token, admin, onClose }) {
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [identifier, setIdentifier] = useState(''),
    [found, setFound] = useState(undefined),
    [role, setRole] = useState('editor'),
    [busy, setBusy] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    api('/churches/' + church._id + '/team', { token })
      .then((r) => {
        if (live) setData(r);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [church._id, token, retry]);
  async function assign(id, subrole) {
    if (subrole === 'remove' && !confirm('¿Retirar el acceso de esta persona a esta iglesia?'))
      return;
    setBusy(true);
    setError('');
    try {
      setData(
        await api('/churches/' + church._id + '/team', {
          token,
          method: 'PUT',
          headers: { 'If-Match': '"' + data.version + '"' },
          body: { userId: id, subrole },
        }),
      );
      setFound(undefined);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function lookup(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      setFound(
        (
          await api(
            '/churches/' + church._id + '/team/lookup?' + new URLSearchParams({ identifier }),
            { token },
          )
        ).data,
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="question-card church-team">
      <button className="secondary" disabled={busy} onClick={onClose}>
        Volver a la ficha
      </button>
      <h2>Equipo de administración de {church.identification.name}</h2>
<BibleVerse place="team" />
      <p>
        Los permisos se aplican solo a esta iglesia. El administrador global designa representantes
        administradores; estos organizan las demás funciones de su equipo.
      </p>
      <details>
        <summary>Acceso a visitas</summary>
        <p>
          Si la iglesia limita los avisos a encargados seleccionados, también debes incluir a esa
          persona en la configuración privada de Visitas. El subrol Editor no permite leer esos
          avisos.
        </p>
      </details>
      {error && (
        <p role="alert">
          {error} <button onClick={() => setRetry((n) => n + 1)}>Actualizar equipo</button>
        </p>
      )}
      {!data ? (
        <p>Cargando equipo…</p>
      ) : (
        <>
          <ul className="church-team-list">
            {data.data.map((u) => (
              <li key={u._id}>
                <strong>{u.name || u.username}</strong> · {u.email}
                <p>
                  {labels[u.subrole]}
                  {!u.active ? ' · Cuenta desactivada' : ''}
                </p>
                {(admin || (u.subrole !== 'administrator' && u.role !== 'admin')) && (
                  <>
                    <label>
                      Función de {u.name || u.email}
                      <select
                        aria-label={'Función de ' + (u.name || u.email)}
                        disabled={busy || !u.active}
                        value={u.subrole}
                        onChange={(e) => assign(u._id, e.target.value)}
                      >
                        {Object.entries(labels)
                          .filter(([k]) => admin || k !== 'administrator')
                          .map(([k, v]) => (
                            <option value={k} key={k}>
                              {v}
                            </option>
                          ))}
                      </select>
                    </label>
                    <button
                      className="text-button"
                      disabled={busy}
                      onClick={() => assign(u._id, 'remove')}
                    >
                      Retirar del equipo
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
          <form onSubmit={lookup}>
            <h3>Asignar un usuario existente</h3>
            <label>
              Correo o nombre de usuario
              <input
                aria-label="Correo o nombre de usuario"
                required
                minLength={3}
                maxLength={254}
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  setFound(undefined);
                }}
              />
            </label>
            <button className="secondary" disabled={busy}>
              Buscar usuario
            </button>
          </form>
          {found === null && <p>No hay un usuario activo con ese correo o nombre.</p>}
          {found && (
            <div className="church-team-found">
              <p>
                {found.name} · {found.email}
              </p>
              <label>
                Función a asignar
                <select
                  aria-label="Función a asignar"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                >
                  {Object.entries(labels)
                    .filter(([k]) => admin || k !== 'administrator')
                    .map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                </select>
              </label>
              <button className="primary" disabled={busy} onClick={() => assign(found._id, role)}>
                Asignar a esta iglesia
              </button>
              <p>Si es su primer acceso como representante deberá volver a iniciar sesión.</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
