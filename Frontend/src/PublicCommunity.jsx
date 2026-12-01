import ResourceVideo from './ResourceVideo';
import CommunityContact from './CommunityContact';
import { sectionOf, cardPhoto } from './mediaPlacement';
import MeetingSummary from './MeetingSummary';
import './PublicProfiles.css';
import Loading from './Loading';
import usePublic from './usePublic';
import { UpcomingEvents } from './PublicEvents';
import React, { useEffect, useRef, useState } from 'react';
import Photos, { imagePosition } from './Photos';
import { frameStyle } from './mediaFrames';
import { communityTypes } from './linkedCommunityCatalog';
const web = (value) => /^https?:\/\//i.test(value || '');
const labels = {
  website: 'Sitio web',
  instagram: 'Instagram',
  facebook: 'Facebook',
  youtube: 'YouTube',
  email: 'Correo oficial',
  phone: 'Teléfono oficial',
};
export function LinkedCommunityCards({ churchId, onAvailability }) {
  const [page, setPage] = useState(1),
    { data, error, retry } = usePublic(
      '/communities?' + new URLSearchParams({ churchId, page, limit: 6 }),
    );
  useEffect(() => {
    onAvailability?.(!data || !!error || data.data.length > 0);
  }, [data, error, onAvailability]);
  if (error)
    return (
      <div className="notice error" role="alert">
        No pudimos consultar las comunidades vinculadas.{' '}
        <button className="text-button" onClick={retry}>
          Reintentar comunidades
        </button>
      </div>
    );
  if (!data) return <Loading label="Consultando comunidades vinculadas…" />;
  if (!data.data.length)
    return page > 1 ? (
      <button className="text-button" onClick={() => setPage(1)}>
        Volver a las comunidades disponibles
      </button>
    ) : null;
  return (
    <section className="detail-section linked-public-section" aria-label="Comunidades vinculadas">
      <h2>Comunidades vinculadas</h2>
      <div
        className={
          'linked-public-grid' + (data.pagination.total === 1 ? ' linked-public-grid--single' : '')
        }
      >
        {data.data.map((c) => {
          const logo = c.media?.find(
              (m) =>
                m.type === 'image' &&
                web(m.url) &&
                (m.category === 'logo' || sectionOf(m, true) === 'logo'),
            ),
            photo =
              logo ||
              cardPhoto(c.media) ||
              c.media?.find((m) => !m.section && m.type === 'image' && web(m.url));
          return (
            <article
              className={'linked-public-card' + (photo ? ' linked-public-card--has-photo' : '')}
              key={c._id}
            >
              {photo && (
                <img
                  loading="lazy"
                  src={photo.url}
                  alt={photo.title || ''}
                  style={{
                    ...frameStyle(photo),
                    ...imagePosition(photo),
                    objectFit: logo ? 'contain' : 'cover',
                  }}
                />
              )}
              <div>
                <span className="eyebrow">{communityTypes[c.type] || 'Comunidad'}</span>
                <h3>
                  <a href={'#/comunidad/' + c._id}>{c.name}</a>
                </h3>
                {c.description && (
                  <p>
                    {c.description.length > 180 ? c.description.slice(0, 177) + '…' : c.description}
                  </p>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {data.pagination.pages > 1 && (
        <nav className="pagination" aria-label="Páginas de comunidades vinculadas">
          <button className="secondary" disabled={page === 1} onClick={() => setPage((n) => n - 1)}>
            Anterior
          </button>
          <span>
            Página {page} de {data.pagination.pages}
          </span>
          <button
            className="secondary"
            disabled={page >= data.pagination.pages}
            onClick={() => setPage((n) => n + 1)}
          >
            Siguiente
          </button>
        </nav>
      )}
    </section>
  );
}
export default function PublicCommunity({ id }) {
  const { data, error, retry } = usePublic('/communities/' + encodeURIComponent(id)),
    heading = useRef(null),
    c = data?.data;
  useEffect(() => {
    if (c || error) heading.current?.focus();
  }, [c, error]);
  const unavailable = error && [400, 404].includes(error.status);
  if (error)
    return (
      <main className="public-linked-page">
        <h1 ref={heading} tabIndex={-1}>
          {unavailable ? 'Comunidad no disponible' : 'No pudimos cargar la comunidad'}
        </h1>
        <p role={unavailable ? 'status' : 'alert'}>
          {unavailable ? 'Esta comunidad no está disponible públicamente.' : error.message}
        </p>
        {!unavailable && (
          <button className="secondary" onClick={retry}>
            Reintentar comunidad
          </button>
        )}
        <p>
          <a href="#/explorar">Volver a buscar iglesias</a>
        </p>
      </main>
    );
  if (!c)
    return (
      <main className="public-linked-page">
        <Loading label="Cargando comunidad…" />
      </main>
    );
  const l =
      c.location?.mode === 'church'
        ? c.location.resolved
        : c.location?.mode === 'custom'
          ? c.location.custom
          : null,
    point = l?.coordinates?.coordinates,
    address = l && [l.address, l.commune, l.city, l.region].filter(Boolean).join(', '),
    media = (c.media || []).filter((m) => web(m.url)),
    contact = Object.entries(c.contact || {}).filter(
      ([k, v]) => v && labels[k] && (['email', 'phone'].includes(k) || web(v)),
    );
  const sectionMedia = (section) => media.filter((m) => sectionOf(m, true) === section),
    gallery = (section) =>
      sectionMedia(section).length > 0 && (
        <>
          <Photos media={sectionMedia(section)} />
          {sectionMedia(section)
            .filter((m) => m.type === 'video')
            .map((m, i) => (
              <ResourceVideo key={i} media={m} />
            ))}
        </>
      );
  return (
    <main className="public-linked-page">
      <a href={'#/iglesia/' + c.churchId}>← Volver a la iglesia</a>
      <div
        className={
          'linked-public-heading' + (sectionMedia('logo').length ? ' linked-heading-with-logo' : '')
        }
      >
        {sectionMedia('logo').length > 0 && (
          <div className="community-logo">
            <Photos media={sectionMedia('logo')} />
          </div>
        )}
        <div className="linked-heading-copy">
          <span className="eyebrow">{communityTypes[c.type] || 'Comunidad'}</span>
          <h1 ref={heading} tabIndex={-1}>
            {c.name}
          </h1>
          <a href={'#/iglesia/' + c.churchId}>Comunidad de {c.church.name}</a>
        </div>
      </div>
      {gallery('banner')}
      {(c.description || sectionMedia('activities').length > 0) && (
        <section className="detail-section" aria-label="Sobre la comunidad">
          <h2>Sobre la comunidad</h2>
          {gallery('activities')}
          <p className="preserve-lines">{c.description}</p>
        </section>
      )}
      <div className="linked-public-facts">
        {(address || point?.length === 2 || sectionMedia('facilities').length > 0) && (
          <section className="detail-section">
            <h2>Ubicación habitual</h2>
            {gallery('facilities')}
            {address && <p>{address}</p>}
            {point?.length === 2 && (
              <a
                className="secondary"
                href={
                  'https://www.google.com/maps/dir/?api=1&destination=' +
                  [point[1], point[0]].join(',')
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                Cómo llegar ↗
              </a>
            )}
          </section>
        )}
        {contact.length > 0 && (
          <section className="detail-section">
            <h2>Contacto oficial</h2>
            <CommunityContact contact={c.contact} />
          </section>
        )}
        {c.audience?.length > 0 && (
          <section className="detail-section">
            <h2>¿A quién está dirigida?</h2>
            <div className="detail-tags">
              {c.audience.map((v, i) => (
                <span key={i}>{v}</span>
              ))}
            </div>
          </section>
        )}
        {c.leaders?.length > 0 && (
          <section className="detail-section">
            <h2>Responsables</h2>
            {c.leaders.map((l, i) => (
              <div className="meeting-compact" key={i}>
                <strong>{l.name}</strong>
                {l.role && <p>{l.role}</p>}
              </div>
            ))}
          </section>
        )}
      </div>
      {(c.schedules?.meetings?.length > 0 || sectionMedia('meetings').length > 0) && (
        <section className="detail-section">
          <h2>Reuniones y horarios</h2>
          {gallery('meetings')}
          <MeetingSummary meetings={c.schedules.meetings} />
        </section>
      )}
      {sectionMedia('gallery').length > 0 && (
        <section className="detail-section linked-public-media" aria-label="Fotos y videos">
          <Photos media={sectionMedia('gallery')} />
          {sectionMedia('gallery')
            .filter((m) => m.type === 'video')
            .map((m, i) => (
              <ResourceVideo key={i} media={m} />
            ))}
        </section>
      )}
      <UpcomingEvents communityId={c._id} />
    </main>
  );
}
