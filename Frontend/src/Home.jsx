import BibleVerse from './BibleVerse';
import { cardPhoto } from './mediaPlacement';
import { api } from './api';
import React, { useState, useEffect } from 'react';
import usePublic from './usePublic';
import Loading from './Loading';
import { imageProps } from './imageDelivery';
import { dateLabel } from './eventForm';
import './Home.css';
function Photo({ media }) {
  const [failed, setFailed] = useState(false);
  return /^https?:\/\//i.test(media?.url || '') && !failed ? (
    <img
      {...imageProps(media.url, 480, '(max-width:650px) 90vw, 40vw')}
      loading="lazy"
      decoding="async"
      alt=""
      onError={() => setFailed(true)}
    />
  ) : null;
}
function Sample({ kind }) {
  const churches = kind === 'churches',
    { data, error, retry } = usePublic(
      churches ? '/churches/search?limit=2&view=card' : '/events?view=upcoming&sort=date&limit=2',
    ),
    title = churches ? 'Iglesias para conocer' : 'Próximos eventos',
    href = churches ? '#/explorar' : '#/eventos';
  if (error)
    return (
      <p className="home-sample-status">
        No pudimos cargar {churches ? 'las iglesias' : 'los eventos'}.{' '}
        <button className="text-button" onClick={retry}>
          Reintentar
        </button>
      </p>
    );
  if (!data)
    return (
      <div className="home-sample-status">
        <Loading label={churches ? 'Consultando iglesias…' : 'Consultando eventos…'} />
      </div>
    );
  if (!data.data?.length) return null;
  return (
    <section className="home-sample" aria-label={title}>
      <div className="home-section-heading">
        <h2>{title}</h2>
        <a href={href}>Ver {churches ? 'iglesias' : 'eventos'} →</a>
      </div>
      <div className="home-sample-grid">
        {data.data.slice(0, 2).map((item) => {
          const media = churches ? cardPhoto(item.media) : item.cover,
            name = churches ? item.identification?.name : item.title;
          return (
            <a
              className="home-content-card"
              key={item._id}
              href={(churches ? '#/iglesia/' : '#/evento/') + item._id}
            >
              <Photo key={media?.url} media={media} />
              <div>
                {!churches && <time dateTime={item.startsAt}>{dateLabel(item.startsAt)}</time>}
                <h3>{name}</h3>
                <p>
                  {churches
                    ? [item.christianIdentity?.denomination, item.location?.commune]
                        .filter(Boolean)
                        .join(' · ')
                    : [item.organizer?.name, item.location?.commune].filter(Boolean).join(' · ')}
                </p>
                {item.eventStatus === 'cancelled' && <strong>Evento cancelado</strong>}
                <span>Ver {churches ? 'iglesia' : 'evento'} →</span>
              </div>
            </a>
          );
        })}
      </div>
    </section>
  );
}
function WelcomeHome({ user, art }) {
  return (
    <main className="landing-page">
      <section className="landing-hero">
        <div>
          <span className="eyebrow">COMUNIDADES CRISTIANAS</span>
          <h1>Conoce iglesias cercanas y encuentra tu comunidad cristiana</h1>
          <p>
            Consulta sus creencias, actividades y horarios. Explora también los eventos que publican
            las comunidades.
          </p>
          <BibleVerse place="home" />
          <div className="landing-actions">
            <a className="primary" href="#/explorar">
              Buscar iglesias →
            </a>
            <a className="secondary" href="#/eventos">
              Ver eventos
            </a>
          </div>
          <p className="landing-access">Puedes explorar sin crear una cuenta.</p>
        </div>
        {art}
      </section>
      <section className="landing-guide" aria-label="Qué puedes hacer en Koinonía">
        <div>
          <h2>Busca por comuna</h2>
          <p>Filtra iglesias según la ubicación y las características que te interesan.</p>
        </div>
        <div>
          <h2>Revisa antes de ir</h2>
          <p>
            Consulta horarios, contactos oficiales e instrucciones de participación en cada ficha.
          </p>
        </div>
        <div>
          <h2>{user ? 'Continúa tu búsqueda' : 'Inicia con tu cuenta'}</h2>
          <p>
            Guarda iglesias, sigue sus novedades y encuentra recomendaciones según tus preferencias.
          </p>
          {user ? <a href="#/descubrir">Ver mis recomendaciones →</a> : <a href="#/registro">Crear una cuenta →</a>}
        </div>
      </section>
      <Sample kind="churches" />
      <Sample kind="events" />
      <aside className="landing-representatives">
        <div>
          <h2>Inscribe tu iglesia</h2>
          <p>
            ¿Representas a una iglesia? Solicita su inscripción en Koinonía y comparte la
            información de tu comunidad.
          </p>
        </div>
        <a className="secondary" href="#/inscribe-tu-iglesia">
          Iniciar inscripción
        </a>
      </aside>
    </main>
  );
}
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div>
        <strong>Koinonía</strong>
        <p>Comunidades Cristianas</p>
      </div>
      <nav aria-label="Explorar desde el pie de página">
        <a href="#/explorar">Buscar iglesias</a>
        <a href="#/eventos">Eventos</a>
        <a href="#/descubrir">Para ti</a>
      </nav>
      <a href="#/">Volver al inicio ↑</a>
    </footer>
  );
}

