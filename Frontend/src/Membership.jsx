import Loading from './Loading';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from './api';
export const SessionContext = createContext({ user: null, token: '', onUser: () => {} });
export function MembershipButton({ church }) {
  const { user, token, onUser } = useContext(SessionContext),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  if (!user) return null;
  const assigned = !!user.membershipChurch,
    current = String(user.membershipChurch || '') === church._id;
  async function assign() {
    if (
      user.membershipChurch &&
      !current &&
      !window.confirm('¿Cambiar tu iglesia de pertenencia a ' + church.identification.name + '?')
    )
      return;
    setBusy(true);
    setError('');
    try {
      onUser(
        (
          await api('/users/me/membership', {
            token,
            method: 'PUT',
            body: { churchId: current ? null : church._id },
          })
        ).data,
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="membership-choice">
      {current ? (
        <>
          <p>Esta es la iglesia a la que Perteneces.</p>
          <button className="text-button" disabled={busy} onClick={assign}>
            Dejar de asociar esta iglesia
          </button>
        </>
      ) : (
        !assigned && (
          <button className="secondary" disabled={busy} onClick={assign}>
            {busy ? <Loading inline label="Guardando…" /> : 'Establecer como Mi iglesia'}
          </button>
        )
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export default function Membership() {
  const { user, token, onUser } = useContext(SessionContext),
    [current, setCurrent] = useState(null),
    [query, setQuery] = useState(''),
    [search, setSearch] = useState(null),
    [rows, setRows] = useState([]),
    [page, setPage] = useState(1),
    [pages, setPages] = useState(1),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false);
  useEffect(() => {
    let alive = true;
    setCurrent(null);
    if (user.membershipChurch)
      api('/churches/' + user.membershipChurch)
        .then((r) => {
          if (alive) setCurrent(r.data);
        })
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, [user.membershipChurch]);
  useEffect(() => {
    if (user.membershipChurch) {
      setSearch(null);
      setRows([]);
      setLoading(false);
      return;
    }
    if (search === null) return;
    let alive = true;
    setLoading(true);
    setError('');
    api('/churches/search?limit=10&page=' + page + '&q=' + encodeURIComponent(search))
      .then((r) => {
        if (alive) {
          setRows(r.data);
          setPages(r.pagination.pages);
        }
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
  }, [search, page, user.membershipChurch]);
  async function clear() {
    try {
      onUser(
        (await api('/users/me/membership', { token, method: 'PUT', body: { churchId: null } }))
          .data,
      );
    } catch (e) {
      setError(e.message);
    }
  }
  const photo =
    current?.media?.find((m) => m.type === 'image' && m.category === 'banner') ||
    current?.media?.find((m) => m.type === 'image');
  return (
    <section className="membership-panel profile-block">
      <h2>Mi iglesia</h2>
      {current ? (
        <>
          <div className="membership-community">
            {photo && (
              <img
                src={photo.url}
                alt=""
                onError={(e) => {
                  e.currentTarget.hidden = true;
                }}
              />
            )}
            <div>
              <h3>{current.identification.name}</h3>
              <p>{current.location?.commune}</p>
              <a href={'#/iglesia/' + current._id}>Ver ficha de mi iglesia →</a>
            </div>
          </div>
          <MembershipButton church={current} />
        </>
      ) : user.membershipChurch ? (
        <p>
          Tu iglesia asociada no está disponible. Para elegir otra, puedes{' '}
          <button className="text-button" onClick={clear}>
            quitar la asociación
          </button>
          .
        </p>
      ) : (
        <p>No has asociado una iglesia.</p>
      )}
      {!user.membershipChurch && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setSearch(query.trim());
          }}
        >
          <label>
            Buscar mi iglesia
            <input value={query} onChange={(e) => setQuery(e.target.value)} maxLength={200} />
          </label>
          <button className="secondary">Buscar iglesia</button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {!user.membershipChurch &&
        (loading ? (
          <Loading label="Buscando iglesias…" />
        ) : (
          search !== null && (
            <>
              {!rows.length && <p>No encontramos iglesias con ese nombre.</p>}
              {rows.map((c) => (
                <div className="membership-result" key={c._id}>
                  <strong>{c.identification.name}</strong>
                  <p>{c.location.commune}</p>
                  <MembershipButton church={c} />
                </div>
              ))}
              {pages > 1 && (
                <div className="manage-buttons">
                  <button disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
                    Anterior
                  </button>
                  <span>
                    {page} / {pages}
                  </span>
                  <button disabled={page === pages} onClick={() => setPage((p) => p + 1)}>
                    Siguiente
                  </button>
                </div>
              )}
            </>
          )
        ))}
    </section>
  );
}
