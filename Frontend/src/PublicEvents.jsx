import BibleVerse from './BibleVerse';
import { imageProps } from './imageDelivery';
import Loading from './Loading';
import ShareButton from './ShareButton';
import EventInterestCount from './EventInterestCount';
import { SessionContext } from './Membership';
import { api } from './api';
import { EventParticipation } from './EventParticipation';
import React, { useContext, useEffect, useRef, useState } from 'react';
import usePublic from './usePublic';
import Photos, { imagePosition } from './Photos';
import { frames, frameStyle } from './mediaFrames';
import { catalog } from './catalog';
import { categories, modalities, participations } from './eventForm';
import './PublicEvents.css';
import './EventRefinement.css';
const eventReturns = new Map();
const publicDate = (value) =>
  value
    ? new Intl.DateTimeFormat('es-CL', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Etc/GMT+3',
      }).format(new Date(value))
    : 'Fecha por definir';
const web = (v) => /^https?:\/\//i.test(v || '');
const defaults = {
  sort: 'recommended',
  q: '',
  view: 'all',
  dateFrom: '',
  dateTo: '',
  commune: '',
  category: '',
  audience: '',
};
const params = (values) => new URLSearchParams(Object.entries(values).filter(([, v]) => v !== ''));
const mediaStyle = (cover) => ({ '--event-frame-ratio': frames[cover?.frame]?.ratio || 1.5 });
function read(route) {
  const q = new URLSearchParams(route.split('?')[1]);
  return {
    ...Object.fromEntries(Object.entries(defaults).map(([k, v]) => [k, q.get(k) || v])),
    page: q.get('page') || '1',
  };
}
function Icon({ type }) {
  const paths = {
    date: 'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2ZM7 14h3m4 0h3m-10 3h3',
    pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    arrow: 'M4 12h16m-6-6 6 6-6 6',
  };
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[type]} />
    </svg>
  );
}
function ContactIcon({ type }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {type === 'website' ? (
        <>
          <circle cx="12" cy="12" r="9" />
          <ellipse cx="12" cy="12" rx="4" ry="9" />
          <path d="M3 12h18M5 6.5h14M5 17.5h14" />
        </>
      ) : type === 'instagram' ? (
        <>
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r=".8" fill="currentColor" />
        </>
      ) : type === 'facebook' ? (
        <path
          fill="currentColor"
          stroke="none"
          d="M14 22v-9h3l.5-4H14V7c0-1.2.4-2 2-2h2V1.4A25 25 0 0 0 15 1c-3 0-5 1.8-5 5v3H7v4h3v9z"
        />
      ) : type === 'youtube' ? (
        <>
          <rect x="2" y="5" width="20" height="14" rx="4" />
          <path d="m10 9 5 3-5 3z" fill="currentColor" />
        </>
      ) : type === 'email' ? (
        <>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m4 7 8 6 8-6" />
        </>
      ) : (
        <path d="M7 3h3l2 5-2 2a15 15 0 0 0 4 4l2-2 5 2v3c0 1.1-.9 2-2 2A16 16 0 0 1 5 5c0-1.1.9-2 2-2Z" />
      )}
    </svg>
  );
}
function Cancelled({ event }) {
  return event.eventStatus === 'cancelled' ? (
    <div className="notice error" role="status">
      <strong>Evento cancelado</strong>
      {event.cancellationReason && <p>{event.cancellationReason}</p>}
    </div>
  ) : null;
}
function CardCover({ cover }) {
  const [failed, setFailed] = useState(false);
  return web(cover?.url) && !failed ? (
    <div className="event-card-media" style={mediaStyle(cover)}>
      <img
        loading="lazy"
        {...imageProps(cover.url, 640, '(max-width:650px) 100vw, 50vw')}
        decoding="async"
        alt=""
        style={{ ...frameStyle(cover), ...imagePosition(cover) }}
        onError={() => setFailed(true)}
      />
    </div>
  ) : null;
}
function Cards({ events, back = '/eventos' }) {
  return (
    <div className="events-public-grid">
      {events.map((e) => (
        <article className="event-public-card" key={e._id}>
          <a
            className="event-card-link"
            href={'#/evento/' + e._id + '?volver=' + encodeURIComponent(back)}
            aria-labelledby={'event-title-' + e._id}
          >
            <CardCover key={e.cover?.url} cover={e.cover} />
            <div className="event-card-body">
              <div className="event-card-top">
                <span className="event-category">{categories[e.category]}</span>
                {e.eventStatus === 'cancelled' ? (
                  <span className="event-status event-cancelled">Evento cancelado</span>
                ) : e.displayStatus === 'finished' ? (
                  <span className="event-status">Evento Finalizado</span>
                ) : (
                  <span className="event-card-modality">{modalities[e.modality]}</span>
                )}
              </div>
              <h2 id={'event-title-' + e._id}>{e.title}</h2>
              <div className="event-card-facts">
                <p>
                  <Icon type="date" />
                  <time dateTime={e.startsAt}>{publicDate(e.startsAt)}</time>
                </p>
                <p>
                  <Icon type="pin" />
                  <span>
                    {e.modality === 'online'
                      ? 'Encuentro en línea'
                      : e.location?.commune || e.venue || 'Consulta el lugar en la ficha'}
                  </span>
                </p>
              </div>
              <div className="event-card-owner">
                <p className="event-card-organizer">
                  Organiza <strong>{e.organizer.name}</strong>
                </p>
                {e.organizer.type === 'community' && (
                  <p className="event-card-church">{e.church.name}</p>
                )}
                {back.startsWith('/iglesia/') && back !== '/iglesia/' + e.churchId && (
                  <span className="event-status">Esta iglesia colabora</span>
                )}
              </div>
              <div className="event-card-footer">
                <span>{participations[e.participation]}</span>
                <span className="event-card-action">
                  Ver evento <Icon type="arrow" />
                </span>
              </div>
            </div>
          </a>
        </article>
      ))}
    </div>
  );
}
export function UpcomingEvents({ churchId, communityId, onAvailability }) {
  const query = params({
      view: 'upcoming',
      limit: 2,
      ...(communityId ? { communityId } : { associatedChurchId: churchId }),
    }),
    { data, error, retry } = usePublic('/events?' + query);
  useEffect(() => {
    onAvailability?.(!data || !!error || data.data.length > 0);
  }, [data, error, onAvailability]);
  if (error)
    return (
      <p role="alert">
        No pudimos cargar los próximos eventos.{' '}
        <button className="text-button" onClick={retry}>
          Reintentar eventos
        </button>
      </p>
    );
  if (!data) return <Loading label="Consultando próximos eventos…" />;
  if (!data.data.length) return null;
  const back = communityId ? '/comunidad/' + communityId : '/iglesia/' + churchId;
  return (
    <section className="detail-section linked-events-section" aria-label="Próximos eventos">
      <h2>Próximos eventos</h2>
      <Cards events={data.data} back={back} />
      {data.pagination.total > 2 && (
        <a
          href={
            '#/eventos?' + params(communityId ? { communityId } : { associatedChurchId: churchId })
          }
        >
          Ver todos los eventos →
        </a>
      )}
    </section>
  );
}
export default function PublicEvents({ route }) {
  const { token } = useContext(SessionContext),
    selected = read(route),
    raw = new URLSearchParams(route.split('?')[1]),
    scope = Object.fromEntries(
      ['churchId', 'communityId', 'associatedChurchId']
        .filter((k) => raw.has(k))
        .map((k) => [k, raw.get(k)]),
    ),
    [draft, setDraft] = useState(selected),
    heading = useRef(null),
    { data, error, retry } = usePublic(
      '/events?' + params({ ...selected, ...scope, limit: 12 }),
      token,
    );
  useEffect(() => {
    setDraft(read(route));
    if (!eventReturns.has(route)) heading.current?.focus();
  }, [route]);
  useEffect(() => {
    if (!data || !eventReturns.has(route)) return;
    const y = eventReturns.get(route);
    let first, second, timer, observer;
    const restore = () => window.scrollTo({ top: y, behavior: 'instant' }),
      stop = () => {
        observer?.disconnect();
        clearTimeout(timer);
        window.removeEventListener('wheel', stop);
        window.removeEventListener('touchstart', stop);
        window.removeEventListener('pointerdown', stop);
        window.removeEventListener('keydown', stop);
      };
    first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        restore();
        eventReturns.delete(route);
        if (window.ResizeObserver) {
          observer = new ResizeObserver(restore);
          observer.observe(document.querySelector('.event-results'));
        }
        timer = setTimeout(stop, 2000);
        window.addEventListener('wheel', stop, { passive: true });
        window.addEventListener('touchstart', stop, { passive: true });
        window.addEventListener('pointerdown', stop);
        window.addEventListener('keydown', stop);
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
      stop();
    };
  }, [data, route]);
  function remember(e) {
    if (!e.target.closest('a[href^="#/evento/"]')) return;
    if (eventReturns.size >= 20) eventReturns.delete(eventReturns.keys().next().value);
    eventReturns.set(route, window.scrollY);
  }
  function navigate(v) {
    location.hash = '/eventos?' + params({ ...v, ...scope });
  }
  const field = (key, label, type = 'text', extra = {}) => (
    <label>
      {label}
      <input
        type={type}
        value={draft[key]}
        maxLength={200}
        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
        {...extra}
      />
    </label>
  );
  const applied = Object.keys(defaults).filter((k) => selected[k] !== defaults[k]),
    filters = applied,
    secondary = filters.filter((k) => !['q', 'commune'].includes(k)),
    dirty = Object.keys(defaults).some((k) => draft[k] !== selected[k]),
    labels = {
      sort: 'Orden',
      q: 'Nombre',
      commune: 'Comuna',
      category: 'Categoría',
      audience: 'Público',
      dateFrom: 'Desde',
      dateTo: 'Hasta',
      view: 'Periodo',
    },
    value = (k) =>
      k === 'sort'
        ? selected[k] === 'date'
          ? 'Por fecha'
          : 'Recomendados'
        : k === 'category'
          ? categories[selected[k]]
          : k === 'view'
            ? selected[k] === 'past'
              ? 'Últimos 3 días'
              : selected[k] === 'upcoming'
                ? 'Próximos eventos'
                : 'Próximos y recientes'
            : selected[k];
  function clear() {
    navigate({ ...defaults, page: 1 });
  }
  return (
    <main className="public-events-page events-directory" onClickCapture={remember}>
      <section className="events-intro">
        <span className="eyebrow">VIDA EN COMUNIDAD</span>
        <h1 ref={heading} tabIndex={-1}>
          Eventos
        </h1>
        <p>Descubre encuentros, talleres y actividades para compartir.</p>
      </section>
      <form
        className="event-search-panel"
        aria-label="Buscar y filtrar eventos"
        onInvalidCapture={(e) => {
          const panel = e.target.closest('details');
          if (panel) panel.open = true;
        }}
        onSubmit={(e) => {
          e.preventDefault();
          navigate({
            ...draft,
            q: draft.q.trim(),
            commune: draft.commune.trim(),
            audience: draft.audience.trim(),
            page: 1,
          });
        }}
      >
        <div className="event-search-primary">
          {field('q', 'Nombre del evento', 'search', { placeholder: '¿Qué evento buscas?' })}
          {field('commune', 'Comuna', 'text', {
            placeholder: 'Cualquier comuna',
            list: 'event-communes',
          })}
          <datalist id="event-communes">
            {catalog.communes.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <button className="primary" type="submit">
            Buscar eventos <Icon type="arrow" />
          </button>
        </div>
        <details className="event-search-more">
          <summary>
            Más filtros{secondary.length > 0 ? ' · ' + secondary.length + ' activos' : ''}
          </summary>
          <div className="event-search-grid">
            <label>
              Ordenar por
              <select
                aria-label="Ordenar eventos"
                value={draft.sort}
                onChange={(e) => setDraft({ ...draft, sort: e.target.value })}
              >
                <option value="recommended">Recomendados</option>
                <option value="date">Por fecha (más próximos primero)</option>
              </select>
              <small>
                Elige recomendaciones para priorizar afinidad, o por fecha para ver primero los
                eventos más próximos.
              </small>
            </label>
            <label>
              Periodo
              <select
                aria-label="Periodo"
                value={draft.view}
                onChange={(e) => setDraft({ ...draft, view: e.target.value })}
              >
                <option value="upcoming">Próximos eventos</option>
                <option value="past">Finalizados en los últimos 3 días</option>
                <option value="all">Próximos y recién finalizados</option>
              </select>
            </label>
            <label>
              Categoría
              <select
                aria-label="Categoría"
                value={draft.category}
                onChange={(e) => setDraft({ ...draft, category: e.target.value })}
              >
                <option value="">Todas las categorías</option>
                {Object.entries(categories).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            {field('dateFrom', 'Desde', 'date', { max: draft.dateTo || undefined })}
            {field('dateTo', 'Hasta', 'date', { min: draft.dateFrom || undefined })}
            {field('audience', 'Público destinatario', 'text', {
              placeholder: 'Por ejemplo: Jóvenes',
              'aria-describedby': 'event-audience-hint',
            })}
            <small id="event-audience-hint">Escribe el público informado por el organizador.</small>
          </div>
        </details>
        {dirty && (
          <p className="event-search-pending" role="status">
            Tienes cambios sin aplicar. Pulsa Buscar eventos.
          </p>
        )}
      </form>
      {Object.keys(scope).length > 0 && (
        <p className="event-scope">
          Eventos de la iglesia o comunidad seleccionada. <a href="#/eventos">Ver todos</a>
        </p>
      )}
      <section
        className="event-results"
        aria-label="Resultados de eventos"
        aria-busy={!data && !error}
      >
        <div className="event-results-heading">
          <div>
            <h2>
              {selected.view === 'past'
                ? 'Finalizados en los últimos 3 días'
                : selected.view === 'all'
                  ? 'Próximos y recién finalizados'
                  : 'Próximos eventos'}
            </h2>
            <p role="status">
              {error
                ? 'Búsqueda no disponible'
                : !data
                  ? 'Buscando eventos…'
                  : `${data.pagination.total} ${data.pagination.total === 1 ? 'evento encontrado' : 'eventos encontrados'}`}
            </p>
          </div>
          {applied.length > 0 && (
            <button className="text-button" onClick={clear}>
              Limpiar filtros
            </button>
          )}
        </div>
        {filters.length > 0 && (
          <div className="event-filter-chips" aria-label="Filtros aplicados">
            {filters.map((k) => (
              <button
                key={k}
                type="button"
                aria-label={'Quitar filtro ' + labels[k] + ': ' + value(k)}
                onClick={() => navigate({ ...selected, [k]: defaults[k], page: 1 })}
              >
                {labels[k]}: {value(k)} <span aria-hidden="true">×</span>
              </button>
            ))}
          </div>
        )}
        {error ? (
          <div className="notice error" role="alert">
            No pudimos consultar los eventos. {error.message}{' '}
            <button className="secondary" onClick={retry}>
              Reintentar
            </button>
          </div>
        ) : !data ? (
          <Loading label="Cargando eventos…" />
        ) : (
          <>
            {data.data.length ? (
              <Cards events={data.data} back={route} />
            ) : (
              <div className="event-empty">
                <Icon type="date" />
                <h2>No hay eventos con estos filtros</h2>
                <p>Prueba otra fecha o comuna, o elimina los filtros.</p>
                {applied.length > 0 && (
                  <button className="secondary" onClick={clear}>
                    Limpiar filtros
                  </button>
                )}
              </div>
            )}
            {data.pagination.pages > 1 && (
              <nav className="pagination" aria-label="Páginas de eventos">
                <button
                  className="secondary"
                  disabled={+selected.page <= 1}
                  onClick={() => navigate({ ...selected, page: +selected.page - 1 })}
                >
                  Anterior
                </button>
                <span>
                  Página {selected.page} de {data.pagination.pages}
                </span>
                <button
                  className="secondary"
                  disabled={+selected.page >= data.pagination.pages}
                  onClick={() => navigate({ ...selected, page: +selected.page + 1 })}
                >
                  Siguiente
                </button>
              </nav>
            )}
          </>
        )}
      </section>
    </main>
  );
}
export function PublicEvent({ route }) {
  const { token } = useContext(SessionContext);
  const id = route.split('?')[0].slice('/evento/'.length),
    q = new URLSearchParams(route.split('?')[1]),
    candidate = q.get('volver') || '',
    back = /^\/(eventos(?:\?|$)|iglesia\/[a-f\d]{24}$|comunidad\/[a-f\d]{24}$)/i.test(candidate)
      ? candidate
      : '/eventos',
    heading = useRef(null),
    [failedCover, setFailedCover] = useState(''),
    { data, error, retry } = usePublic('/events/' + encodeURIComponent(id)),
    e = data?.data;
  useEffect(() => {
    if (e || error) heading.current?.focus();
  }, [e, error]);
  useEffect(() => {
    if (!e?._id || !token) return;
    let recorded = false;
    const record = () => {
      if (recorded || document.hidden) return;
      recorded = true;
      api('/events/' + e._id + '/view', { token, method: 'POST', body: {} }).catch(() => {});
    };
    record();
    document.addEventListener('visibilitychange', record);
    return () => document.removeEventListener('visibilitychange', record);
  }, [e?._id, token]);
  if (error) {
    const absent = [400, 404].includes(error.status);
    return (
      <main className="public-events-page">
        <h1 ref={heading} tabIndex={-1}>
          {absent ? 'Evento no disponible' : 'No pudimos cargar el evento'}
        </h1>
        <p role={absent ? 'status' : 'alert'}>
          {absent ? 'Este evento no está disponible públicamente.' : error.message}
        </p>
        {!absent && (
          <button className="secondary" onClick={retry}>
            Reintentar evento
          </button>
        )}
        <a href={'#' + back}>Volver</a>
      </main>
    );
  }
  if (!e)
    return (
      <main className="public-events-page">
        <Loading label="Cargando evento…" />
      </main>
    );
  const hasCover = web(e.cover?.url) && e.cover.url !== failedCover,
    address = [e.location?.address, e.location?.commune, e.location?.city]
      .filter(Boolean)
      .join(', '),
    labels = {
      email: 'Correo oficial',
      phone: 'Teléfono oficial',
      website: 'Sitio web',
      instagram: 'Instagram',
      facebook: 'Facebook',
      youtube: 'YouTube',
    },
    contact = Object.entries(e.contact || {}).filter(
      ([k, v]) => labels[k] && v && (['email', 'phone'].includes(k) || web(v)),
    );
  return (
    <main className="public-events-page event-profile">
      <a className="event-back" href={'#' + back}>
        ← Volver{' '}
        {back.startsWith('/eventos')
          ? 'a eventos'
          : back.startsWith('/comunidad')
            ? 'a la comunidad'
            : 'a la iglesia'}
      </a>
      <section
        className={'event-profile-hero' + (hasCover ? ' has-cover' : '')}
        aria-label="Presentación del evento"
      >
        {hasCover && (
          <div className="event-profile-media" style={mediaStyle(e.cover)}>
            <Photos
              label="Portada del evento"
              onImageError={() => setFailedCover(e.cover.url)}
              media={[
                { ...e.cover, title: e.cover.title || 'Portada de ' + e.title, type: 'image' },
              ]}
            />
          </div>
        )}
        <div className="event-profile-intro">
          <div className="event-profile-meta">
            <span className="event-category">{categories[e.category]}</span>
          </div>
          <h1 ref={heading} tabIndex={-1}>
            {e.title}
          </h1>
          <p className="event-profile-organizer">
            Organiza{' '}
            <a
              href={
                (e.organizer.type === 'community' ? '#/comunidad/' : '#/iglesia/') + e.organizer._id
              }
            >
              {e.organizer.name}
            </a>
          </p>
          {e.organizer.type === 'community' && (
            <p className="event-profile-origin">
              Iglesia de origen: <a href={'#/iglesia/' + e.church._id}>{e.church.name}</a>
            </p>
          )}
          <Cancelled event={e} />
          {e.displayStatus === 'finished' && <p className="event-status">Evento Finalizado</p>}
          <div className="event-profile-facts" aria-label="Fecha y lugar">
            <div>
              <Icon type="date" />
              <div>
                <strong>
                  <time dateTime={e.startsAt}>{publicDate(e.startsAt)}</time>
                </strong>
                {e.endsAt && (
                  <span>
                    Hasta <time dateTime={e.endsAt}>{publicDate(e.endsAt)}</time>
                  </span>
                )}
              </div>
            </div>
            <div>
              <Icon type="pin" />
              <div>
                <strong>
                  {modalities[e.modality]}
                  {e.venue ? ' · ' + e.venue : ''}
                </strong>
                {address && <span>{address}</span>}
                {web(e.onlineUrl) && (
                  <a href={e.onlineUrl} target="_blank" rel="noopener noreferrer">
                    Acceso en línea ↗
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
      <div className="event-body-grid">
        <section className="detail-section event-about">
          <h2>Sobre el evento</h2>
          <p className="preserve-lines">{e.description}</p>
          {e.audience?.length > 0 && (
            <div className="event-audience">
              <strong>Dirigido a</strong>
              <div>
                {e.audience.map((a) => (
                  <span key={a}>{a}</span>
                ))}
              </div>
            </div>
          )}
        </section>
        <div className="event-participation-panel">
          <section className="detail-section event-participation-info">
            <h2>Cómo participar</h2>
            <strong className="event-status">{participations[e.participation]}</strong>
            {e.participationConditions && (
              <p className="preserve-lines">{e.participationConditions}</p>
            )}
            {e.registrationInstructions && (
              <p className="preserve-lines">{e.registrationInstructions}</p>
            )}
            {web(e.registrationUrl) && (
              <p>
                <a
                  className="secondary"
                  href={e.registrationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Consultar inscripción oficial ↗
                </a>
              </p>
            )}
            {contact.length > 0 && (
              <div className="event-contact-icons" aria-label="Contacto oficial">
                {contact.map(([k, v]) => (
                  <a
                    key={k}
                    href={
                      k === 'email'
                        ? 'mailto:' + v
                        : k === 'phone'
                          ? 'tel:' + v.replace(/[^+\d]/g, '')
                          : v
                    }
                    aria-label={labels[k]}
                    title={labels[k]}
                    {...(!['email', 'phone'].includes(k)
                      ? { target: '_blank', rel: 'noopener noreferrer' }
                      : {})}
                  >
                    <ContactIcon type={k} />
                  </a>
                ))}
              </div>
            )}
          </section>
          <div className="event-profile-actions">
            <div className="event-interest-summary">
              <EventInterestCount key={e._id} id={e._id} />
            </div>
            <EventParticipation key={e._id} event={e} />
            <ShareButton key={e._id + '-share'} path={'/evento/' + e._id} title={e.title} />
          </div>
        </div>
      </div>
      <div className="event-extra-inline">
        <CollaborationPublic event={e} />
      </div>
    </main>
  );
}
function CollaborationPublic({ event: e }) {
  return (
    <>
      {e.openCollaboration && (
        <div className="event-collaboration-inline">
          <strong>Invitación abierta a otras iglesias</strong>
        </div>
      )}
      {e.collaborators?.length > 0 && (
        <div className="event-collaboration-inline">
          <strong>Iglesias colaboradoras</strong>
<BibleVerse place="collaboration" />
          <ul>
            {e.collaborators.map((c) => (
              <li key={c._id}>
                <a href={'#/iglesia/' + c._id}>{c.name}</a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