function ChurchLink({ church }) {
  const media = cardPhoto(church.media);
  return (
    <a className="home-content-card" href={'#/iglesia/' + church._id}>
      <Photo media={media} />
      <div>
        <h3>{church.identification.name}</h3>
        {church.location?.commune && <p>{church.location.commune}</p>}
        <span>Ver iglesia →</span>
      </div>
    </a>
  );
}
export default function Home({ user, token, art }) {
  const [result, setResult] = useState(null),
    [error, setError] = useState(''),
    [page, setPage] = useState(1),
    [retry, setRetry] = useState(0),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    setResult(null);
    setError('');
    if (!user || !token) return;
    setBusy(true);
    api('/users/me/home?page=' + page, { token })
      .then((r) => {
        if (live) setResult({ id: user.id, data: r.data });
      })
      .catch((e) => {
        if (live) setError(e.message);
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [user?.id, user?.membershipChurch, token, page, retry]);
  if (!user || !token) return <WelcomeHome user={user} art={art} />;
  const data = result?.id === user.id ? result.data : null;
  if (!data)
    return (
      <main className="landing-page">
        {error ? (
          <>
            <h1>No pudimos cargar tu inicio</h1>
            <p role="alert">{error}</p>
            <button className="secondary" onClick={() => setRetry((n) => n + 1)}>
              Reintentar
            </button>
            <a href="#/explorar">Buscar iglesias</a>
          </>
        ) : (
          <Loading label="Preparando tu inicio…" />
        )}
      </main>
    );
  if (!data.personalized) return <WelcomeHome user={user} art={art} />;
  return (
    <main className="landing-page personal-home">
      <div className="home-personal-heading">
        <div>
          <span className="eyebrow">TUS COMUNIDADES</span>
          <h1>{data.hasMembership ? 'Mi iglesia' : 'Tu inicio'}</h1>
        </div>
      </div>
      {data.membership ? (
        <section className="home-membership" aria-label="Mi iglesia">
          <ChurchLink church={data.membership} />
        </section>
      ) : (
        data.hasMembership && (
          <p>
            Tu iglesia asociada no está disponible públicamente. Puedes revisar la asociación en{' '}
            <a href="#/perfil">Mi perfil</a>.
          </p>
        )
      )}
      <section aria-label="Novedades de las iglesias que sigues">
        <div className="home-section-heading">
          <h2>Novedades de las iglesias que sigues</h2>
          <button className="text-button" disabled={busy} onClick={() => setRetry((n) => n + 1)}>
            Actualizar
          </button>
        </div>
        {data.events.length ? (
          <div className="home-sample-grid">
            {data.events.map((e) => (
              <a className="home-content-card" key={e._id} href={'#/evento/' + e._id}>
                <Photo media={e.cover} />
                <div>
                  <time dateTime={e.startsAt}>{dateLabel(e.startsAt)}</time>
                  <h3>{e.title}</h3>
                  <p>{[e.organizer?.name, e.location?.commune].filter(Boolean).join(' · ')}</p>
                  {e.eventStatus === 'cancelled' ? (
                    <strong>Evento cancelado</strong>
                  ) : (
                    e.displayStatus === 'finished' && <strong>Evento finalizado</strong>
                  )}
                  <span>Ver evento →</span>
                </div>
              </a>
            ))}
          </div>
        ) : (
          <p>
            {data.followingCount
              ? 'Por ahora no hay eventos recientes disponibles de las iglesias que sigues.'
              : 'Sigue una iglesia desde su ficha para ver aquí los eventos que publique.'}
          </p>
        )}
      </section>
      <details className="home-following" open={page > 1 || undefined}>
        <summary>Iglesias que sigues ({data.followingCount})</summary>
        {data.following.length ? (
          <div className="home-sample-grid">
            {data.following.map((c) => (
              <ChurchLink key={c._id} church={c} />
            ))}
          </div>
        ) : (
          <p>
            {data.followingCount
              ? 'Estas iglesias no están disponibles públicamente por ahora.'
              : 'Todavía no sigues iglesias.'}
          </p>
        )}
        {(page > 1 || data.followingPagination.total > 12) && (
          <nav className="pagination" aria-label="Páginas de iglesias seguidas">
            <button
              className="secondary"
              disabled={page === 1 || busy}
              onClick={() => setPage((n) => n - 1)}
            >
              Anterior
            </button>
            <span>Página {page}</span>
            <button
              className="secondary"
              disabled={page * 12 >= data.followingPagination.total || busy}
              onClick={() => setPage((n) => n + 1)}
            >
              Siguiente
            </button>
          </nav>
        )}
      </details>
      <div className="landing-actions">
        {data.hasSaved && (
          <a className="secondary" href="#/guardadas">
            Ver iglesias guardadas
          </a>
        )}
        <a className="secondary" href="#/eventos">
          Explorar eventos
        </a>
        {['admin', 'representative'].includes(user.role) && (
          <a className="secondary" href="#/administracion">
            Administrar comunidades
          </a>
        )}
      </div>
    </main>
  );
}
