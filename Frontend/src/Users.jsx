import PersonalEmpty from './PersonalEmpty';
import './AdminPanels.css';
import Loading from './Loading';
import ActionFeedback from './ActionFeedback';
import React, { useEffect, useState } from 'react';
import { api } from './api';
const roles = { user: 'Usuario', representative: 'Representante', admin: 'Administrador' };
export default function Users({ token, user }) {
  const [filters, setFilters] = useState({ q: '', role: '', active: 'all' }),
    [query, setQuery] = useState(filters),
    [page, setPage] = useState(1),
    [reload, setReload] = useState(0),
    [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [selected, setSelected] = useState(null),
    [draft, setDraft] = useState(null);
  const dirty =
    selected &&
    draft &&
    (draft.name !== (selected.name || '') ||
      draft.position !== (selected.position || '') ||
      draft.role !== selected.role ||
      draft.active !== selected.active);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page, limit: 12 });
    Object.entries(query).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    api('/users/manage?' + params, { token })
      .then((r) => {
        if (alive) setResult(r);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [query, page, reload, token]);
  useEffect(() => {
    const unload = (e) => {
        if (dirty) {
          e.preventDefault();
          e.returnValue = '';
        }
      },
      click = (e) => {
        if (
          dirty &&
          e.target.closest('a[href^="#/"],.nav-button') &&
          !window.confirm('¿Salir y descartar los cambios de esta cuenta?')
        ) {
          e.preventDefault();
          e.stopPropagation();
        }
      };
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', click, true);
    return () => {
      window.removeEventListener('beforeunload', unload);
      document.removeEventListener('click', click, true);
    };
  }, [dirty]);
  function close() {
    if (dirty && !window.confirm('¿Descartar los cambios de esta cuenta?')) return false;
    setSelected(null);
    setDraft(null);
    return true;
  }
  function open(u) {
    if (!close()) return;
    setSelected(u);
    setDraft({ name: u.name || '', position: u.position || '', role: u.role, active: u.active });
    setError('');
    setMessage('');
  }
  async function save(e) {
    e.preventDefault();
    if (
      (draft.role !== selected.role || draft.active !== selected.active) &&
      !window.confirm(
        `¿Confirmar acceso de ${selected.email}: ${roles[draft.role]}, ${draft.active ? 'activo' : 'inactivo'}?`,
      )
    )
      return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const r = await api('/users/manage/' + selected._id, {
        token,
        method: 'PATCH',
        body: { ...draft, expectedUpdatedAt: selected.updatedAt },
      });
      setSelected(r.data);
      setDraft({
        name: r.data.name || '',
        position: r.data.position || '',
        role: r.data.role,
        active: r.data.active,
      });
      setReload((v) => v + 1);
      setMessage('Usuario actualizado.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="manage-page admin-panel">
      <div className="manage-title">
        <div>
          <span className="eyebrow">ADMINISTRACIÓN DE ACCESO</span>
          <h1>Administrar usuarios</h1>
          <p>Busca cuentas y gestiona sus datos básicos, rol y estado de acceso.</p>
        </div>
      </div>
      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}
      {message && (
        <div className="notice" role="status">
          {message}
        </div>
      )}
      {selected ? (
        <section className="user-editor">
          <button className="text-button" disabled={busy} onClick={close}>
            ← Volver a usuarios
          </button>
          <h2>{selected.email}</h2>
          <p>Las preferencias personales y las contraseñas permanecen privadas.</p>
          <p>
            {selected.emailVerifiedAt
              ? 'Correo verificado'
              : selected.invitationPending
                ? 'Invitación pendiente'
                : 'Correo por verificar'}
          </p>
          {!selected.emailVerifiedAt && (
            <a href="#/verificar-correo">Reenviar enlace de verificación o invitación</a>
          )}
          <form onSubmit={save}>
            <fieldset disabled={busy}>
              <label className="manage-field">
                Nombre
                <input
                  maxLength={100}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </label>
              <label className="manage-field">
                Cargo
                <input
                  maxLength={200}
                  value={draft.position}
                  onChange={(e) => setDraft({ ...draft, position: e.target.value })}
                />
              </label>
              <label className="manage-field">
                Rol de la cuenta
                <select
                  aria-label="Rol de la cuenta"
                  disabled={selected._id === user.id}
                  value={draft.role}
                  onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                >
                  {Object.entries(roles).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="check-option">
                <input
                  type="checkbox"
                  disabled={selected._id === user.id}
                  checked={draft.active}
                  onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                />
                Cuenta activa
              </label>
              {selected._id === user.id && (
                <p>Tu propio rol y estado de acceso están protegidos.</p>
              )}
              <p className="map-note">
                Desactivar impide iniciar sesión y utilizar sesiones existentes. Las asignaciones a
                comunidades se conservan; solo permiten administrar si la cuenta está activa y tiene
                un rol autorizado.
              </p>
              <button className="primary" disabled={!dirty || busy}>
                {busy ? <Loading inline label="Guardando…" /> : 'Guardar usuario'}
              </button>
              <ActionFeedback error={error} />
            </fieldset>
          </form>
          {error && (
            <button
              className="text-button"
              disabled={busy}
              onClick={() => {
                if (close()) setReload((v) => v + 1);
              }}
            >
              Volver y recargar lista
            </button>
          )}
        </section>
      ) : (
        <>
          <form
            className="manage-filters users-filters"
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setQuery({ ...filters });
              setMessage('');
            }}
          >
            <label className="manage-field">
              Nombre o correo
              <input
                maxLength={200}
                value={filters.q}
                onChange={(e) => setFilters({ ...filters, q: e.target.value })}
              />
            </label>
            <button className="primary">Buscar usuarios</button>
            <details className="admin-filter-details">
              <summary>
                Rol y estado
                {filters.role || filters.active !== 'all' ? ' · Filtros seleccionados' : ''}
              </summary>
              <div className="admin-filter-fields">
                <label className="manage-field">
                  Filtrar por rol
                  <select
                    aria-label="Filtrar por rol"
                    value={filters.role}
                    onChange={(e) => setFilters({ ...filters, role: e.target.value })}
                  >
                    <option value="">Todos los roles</option>
                    {Object.entries(roles).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="manage-field">
                  Filtrar por estado
                  <select
                    aria-label="Filtrar por estado"
                    value={filters.active}
                    onChange={(e) => setFilters({ ...filters, active: e.target.value })}
                  >
                    <option value="all">Todas las cuentas</option>
                    <option value="active">Activas</option>
                    <option value="inactive">Inactivas</option>
                  </select>
                </label>
              </div>
            </details>
          </form>
          {loading ? (
            <Loading label="Cargando usuarios…" />
          ) : error ? (
            <button className="secondary" onClick={() => setReload((v) => v + 1)}>
              Reintentar usuarios
            </button>
          ) : (
            <>
              <p role="status">{result?.pagination.total || 0} usuarios encontrados</p>
              <div className="manage-list">
                {result?.data.map((u) => (
                  <article key={u._id}>
                    <div>
                      <h2>
                        {u.name || 'Sin nombre'}
                        {u._id === user.id ? ' · Tu cuenta' : ''}
                      </h2>
                      <p>{u.email}</p>
                      {u.position && <p>{u.position}</p>}
                      <span className="status-pill">
                        {roles[u.role]} · {u.active ? 'Activa' : 'Inactiva'}
                      </span>
                    </div>
                    <button className="secondary" onClick={() => open(u)}>
                      Editar usuario<span className="sr-only"> {u.email}</span>
                    </button>
                  </article>
                ))}
              </div>
              {!result?.data.length && (
                <PersonalEmpty
                  title={
                    query.q || query.role || query.active !== 'all'
                      ? 'No hay cuentas con estos filtros'
                      : 'Todavía no hay cuentas disponibles'
                  }
                >
                  {query.q || query.role || query.active !== 'all'
                    ? 'Prueba otro nombre, correo, rol o estado.'
                    : 'Las cuentas aparecerán aquí cuando estén disponibles.'}
                </PersonalEmpty>
              )}
              {(page > 1 || result?.pagination.pages > 1) && (
                <div className="pagination">
                  <button
                    className="secondary"
                    disabled={page === 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Anterior
                  </button>
                  <span>
                    Página {page} de {Math.max(1, result?.pagination.pages || 0)}
                  </span>
                  <button
                    className="secondary"
                    disabled={page >= (result?.pagination.pages || 0)}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Siguiente
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </main>
  );
}
