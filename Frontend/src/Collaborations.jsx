import PersonalEmpty from './PersonalEmpty';
import './AdminPanels.css';
import Loading from './Loading';
import React, { useContext, useEffect, useState } from 'react';
import { api } from './api';
import { SessionContext } from './Membership';
import { dateLabel } from './eventForm';
const statuses = {
  pending: 'Pendiente',
  accepted: 'Aceptada',
  rejected: 'Rechazada',
  withdrawn: 'Retirada',
};
const actions = {
  invite: 'Invitación enviada',
  reinvite: 'Invitación reenviada',
  accept: 'Aceptación',
  reject: 'Rechazo',
  withdraw_owner: 'Retirada por organizador',
  withdraw_guest: 'Retirada por iglesia invitada',
  event_changed: 'Datos del evento actualizados',
  event_cancelled: 'Evento cancelado',
  event_rescheduled: 'Evento programado nuevamente',
};
const changed = () => window.dispatchEvent(new Event('visits-changed'));
function History({ items = [] }) {
  return (
    <details>
      <summary>Historial</summary>
      <ul>
        {items.map((h, i) => (
          <li key={i}>
            {actions[h.action] || h.action} · {h.actorName || 'Representante'}
            {h.actorRole === 'admin' ? ' (administrador)' : ''} · {dateLabel(h.at)}
          </li>
        ))}
      </ul>
    </details>
  );
}
function ActionButtons({ row, owner, disabled, onAction }) {
  const choices = owner
    ? row.status === 'pending' || row.status === 'accepted'
      ? [['withdraw_owner', 'Retirar invitación o colaboración']]
      : [['reinvite', 'Volver a invitar']]
    : row.status === 'pending'
      ? [
          ['accept', 'Aceptar invitación'],
          ['reject', 'Rechazar invitación'],
        ]
      : row.status === 'accepted'
        ? [['withdraw_guest', 'Retirar aceptación']]
        : [];
  return (
    <div className="visit-actions">
      {choices.map(([action, label]) => (
        <button
          key={action}
          className={action === 'accept' ? 'primary' : 'secondary'}
          disabled={disabled || (['accept', 'reinvite'].includes(action) && !row.canAccept)}
          onClick={() => {
            if (
              ['withdraw_owner', 'withdraw_guest', 'reject'].includes(action) &&
              !window.confirm(label + '?')
            )
              return;
            onAction(action);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
export function CollaborationManager({ event, token, disabled, onVersion, onConflict }) {
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [query, setQuery] = useState(''),
    [results, setResults] = useState(null),
    [searchPage, setSearchPage] = useState(1),
    [candidate, setCandidate] = useState(''),
    [busy, setBusy] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    setError('');
    api('/events/' + event._id + '/collaborations', { token })
      .then((r) => {
        if (alive) setData(r);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [event._id, event.version, token, retry]);
  async function search(page = 1) {
    setBusy(true);
    setError('');
    try {
      const r = await api('/churches?' + new URLSearchParams({ q: query.trim(), page, limit: 10 }));
      setResults(r);
      setSearchPage(page);
      setCandidate('');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function write(churchId, action) {
    setBusy(true);
    setError('');
    try {
      const r = await api(
        '/events/' + event._id + '/collaborations' + (action ? '/' + churchId : ''),
        {
          token,
          method: action ? 'PATCH' : 'POST',
          headers: { 'If-Match': '"' + event.version + '"' },
          body: action ? { action } : { churchId },
        },
      );
      onVersion(r.version);
      changed();
      setRetry((n) => n + 1);
      setCandidate('');
    } catch (e) {
      setError(e.message);
      if (e.status === 409) onConflict?.(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="question-card collaboration-panel" aria-label="Colaboración entre iglesias">
      <h3>Colaboración entre iglesias</h3>
      <p>
        Invita a otras iglesias. Solo aparecerán como colaboradoras cuando acepten; la edición
        permanece a cargo de la iglesia organizadora.
      </p>
      <a href="#/colaboraciones">Ver invitaciones recibidas y enviadas</a>
      {disabled && <p>Guarda tus cambios antes de administrar invitaciones.</p>}
      {error && (
        <p role="alert">
          {error}{' '}
          <button className="text-button" onClick={() => setRetry((n) => n + 1)}>
            Actualizar invitaciones
          </button>
        </p>
      )}
      {!data ? (
        <Loading label="Consultando invitaciones…" />
      ) : (
        <>
          {!data.canInvite && (
            <p>
              Para invitar, el evento debe estar publicado, no cancelado y aún no haber comenzado.
            </p>
          )}
          <fieldset disabled={disabled || busy || !data.canInvite}>
            <label>
              Buscar iglesia publicada
              <input value={query} maxLength={200} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <button type="button" className="secondary" onClick={() => search()}>
              Buscar iglesias para invitar
            </button>
            {results && (
              <>
                <label>
                  Iglesia invitada
                  <select
                    aria-label="Iglesia invitada"
                    value={candidate}
                    onChange={(e) => setCandidate(e.target.value)}
                  >
                    <option value="">Selecciona una iglesia</option>
                    {results.data
                      .filter(
                        (c) =>
                          c._id !== event.churchId && !data.data.some((r) => r.churchId === c._id),
                      )
                      .map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.identification.name} · {c.location.commune}
                        </option>
                      ))}
                  </select>
                </label>
                {!results.data.length && <p>No hay iglesias con esa búsqueda.</p>}
                <div className="visit-actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={searchPage === 1}
                    onClick={() => search(searchPage - 1)}
                  >
                    Anterior búsqueda
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={searchPage * 10 >= results.pagination.total}
                    onClick={() => search(searchPage + 1)}
                  >
                    Siguiente búsqueda
                  </button>
                </div>
              </>
            )}
            <button
              type="button"
              className="primary"
              disabled={!candidate}
              onClick={() => write(candidate)}
            >
              Enviar invitación
            </button>
          </fieldset>
          {data.data.length ? (
            data.data.map((c) => (
              <article className="detail-section" key={c.churchId}>
                <h4>{c.churchName}</h4>
                <p>{statuses[c.status]}</p>
                <ActionButtons
                  row={{ ...c, canAccept: data.canInvite }}
                  owner
                  disabled={disabled || busy}
                  onAction={(a) => write(c.churchId, a)}
                />
                <History items={c.history} />
              </article>
            ))
          ) : (
            <p>No has invitado a otras iglesias.</p>
          )}
        </>
      )}
    </section>
  );
}
export default function Collaborations({ route }) {
  const { token, user } = useContext(SessionContext),
    q = new URLSearchParams(route.split('?')[1]),
    direction = q.get('direction') || 'received',
    churchId = q.get('churchId'),
    eventId = q.get('eventId'),
    [data, setData] = useState(null),
    [page, setPage] = useState(1),
    [retry, setRetry] = useState(0),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const allowed = user && ['admin', 'representative'].includes(user.role);
  useEffect(() => {
    let alive = true;
    setData(null);
    setError('');
    if (allowed)
      api(
        '/event-collaborations?' +
          new URLSearchParams({
            direction,
            page,
            ...(churchId ? { churchId } : {}),
            ...(eventId ? { eventId } : {}),
          }),
        { token },
      )
        .then((r) => {
          if (alive) setData(r);
        })
        .catch((e) => {
          if (alive) setError(e.message);
        });
    return () => {
      alive = false;
    };
  }, [token, allowed, direction, churchId, eventId, page, retry]);
  useEffect(() => {
    setPage(1);
  }, [route]);
  useEffect(() => {
    const update = () => setRetry((n) => n + 1),
      timer = setInterval(update, 15000);
    window.addEventListener('focus', update);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, []);
  async function act(row, action) {
    setBusy(true);
    setError('');
    try {
      await api('/events/' + row.eventId + '/collaborations/' + row.churchId, {
        token,
        method: 'PATCH',
        headers: { 'If-Match': '"' + row.version + '"' },
        body: { action },
      });
      changed();
      setRetry((n) => n + 1);
    } catch (e) {
      setError(e.message);
      if (e.status === 409) setRetry((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }
  if (!allowed)
    return (
      <main className="public-events-page">
        <h1>Acceso restringido</h1>
        <p>Esta sección requiere un representante autorizado o administrador.</p>
      </main>
    );
  return (
    <main className="public-events-page admin-panel">
      <h1>Colaboraciones entre iglesias</h1>
      <a href="#/administracion">Volver a administración</a>
      <nav className="admin-area-nav" aria-label="Invitaciones de colaboración">
        <a
          href="#/colaboraciones?direction=received"
          aria-current={direction === 'received' ? 'page' : undefined}
        >
          Recibidas
        </a>
        <a
          href="#/colaboraciones?direction=sent"
          aria-current={direction === 'sent' ? 'page' : undefined}
        >
          Enviadas
        </a>
      </nav>
      {(churchId || eventId) && (
        <p>
          Vista de la notificación seleccionada.{' '}
          <a href={'#/colaboraciones?direction=' + direction}>Ver todas</a>
        </p>
      )}
      <button className="text-button" onClick={() => setRetry((n) => n + 1)}>
        Actualizar colaboraciones
      </button>
      {error && <p role="alert">{error}</p>}
      {!data && !error ? (
        <Loading label="Consultando colaboraciones…" />
      ) : (
        data &&
        !error && (
          <>
            <p className="admin-summary">
              {data.data.filter((r) => r.status === 'pending').length} pendientes en esta página ·
              Se muestran primero
            </p>
            {data.data.length ? (
              [...data.data]
                .sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending'))
                .map((row) => (
                  <article
                    className="detail-section collaboration-panel"
                    key={row.eventId + row.churchId}
                  >
                    <h2>
                      {row.event ? (
                        <a href={'#/evento/' + row.eventId}>{row.event.title}</a>
                      ) : (
                        'Evento no disponible públicamente'
                      )}
                    </h2>
                    {row.event && (
                      <>
                        <p>
                          Organiza: {row.event.organizer.name}
                          {row.event.organizer.type === 'community'
                            ? ' · Iglesia propietaria: ' + row.event.church.name
                            : ''}
                        </p>
                        <p>
                          {dateLabel(row.event.startsAt)}
                          {row.event.eventStatus === 'cancelled' ? ' · Evento cancelado' : ''}
                        </p>
                      </>
                    )}
                    <p>
                      Iglesia invitada: <strong>{row.churchName}</strong>
                    </p>
                    <p>
                      Estado: <strong>{statuses[row.status]}</strong>
                    </p>
                    {row.status === 'pending' && !row.canAccept && (
                      <p>
                        No se puede aceptar mientras el evento o la iglesia no estén públicos, o si
                        el evento ya comenzó o fue cancelado.
                      </p>
                    )}
                    <ActionButtons
                      row={row}
                      owner={row.ownerSide}
                      disabled={busy}
                      onAction={(a) => act(row, a)}
                    />
                    <History items={row.history} />
                  </article>
                ))
            ) : (
              <PersonalEmpty
                title={
                  churchId || eventId
                    ? 'No hay invitaciones para esta selección'
                    : direction === 'sent'
                      ? 'Todavía no has enviado invitaciones'
                      : 'No tienes invitaciones recibidas'
                }
              >
                {direction === 'sent'
                  ? 'Puedes invitar a otras iglesias desde la administración de un evento.'
                  : 'Aquí aparecerán las invitaciones dirigidas a tus iglesias.'}
              </PersonalEmpty>
            )}
            {(page > 1 || data.pagination.total > 20) && (
              <nav className="pagination" aria-label="Páginas de colaboraciones">
                <button
                  className="secondary"
                  disabled={page === 1}
                  onClick={() => setPage((n) => n - 1)}
                >
                  Anterior
                </button>
                <span>Página {page}</span>
                <button
                  className="secondary"
                  disabled={page * 20 >= data.pagination.total}
                  onClick={() => setPage((n) => n + 1)}
                >
                  Siguiente
                </button>
              </nav>
            )}
          </>
        )
      )}
    </main>
  );
}
