import './AdminPanels.css';
import PersonalEmpty from './PersonalEmpty';
import Loading from './Loading';
import { openNotification, notificationHref } from './notificationActions';
import React, { useContext, useEffect, useState } from 'react';
import { api, storage } from './api';
import { SessionContext } from './Membership';
export const visitDate = (value) =>
  new Intl.DateTimeFormat('es-CL', {
    timeZone: 'Etc/GMT+3',
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date(value));
const changed = () => window.dispatchEvent(new Event('visits-changed'));
const status = {
  sent: 'Aviso enviado',
  received: 'Recepción confirmada',
  cancelled: 'Cancelado',
  completed: 'Finalizado',
};
function ErrorBox({ error }) {
  return error ? (
    <p className="notice error" role="alert">
      {error}
    </p>
  ) : null;
}
export function VisitRequest({ church }) {
  const { user, token } = useContext(SessionContext),
    key = 'visit-draft-' + church._id + '-' + (user?.id || 'guest'),
    [draft, setDraft] = useState(
      () =>
        storage.get(key) ||
        storage.get('visit-draft-' + church._id + '-guest') || {
          optionKey: '',
          message: '',
          requestReply: false,
        },
    ),
    [opened, setOpened] = useState(
      () => !!storage.get(key) || !!storage.get('visit-draft-' + church._id + '-guest'),
    ),
    [options, setOptions] = useState(null),
    [reload, setReload] = useState(0),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [sent, setSent] = useState(false);
  useEffect(() => {
    if (!opened) return;
    let alive = true;
    setOptions(null);
    api('/churches/' + church._id + '/visit-options')
      .then((r) => {
        if (alive) setOptions(r);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [opened, reload, church._id]);
  function edit(patch) {
    const next = { ...draft, ...patch };
    setDraft(next);
    storage.set(key, next);
  }
  async function submit(e) {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await api('/churches/' + church._id + '/visits', {
        token,
        method: 'POST',
        body: { ...draft, startsAt: selected.startsAt, version: options.version },
      });
      storage.remove(key);
      storage.remove('visit-draft-' + church._id + '-guest');
      setSent(true);
      changed();
    } catch (e) {
      setError(e.message);
      if (e.status === 409) {
        setReload((x) => x + 1);
        edit({ optionKey: '' });
      }
    } finally {
      setBusy(false);
    }
  }
  const selected = options?.data.find((x) => x.optionKey === draft.optionKey);

  return (
    <div className={'visit-request' + (opened ? ' is-open' : '')}>
      {!opened ? (
        <button className="primary" onClick={() => setOpened(true)}>
          Quiero visitar esta comunidad
        </button>
      ) : sent ? (
        <div className="notice" role="status">
          Tu aviso fue enviado. La comunidad puede confirmar su recepción desde la aplicación.{' '}
          <a href="#/visitas">Ver mis visitas</a>
        </div>
      ) : (
        <>
          <h3>Prepara tu visita</h3>
          <ErrorBox error={error} />
          {!options ? (
            <>
              <Loading label="Consultando reuniones…" />
              {error && (
                <button
                  className="secondary"
                  onClick={() => {
                    setError('');
                    setReload((x) => x + 1);
                  }}
                >
                  Reintentar horarios
                </button>
              )}
            </>
          ) : !options.enabled ? (
            <p>La comunidad ya no recibe avisos. Consulta sus canales oficiales.</p>
          ) : !options.data.length ? (
            <p>
              No hay horarios presenciales o híbridos de frecuencia semanal disponibles para este
              aviso. Los encuentros online o con frecuencia mensual, quincenal u ocasional se
              coordinan por los canales oficiales.
            </p>
          ) : (
            <form onSubmit={submit}>
              <label className="manage-field">
                Elige una reunión
                <select
                  aria-label="Elige una reunión"
                  required
                  value={draft.optionKey}
                  onChange={(e) => edit({ optionKey: e.target.value })}
                >
                  <option value="">Selecciona un horario</option>
                  {options.data.map((o) => (
                    <option key={o.optionKey} value={o.optionKey}>
                      {o.meeting} · {o.day}, {o.time}
                    </option>
                  ))}
                </select>
              </label>
              {selected && (
                <p className="notice">
                  Tu próxima visita sería el <strong>{visitDate(selected.startsAt)}</strong>.
                </p>
              )}
              <label className="manage-field">
                Mensaje opcional
                <textarea
                  aria-label="Mensaje opcional"
                  maxLength={1000}
                  value={draft.message}
                  onChange={(e) => edit({ message: e.target.value })}
                  placeholder="Por ejemplo: es mi primera visita y voy con mi familia."
                />
              </label>
              <label className="check-option">
                <input
                  type="checkbox"
                  checked={draft.requestReply}
                  onChange={(e) => edit({ requestReply: e.target.checked })}
                />
                Quiero una respuesta de la comunidad dentro de la aplicación
              </label>
              <p className="map-note">
                Compartiremos tu nombre, identidad espiritual y comuna indicadas en tu perfil,
                reunión y mensaje con los representantes autorizados y administradores. Los correos
                externos solo recibirán un aviso sin esos datos personales.
              </p>
              {user ? (
                <button className="primary" disabled={busy || !selected}>
                  {busy ? <Loading inline label="Enviando…" /> : 'Avisar que quiero asistir'}
                </button>
              ) : (
                <a
                  className="primary"
                  href={'#/login?visita=' + church._id}
                  onClick={() => storage.set(key, draft)}
                >
                  Iniciar sesión para avisar
                </a>
              )}
            </form>
          )}
          <button className="text-button" disabled={busy} onClick={() => setOpened(false)}>
            Cerrar formulario
          </button>
        </>
      )}
    </div>
  );
}
function VisitCard({ item, manage, token, refresh, featured }) {
  const [rescheduling, setRescheduling] = useState(false),
    [options, setOptions] = useState(null),
    [choice, setChoice] = useState(''),
    [editAttendance, setEditAttendance] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [changing, setChanging] = useState(false),
    upcoming = ['sent', 'received'].includes(item.status);
  async function act(action, extra = {}) {
    setError('');
    setBusy(true);
    try {
      await api('/visits/' + item._id + (manage ? '/manage' : ''), {
        token,
        method: 'PATCH',
        body: { action, version: item.version, ...extra },
      });
      setChanging(false);
      changed();
      refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function loadOptions() {
    setRescheduling(true);
    setOptions(null);
    setChoice('');
    try {
      setOptions(await api('/churches/' + item.church + '/visit-options'));
    } catch (e) {
      setError(e.message);
    }
  }
  async function reschedule() {
    const o = options?.data.find((x) => x.optionKey === choice);
    if (!o) return;
    setBusy(true);
    setError('');
    try {
      await api('/visits/' + item._id + '/reschedule', {
        token,
        method: 'PATCH',
        body: {
          optionKey: o.optionKey,
          startsAt: o.startsAt,
          churchVersion: options.version,
          version: item.version,
        },
      });
      setRescheduling(false);
      changed();
      refresh();
    } catch (e) {
      setError(e.message);
      if (e.status === 409) {
        setOptions(null);
        setChoice('');
        await loadOptions();
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className={'visit-card' + (featured ? ' visit-card-featured' : '')}>
      {featured && <p className="eyebrow">Tu próxima visita</p>}
      <div className="visit-card-heading">
        <h2>{item.churchName}</h2>
        <span className="status-pill">{status[item.status]}</span>
      </div>
      {manage && (
        <p>
          <strong>{item.visitorName}</strong>
          {item.requestReply ? ' · Solicita una respuesta' : ''}
          {item.read ? ' · Leído' : ' · Sin leer'}
        </p>
      )}
      <p>
        <strong>{item.meeting}</strong> · {visitDate(item.startsAt)}
      </p>
      {item.address && <p>{item.address}</p>}
      {item.frequencyNotes && <p>Indicaciones: {item.frequencyNotes}</p>}
      {manage && (
        <p>
          Identidad espiritual:{' '}
          {{
            christian: 'Cristiano/a',
            believer: 'Solo creyente en Dios',
            no_religion: 'No me identifico con una religión',
            other_religion: 'Pertenezco a otra religión',
            nonbeliever: 'No creyente',
            other: 'Otro',
          }[item.visitorIdentity] || 'No indicada'}{' '}
          · Comuna: {item.visitorCommune || 'No indicada'}
        </p>
      )}
      {item.message ? (
        <blockquote>{item.message}</blockquote>
      ) : (
        manage && <p>Sin mensaje adicional.</p>
      )}
      {manage && ['unavailable', 'unconfirmed', 'pending_direct'].includes(item.mailStatus) && (
        <p className="notice">
          {item.mailStatus === 'unavailable'
            ? 'Aviso registrado. El servidor no tiene correo configurado.'
            : 'Aviso registrado. El envío por correo no está confirmado.'}
        </p>
      )}
      {item.cancelledBy && (
        <p>Cancelado por {item.cancelledBy === 'church' ? 'la comunidad' : 'el visitante'}.</p>
      )}
      {item.updates?.length > 0 && (
        <details>
          <summary>Respuestas de la comunidad</summary>
          {item.updates.map((u, i) => (
            <p className="notice" key={i}>
              {u.text}
              <br />
              <small>{visitDate(u.at)}</small>
            </p>
          ))}
        </details>
      )}
      {item.scheduleHistory?.length > 0 && (
        <details>
          <summary>Cambios de reunión ({item.scheduleHistory.length})</summary>
          {item.scheduleHistory.map((h, i) => (
            <p key={i}>
              {h.meeting} · {visitDate(h.startsAt)}
            </p>
          ))}
        </details>
      )}
      <ErrorBox error={error} />
      {manage ? (
        <>
          {item.receivedAt && (
            <p>
              Recepción confirmada por {item.receivedByName} · {visitDate(item.receivedAt)}
            </p>
          )}
          <div className="visit-actions">
            {!item.read && (
              <button className="secondary" disabled={busy} onClick={() => act('read')}>
                Marcar como leído
              </button>
            )}
            {upcoming && (
              <>
                {item.status === 'sent' && (
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => act('receive', { message: message.trim() || undefined })}
                  >
                    Confirmar recepción
                  </button>
                )}
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => setChanging((x) => !x)}
                >
                  Informar cambio o suspensión
                </button>
              </>
            )}
          </div>
          {upcoming && (
            <label className="manage-field">
              Respuesta para el visitante (opcional)
              <textarea
                aria-label="Respuesta para el visitante (opcional)"
                maxLength={1000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
          )}
          {changing && (
            <div className="notice">
              <p>
                Explica el cambio en el mensaje. Se cancelará este aviso y se notificará al
                visitante para que pueda elegir otra reunión.
              </p>
              <button
                className="primary"
                disabled={busy || message.trim().length < 5}
                onClick={() => act('change', { message })}
              >
                Notificar cambio y cancelar aviso
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="visit-actions">
            {upcoming && new Date(item.startsAt) > new Date() && (
              <button className="primary" disabled={busy} onClick={loadOptions}>
                Cambiar reunión
              </button>
            )}
            {upcoming && (
              <button
                className="secondary"
                disabled={busy}
                onClick={() => {
                  if (
                    window.confirm('¿Cancelar este aviso? La comunidad recibirá una notificación.')
                  )
                    act('cancel');
                }}
              >
                Cancelar aviso
              </button>
            )}
            <a className="text-button" href={'#/iglesia/' + item.church}>
              Ver comunidad / elegir otra reunión
            </a>
          </div>
          {rescheduling && (
            <div className="notice">
              <h3>Cambiar reunión</h3>
              {options ? (
                <>
                  {!options.data.some(
                    (o) => o.optionKey !== item.optionKey || o.startsAt !== item.startsAt,
                  ) && <p>No hay otros horarios disponibles por ahora.</p>}
                  <label className="manage-field">
                    Nuevo horario
                    <select
                      aria-label="Nuevo horario"
                      value={choice}
                      onChange={(e) => setChoice(e.target.value)}
                    >
                      <option value="">Selecciona un horario</option>
                      {options.data
                        .filter(
                          (o) => o.optionKey !== item.optionKey || o.startsAt !== item.startsAt,
                        )
                        .map((o) => (
                          <option key={o.optionKey} value={o.optionKey}>
                            {o.meeting} · {o.day}, {o.time}
                          </option>
                        ))}
                    </select>
                  </label>
                  {options.data.some((o) => o.optionKey === choice) && (
                    <p>{visitDate(options.data.find((o) => o.optionKey === choice).startsAt)}</p>
                  )}
                  <p>Conservaremos tu mensaje y avisaremos a la comunidad.</p>
                  <button className="primary" disabled={busy || !choice} onClick={reschedule}>
                    Confirmar cambio
                  </button>
                </>
              ) : error ? (
                <button
                  className="secondary"
                  onClick={() => {
                    setError('');
                    loadOptions();
                  }}
                >
                  Reintentar horarios
                </button>
              ) : (
                <Loading label="Cargando horarios…" />
              )}
              <button
                className="text-button"
                disabled={busy}
                onClick={() => setRescheduling(false)}
              >
                Volver
              </button>
            </div>
          )}
          {item.status === 'completed' && (
            <div className="visit-followup">
              <p>
                {item.attendance === 'unknown'
                  ? '¿Pudiste visitar esta comunidad?'
                  : {
                      attended:
                        'Gracias por compartir que asististe. Esperamos que haya sido una buena visita.',
                      missed: 'Puedes elegir otra reunión cuando te acomode.',
                      dismissed: 'Recordatorio descartado.',
                    }[item.attendance]}
              </p>
              {item.attendance === 'unknown' || editAttendance ? (
                <div className="visit-actions">
                  {[
                    ['attended', 'Asistí'],
                    ['missed', 'No pude asistir'],
                    ['dismissed', 'Ahora no'],
                  ].map(([value, label]) => (
                    <button
                      className="secondary"
                      key={value}
                      disabled={busy || item.attendance === value}
                      onClick={() => {
                        setEditAttendance(false);
                        act('attendance', { attendance: value });
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : (
                <button className="text-button" onClick={() => setEditAttendance(true)}>
                  Cambiar respuesta
                </button>
              )}
              <small>Esta respuesta es privada. No cambia tu iglesia de pertenencia.</small>
            </div>
          )}
        </>
      )}
    </article>
  );
}
export default function Visits({ manage = false, history = false }) {
  const { token } = useContext(SessionContext),
    [filter, setFilter] = useState('all'),
    [view, setView] = useState(history ? 'history' : 'upcoming'),
    [churchId, setChurchId] = useState(''),
    [page, setPage] = useState(1),
    [data, setData] = useState(null),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0),
    [churches, setChurches] = useState([]);
  useEffect(() => {
    if (!manage) return;
    let alive = true;
    api('/visits/churches', { token })
      .then((r) => {
        if (alive) setChurches(r.data);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [manage, token]);
  useEffect(() => {
    let alive = true;
    setData(null);
    setError('');
    const load = () =>
      api(
        '/visits/' +
          (manage ? 'manage' : 'mine') +
          '?' +
          new URLSearchParams({
            view,
            page,
            limit: 20,
            ...(manage ? { filter } : {}),
            ...(churchId ? { churchId } : {}),
          }),
        { token },
      )
        .then((r) => {
          if (alive) setData(r);
        })
        .catch((e) => {
          if (alive) setError(e.message);
        });
    load();
    const refresh = () => {
        if (!document.hidden) load();
      },
      timer = setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    window.addEventListener('visits-changed', refresh);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('visits-changed', refresh);
    };
  }, [manage, token, view, page, churchId, retry, filter]);
  return (
    <main className={'visits-page' + (manage ? ' admin-panel' : ' personal-page')}>
      <h1>{manage ? 'Visitas' : 'Mis visitas'}</h1>
      <p>
        {manage
          ? 'Prepara la bienvenida y responde los avisos de tus comunidades.'
          : 'Consulta tus avisos, cancela una visita o revisa tu historial.'}
      </p>
      <div className="visit-actions">
        {[
          ['upcoming', 'Próximas'],
          ['history', 'Historial'],
        ].map(([v, label]) => (
          <button
            className={view === v ? 'primary' : 'secondary'}
            aria-pressed={view === v}
            key={v}
            onClick={() => {
              setView(v);
              setPage(1);
            }}
          >
            {label}
          </button>
        ))}
        <button className="text-button" onClick={() => setRetry((x) => x + 1)}>
          Actualizar
        </button>
      </div>
      {manage && view === 'upcoming' && (
        <div className="visit-actions" aria-label="Filtrar avisos">
          {[
            ['pending', 'Sin confirmar'],
            ['all', 'Todas'],
            ['week', 'Próximos 7 días'],
            ['received', 'Recepción confirmada'],
          ].map(([v, label]) => (
            <button
              key={v}
              className={filter === v ? 'primary' : 'secondary'}
              aria-pressed={filter === v}
              onClick={() => {
                setFilter(v);
                setPage(1);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {manage && (
        <details className="admin-filter-details">
          <summary>Filtrar por comunidad{churchId ? ' · Filtro seleccionado' : ''}</summary>
          <label className="manage-field">
            Comunidad
            <select
              value={churchId}
              onChange={(e) => {
                setChurchId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todas mis comunidades</option>
              {churches.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.identification.name}
                </option>
              ))}
            </select>
          </label>
        </details>
      )}
      <ErrorBox error={error} />
      {!data && !error ? (
        <Loading label="Cargando avisos…" />
      ) : data?.data.length ? (
        data.data.map((item, index) => (
          <VisitCard
            featured={!manage && view === 'upcoming' && page === 1 && index === 0}
            key={item._id}
            item={item}
            manage={manage}
            token={token}
            refresh={() => setRetry((x) => x + 1)}
          />
        ))
      ) : (
        !error && (
          <PersonalEmpty
            title={
              manage
                ? churchId || filter !== 'all'
                  ? 'No hay visitas con estos filtros'
                  : view === 'history'
                    ? 'Todavía no hay visitas anteriores'
                    : 'No hay visitas próximas'
                : view === 'history'
                  ? 'Todavía no tienes visitas anteriores'
                  : 'No tienes visitas previstas'
            }
            href={!manage && view === 'upcoming' ? '#/explorar' : undefined}
            action="Buscar iglesias"
          >
            {manage
              ? churchId || filter !== 'all'
                ? 'Cambia los filtros para consultar otros avisos.'
                : 'Los avisos de tus comunidades aparecerán aquí.'
              : view === 'history'
                ? 'Aquí podrás revisar los avisos de visitas pasadas.'
                : 'Consulta una iglesia y elige una reunión si tiene habilitados los avisos de primera visita.'}
          </PersonalEmpty>
        )
      )}
      {data && (page > 1 || data.pagination.total > 20) && (
        <div className="pagination">
          <button className="secondary" disabled={page === 1} onClick={() => setPage((x) => x - 1)}>
            Anterior
          </button>
          <span>Página {page}</span>
          <button
            className="secondary"
            disabled={page * 20 >= data.pagination.total}
            onClick={() => setPage((x) => x + 1)}
          >
            Siguiente
          </button>
        </div>
      )}
    </main>
  );
}
export function Notifications() {
  const { token } = useContext(SessionContext),
    [data, setData] = useState(null),
    [page, setPage] = useState(1),
    [retry, setRetry] = useState(0),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    setData(null);
    setError('');
    api('/notifications?page=' + page, { token })
      .then((r) => {
        if (alive) setData(r);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [token, page, retry]);
  useEffect(() => {
    const refresh = () => {
        if (!document.hidden) setRetry((x) => x + 1);
      },
      timer = setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  async function read(id) {
    setBusy(true);
    try {
      await api('/notifications/' + id + '/read', { token, method: 'PATCH' });
      changed();
      setRetry((x) => x + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="visits-page personal-page">
      <h1>Notificaciones</h1>
      <p>Solicitudes de amistad, eventos y avisos de visitas.</p>
      <button className="text-button" onClick={() => setRetry((x) => x + 1)}>
        Actualizar
      </button>
      <ErrorBox error={error} />
      {!data && !error ? (
        <Loading label="Cargando notificaciones…" />
      ) : data?.data.length ? (
        data.data.map((n) => (
          <article className="visit-card" key={n._id}>
            <h2>{n.churchName}</h2>
            <p>{n.text}</p>
            {n.source !== 'friendship' && (
              <small>
                {n.source ? 'Evento' : 'Visita'}: {visitDate(n.startsAt)}
              </small>
            )}
            <div className="visit-actions">
              <a
                className="secondary"
                href={notificationHref(n)}
                onClick={(e) =>
                  openNotification(e, n, token, setError, () => setRetry((x) => x + 1))
                }
              >
                {n.source === 'friendship'
                  ? 'Ver solicitud'
                  : n.source === 'collaboration'
                    ? 'Ver colaboración'
                    : n.source === 'event'
                      ? 'Ver evento'
                      : 'Ver avisos de visita'}
              </a>
              {!n.read ? (
                <button className="text-button" disabled={busy} onClick={() => read(n._id)}>
                  Marcar como leída
                </button>
              ) : (
                <span>Leída</span>
              )}
            </div>
          </article>
        ))
      ) : (
        !error && (
          <PersonalEmpty title="No tienes notificaciones">
            Aquí aparecerán solicitudes de amistad y novedades de eventos y visitas. Tus mensajes
            están en la ventana de chats.
          </PersonalEmpty>
        )
      )}
      {data && (page > 1 || data.pagination.total > 20) && (
        <div className="pagination">
          <button className="secondary" disabled={page === 1} onClick={() => setPage((x) => x - 1)}>
            Anterior
          </button>
          <span>
            {data.unread} sin leer · Página {page}
          </span>
          <button
            className="secondary"
            disabled={page * 20 >= data.pagination.total}
            onClick={() => setPage((x) => x + 1)}
          >
            Siguiente
          </button>
        </div>
      )}
    </main>
  );
}
