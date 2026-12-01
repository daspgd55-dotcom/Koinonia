import BibleVerse from './BibleVerse';
import PersonalEmpty from './PersonalEmpty';
import Loading from './Loading';
import { openChat } from './chatActions';
import React, { useContext, useEffect, useRef, useState } from 'react';
import { SessionContext } from './Membership';
import { api } from './api';
import Avatar from './Avatar';
import './Friends.css';
const notify = () => window.dispatchEvent(new Event('social-changed'));
const title = (u) => (u.username ? '@' + u.username : u.name);
export default function Friends({ route }) {
  const { token, user } = useContext(SessionContext),
    query = new URLSearchParams(route.split('?')[1]),
    [view, setView] = useState(query.get('view') === 'requests' ? 'requests' : 'friends'),
    [page, setPage] = useState(1),
    [data, setData] = useState(null),
    [search, setSearch] = useState(''),
    [results, setResults] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [retry, setRetry] = useState(0);
  const [direction,setDirection]=useState('incoming'),[searchError,setSearchError]=useState('');
  const searchVersion=useRef(0);
  useEffect(() => {
    let alive = true;
    setData(null);setError('');
    api('/friends?view=' + view + '&page=' + page + (view==='requests'?'&direction='+direction:''), { token })
      .then((r) => {
        if (alive) setData(r);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [token, view, page, retry,direction]);
  useEffect(() => {
    const q = new URLSearchParams(route.split('?')[1]);
    if (q.get('view') === 'requests'){setView('requests');setDirection('incoming');setPage(1);}
    if (q.get('id')) openChat(q.get('id'));
  }, [route]);
  async function find(e) {
    e?.preventDefault();
    const version=++searchVersion.current;
    setBusy(true);setResults(null);setSearchError('');setNotice('');
    try {
      const q=search.trim().replace(/^@/,'').toLowerCase();
      const r=await api('/friends/search?q='+encodeURIComponent(q),{token});
      if(version===searchVersion.current)setResults(r.data);
    } catch(e){if(version===searchVersion.current)setSearchError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function request(userId) {
    setBusy(true);
    setError('');
    try {
      const r = await api('/friends', { token, method: 'POST', body: { userId } });
      setResults(rows=>rows?.map(u=>u.id===userId?{...u,relationship:r.data}:u)??null);
      setNotice(
        r.data.status === 'accepted'
          ? 'Ya son amigos.'
          : 'Solicitud enviada.',
      );
      setRetry((n) => n + 1);
      notify();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function act(f, action) {
    if (
      ['remove', 'block'].includes(action) &&
      !confirm(
        action === 'block'
          ? '¿Bloquear a este usuario? No podrán enviarse nuevos mensajes.'
          : '¿Retirar esta amistad? Se conservará el historial.',
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      await api('/friends/' + f.id, {
        token,
        method: 'PATCH',
        body: { action, revision: f.revision },
      });
      setResults(null);setNotice('');
      setRetry((n) => n + 1);
      notify();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="friends-page personal-page">
      <span className="eyebrow">TUS VÍNCULOS</span>
      <h1>Amigos</h1>
      <>
        {!user.username && (
          <p>
            Elige un <a href="#/perfil">nombre de usuario en tu perfil</a> para que tus amigos
            puedan encontrarte.
          </p>
        )}
        <nav className="social-tabs" aria-label="Amistades">
          {Object.entries({ friends: 'Amigos', requests: 'Solicitudes' }).map(([key, label]) => (
            <button
              key={key}
              className="secondary"
              aria-pressed={view === key}
              onClick={() => {
                setView(key);
                setPage(1);
                setError('');
              }}
            >
              {label}
            </button>
          ))}
        </nav>
        <details className="friends-secondary">
          <summary>
            Historial y bloqueados
            {['history', 'blocked'].includes(view)
              ? ' · ' + (view === 'history' ? 'Historial' : 'Bloqueados')
              : ''}
          </summary>
          <div>
            {Object.entries({ history: 'Historial', blocked: 'Bloqueados' }).map(([key, label]) => (
              <button
                key={key}
                className="secondary"
                aria-pressed={view === key}
                onClick={() => {
                  setView(key);
                  setPage(1);
                  setError('');
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </details>
        {view==='requests'&&<nav className="social-tabs" aria-label="Tipo de solicitud">{[['incoming','Recibidas'],['outgoing','Enviadas']].map(([key,label])=><button key={key} className="secondary" aria-pressed={direction===key} onClick={()=>{setDirection(key);setPage(1);}}>{label}</button>)}</nav>}
        <form className="social-search" onSubmit={find}>
          <label>
            Buscar por nombre de usuario
            <input
              value={search}
              onChange={e=>{searchVersion.current++;setSearch(e.target.value);setResults(null);setSearchError('');setNotice('');}}
              required
              minLength={3}
              pattern="@?[A-Za-z][A-Za-z0-9_]{2,23}" maxLength={25}
              placeholder="Por ejemplo: maria_iglesia"
            />
          </label>
          <button disabled={busy}>Buscar usuario</button>
        </form>
        {searchError&&<p role="alert">{searchError} <button className="text-button" disabled={busy} onClick={()=>find()}>Reintentar búsqueda</button></p>}
        {results && (
          <section aria-label="Resultados de usuarios">
            {results.length ? (
              results.map((u) => (
                <article className="social-person" key={u.id}>
                  <Avatar url={u.avatarUrl} />
                  <div>
                    <strong>{u.name}</strong>
                    <p>{title(u)}</p>
                  </div>
                  {u.relationship?.status==='accepted'?<button className="secondary" onClick={()=>openChat(u.relationship.id)}>Abrir chat</button>:u.relationship?.status==='pending'?<span>{u.relationship.incoming?'Solicitud recibida':'Solicitud enviada'}</span>:<button className="secondary" disabled={busy} onClick={()=>request(u.id)}>Agregar amigo</button>}
                </article>
              ))
            ) : (
              <p>No encontramos usuarios con ese nombre.</p>
            )}
          </section>
        )}
        <p role="status">{notice}</p>
        {error && (
          <p role="alert">
            {error}{' '}
            <button className="text-button" onClick={() => setRetry((n) => n + 1)}>
              Actualizar
            </button>
          </p>
        )}
        {!data && !error ? (
          <Loading label="Cargando…" />
        ) : data?.data.length ? (
          data.data.map((f) => (
            <article className="social-person" key={f.id}>
              <Avatar url={f.user.avatarUrl} />
              <div>
                <strong>{f.user.name}</strong>
                <p>{title(f.user)}</p>
              </div>
              <div className="social-actions">
                {f.status === 'accepted' && (
                  <button className="secondary" onClick={() => openChat(f.id)}>
                    Abrir chat
                  </button>
                )}
                {f.status === 'pending' &&
                  !f.blocked &&
                  (f.incoming ? (
                    <>
                      <button className="primary" disabled={busy} onClick={() => act(f, 'accept')}>
                        Aceptar solicitud
                      </button>
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={() => act(f, 'reject')}
                      >
                        Rechazar
                      </button>
                    </>
                  ) : (
                    <button className="secondary" disabled={busy} onClick={() => act(f, 'cancel')}>
                      Cancelar solicitud
                    </button>
                  ))}
                {['removed', 'rejected'].includes(f.status) && (
                  <button className="text-button" onClick={() => openChat(f.id)}>
                    Ver conversación
                  </button>
                )}
                <details>
                  <summary>Opciones</summary>
                  {f.status === 'accepted' && (
                    <button
                      className="text-button"
                      disabled={busy}
                      onClick={() => act(f, 'remove')}
                    >
                      Retirar amistad
                    </button>
                  )}
                  <button
                    className="text-button"
                    disabled={busy}
                    onClick={() => act(f, f.blocked ? 'unblock' : 'block')}
                  >
                    {f.blocked ? 'Desbloquear' : 'Bloquear'}
                  </button>
                </details>
              </div>
            </article>
          ))
        ) : (
          data && (
            <><PersonalEmpty
              title={
                {
                  friends: 'Aún no tienes amigos en Koinonía',
                  requests: direction==='incoming'?'No tienes solicitudes recibidas pendientes':'No tienes solicitudes enviadas pendientes',
                  history: 'Todavía no hay amistades anteriores',
                  blocked: 'No tienes usuarios bloqueados',
                }[view]
              }
              action={view === 'friends' ? 'Buscar un amigo' : undefined}
              onAction={
                view === 'friends'
                  ? () => document.querySelector('.social-search input')?.focus()
                  : undefined
              }
            >
              {view === 'friends'
                ? 'Busca a alguien por su nombre de usuario para enviarle una solicitud.'
                : view === 'requests'
                  ? 'Aquí aparecerán las solicitudes que envíes o recibas.'
                  : view === 'history'
                    ? 'Aquí podrás consultar tus vínculos anteriores.'
                    : 'Si bloqueas a alguien, podrás revisar esa decisión aquí.'}
            </PersonalEmpty>{view === 'friends' && <BibleVerse place="friends" />}</>
          )
        )}
        {data && (page > 1 || data.hasMore) && (
          <div className="pagination">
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
              disabled={!data?.hasMore}
              onClick={() => setPage((n) => n + 1)}
            >
              Siguiente
            </button>
          </div>
        )}
      </>
    </main>
  );
}
