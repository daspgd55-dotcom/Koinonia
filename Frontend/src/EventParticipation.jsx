import PersonalEmpty from './PersonalEmpty';
import Loading from './Loading';
import React, { useContext, useEffect, useState } from 'react';
import { SessionContext } from './Membership';
import { api } from './api';
import { dateLabel } from './eventForm';
const labels = {
  interested: 'Me interesa',
  going: 'Voy a asistir',
  both: 'Me interesa · Voy a asistir',
};
const changed = () => window.dispatchEvent(new Event('visits-changed'));
export function EventParticipation({ event }) {
  const { user, token } = useContext(SessionContext),
    [data, setData] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [retry, setRetry] = useState(0),
    eligible = event.eventStatus !== 'cancelled' && new Date(event.startsAt) > new Date();
  useEffect(() => {
    let alive = true;
    setData(null);
    setError('');
    if (token)
      api('/events/' + event._id + '/participation', { token })
        .then((r) => {
          if (alive) setData(r.data);
        })
        .catch((e) => {
          if (alive) setError(e.message);
        });
    return () => {
      alive = false;
    };
  }, [token, event._id, retry]);
  async function set(status, enabled) {
    setBusy(true);
    setError('');
    try {
      const r = await api('/events/' + event._id + '/participation', {
        token,
        method: 'PUT',
        body: { status, enabled },
      });
      setData({ ...data, ...r.data });
      changed();
    } catch (e) {
      setError(e.message);
      if (e.status === 409) setData((d) => ({ ...d, canParticipate: false }));
    } finally {
      setBusy(false);
    }
  }
  const choices = Object.entries(labels).filter(
    ([key]) => key !== 'both' && (key !== 'going' || event.participation !== 'registration'),
  );
  const icon = (key) =>
    key === 'interested' ? (
      <svg
        aria-hidden="true"
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      >
        <path d="M7 10H3v11h4m0-11 5-8c3 0 3 3 2 7h5a2 2 0 0 1 2 2l-2 8a2 2 0 0 1-2 2H7Z" />
      </svg>
    ) : (
      <span aria-hidden="true">✓</span>
    );
  if (!user)
    return eligible ? (
      <div className="event-header-participation" aria-label="Interés en el evento">
        <div className="event-interest-buttons">
          {choices.map(([key, label]) => (
            <a
              key={key}
              className="secondary small follow-button"
              href={'#/login?evento=' + event._id}
              title="Inicia sesión para participar"
            >
              {icon(key)}
              {label}
            </a>
          ))}
        </div>
      </div>
    ) : null;
  return (
    <div className="event-header-participation" aria-label="Interés en el evento">
      {error && (
        <p role="alert">
          {error}{' '}
          <button className="text-button" onClick={() => setRetry((n) => n + 1)}>
            Reintentar
          </button>
        </p>
      )}
      {!data && !error ? (
        <Loading inline label="Cargando opciones…" />
      ) : (
        <>
          {eligible && data?.canParticipate && (
            <div className="event-interest-buttons">
              {choices.map(([key, label]) => (
                <button
                  key={key}
                  className="secondary small follow-button"
                  aria-pressed={!!data[key]}
                  disabled={busy}
                  onClick={() => set(key, !data[key])}
                >
                  {icon(key)}
                  {label}
                </button>
              ))}
            </div>
          )}
          {data?.going && (
            <small>
              Expresa intención de asistir.
              {event.participation === 'invitation'
                ? ' No reemplaza la invitación del organizador.'
                : ''}
            </small>
          )}
        </>
      )}
    </div>
  );
}
export function EventCounts({ id, token }) {
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    setData(null);
    setError('');
    api('/events/' + id + '/participation-counts', { token })
      .then((r) => {
        if (alive) setData(r.data);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [id, token, retry]);
  return (
    <details className="question-card">
      <summary>Interés y asistencia prevista</summary>
      {error ? (
        <p role="alert">{error}</p>
      ) : data ? (
        <p>
          {data.interested} personas interesadas · {data.going} con intención de asistir
        </p>
      ) : (
        <Loading label="Consultando conteos…" />
      )}
      <p>Son intenciones, no inscripciones ni asistencia confirmada.</p>
      <button className="text-button" onClick={() => setRetry((n) => n + 1)}>
        Actualizar conteos
      </button>
    </details>
  );
}
export default function MyEvents() {
  const { token } = useContext(SessionContext),
    [view, setView] = useState('upcoming'),
    [page, setPage] = useState(1),
    [data, setData] = useState(null),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    setData(null);
    setError('');
    api('/events/mine?' + new URLSearchParams({ view, page }), { token })
      .then((r) => {
        if (alive) setData(r);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [token, view, page, retry]);
  async function remove(id) {
    setBusy(true);
    try {
      await api('/events/' + id + '/participation', {
        token,
        method: 'PUT',
        body: { status: 'withdrawn' },
      });
      changed();
      setRetry((n) => n + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="public-events-page my-events-page personal-page">
      <h1>Mis eventos</h1>
      <p>Eventos en los que expresaste interés o intención de asistir.</p>
      <a href="#/eventos">Explorar eventos</a>
      <label>
        Mostrar
        <select
          aria-label="Mostrar eventos personales"
          value={view}
          onChange={(e) => {
            setView(e.target.value);
            setPage(1);
          }}
        >
          <option value="upcoming">Próximos eventos</option>
          <option value="history">Historial y no disponibles</option>
        </select>
      </label>
      <button className="text-button" onClick={() => setRetry((n) => n + 1)}>
        Actualizar
      </button>
      {error && <p role="alert">{error}</p>}
      {!data && !error ? (
        <Loading label="Cargando mis eventos…" />
      ) : (
        data && (
          <>
            {data.data.length ? (
              data.data.map((p) => (
                <article className="detail-section" key={p.eventId}>
                  <h2>
                    {p.event ? (
                      <a href={'#/evento/' + p.eventId}>{p.event.title}</a>
                    ) : (
                      'Evento no disponible'
                    )}
                  </h2>
                  {p.event && <p>{dateLabel(p.event.startsAt)}</p>}
                  <p>
                    {p.pending
                      ? labels[p.status]
                      : p.event?.eventStatus === 'cancelled'
                        ? 'Evento cancelado'
                        : p.event
                          ? 'Evento iniciado o finalizado · intención conservada'
                          : 'Conservamos tu registro sin mostrar información privada.'}
                  </p>
                  {!p.pending && p.event && (
                    <small>
                      Es una expresión de interés o intención, no una confirmación de asistencia.
                    </small>
                  )}
                  <button className="text-button" disabled={busy} onClick={() => remove(p.eventId)}>
                    Quitar de mis eventos
                  </button>
                </article>
              ))
            ) : (
              <PersonalEmpty
                title={
                  view === 'upcoming'
                    ? 'Aún no has marcado eventos próximos'
                    : 'Todavía no hay eventos en tu historial'
                }
                href={view === 'upcoming' ? '#/eventos' : undefined}
                action="Explorar eventos"
              >
                {view === 'upcoming'
                  ? 'Cuando marques “Me interesa” o “Voy a asistir” en un evento próximo, aparecerá aquí. Son expresiones de interés o intención, no una confirmación de asistencia.'
                  : 'Los eventos pasados conservan tu elección; esto no equivale a asistencia confirmada.'}
              </PersonalEmpty>
            )}
            {(page > 1 || data.pagination.total > 20) && (
              <nav className="pagination" aria-label="Páginas de mis eventos">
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
