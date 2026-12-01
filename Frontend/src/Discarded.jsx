import Loading from './Loading';
import React, { useEffect, useState } from 'react';
import { api } from './api';
export default function Discarded({ token, onRecovered }) {
  const [open, setOpen] = useState(false),
    [data, setData] = useState(null),
    [page, setPage] = useState(1),
    [retry, setRetry] = useState(0),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    setData(null);
    setError('');
    api('/users/me/interactions?type=discarded&page=' + page, { token })
      .then((r) => {
        if (alive) setData(r);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [open, page, retry, token]);
  async function restore(item) {
    setBusy(true);
    setError('');
    try {
      await api('/interactions/' + item.churchId, { token, method: 'DELETE' });
      setRetry((v) => v + 1);
      onRecovered();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="discarded-panel">
      <button
        className="text-button"
        aria-label="Historial de descartadas"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        Historial de descartadas
      </button>
      {open && (
        <>
          <p>Recuperar permite que vuelva a aparecer si cumple tus restricciones.</p>
          {error && (
            <p role="alert">
              {error}
              <button onClick={() => setRetry((v) => v + 1)}>Reintentar</button>
            </p>
          )}
          {!data && !error ? (
            <Loading label="Cargando descartadas…" />
          ) : data?.data.length ? (
            data.data.map((item) => (
              <article className="visit-card" key={item._id}>
                <h3>{item.church?.identification?.name || 'Comunidad no disponible'}</h3>
                <p>{item.church?.location?.commune}</p>
                {item.reason && <p>{item.reason}</p>}
                <button className="secondary" disabled={busy} onClick={() => restore(item)}>
                  {item.church ? 'Recuperar comunidad' : 'Eliminar descarte'}
                </button>
              </article>
            ))
          ) : (
            !error && <p>No hay comunidades descartadas en esta página.</p>
          )}
          {data && (
            <div className="pagination">
              <button disabled={busy || page === 1} onClick={() => setPage((v) => v - 1)}>
                Anterior
              </button>
              <span>Página {page}</span>
              <button
                disabled={busy || page * 20 >= data.pagination.total}
                onClick={() => setPage((v) => v + 1)}
              >
                Siguiente
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
