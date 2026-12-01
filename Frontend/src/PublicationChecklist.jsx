import Loading from './Loading';
import React, { useEffect, useState } from 'react';
import { api } from './api';
export default function PublicationChecklist({ church, token, dirty, onSection }) {
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!church._id) return;
    let alive = true;
    setData(null);
    setError('');
    api('/churches/manage/' + church._id + '/checklist', { token })
      .then((r) => {
        if (alive) setData(r.data);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [church._id, church.metadata?.version, token, retry]);
  return (
    <details className="publication-checklist">
      <summary>Preparación de la ficha{data ? ' · ' + data.percent + '% completado' : ''}</summary>
      {!church._id ? (
        <p>Guarda el borrador para revisar los requisitos de publicación.</p>
      ) : error ? (
        <p role="alert">
          {error}
          <button type="button" onClick={() => setRetry((v) => v + 1)}>
            Reintentar
          </button>
        </p>
      ) : !data ? (
        <Loading label="Revisando ficha…" />
      ) : (
        <>
          <p>
            {dirty
              ? 'Este resumen corresponde a la última versión guardada.'
              : 'Resumen de la ficha guardada.'}{' '}
            Los campos adicionales son opcionales y no condicionan la publicación ni garantizan la
            insignia.
          </p>
          <p>
            {data.ready
              ? 'Datos esenciales completos. La verificación requiere aprobación del administrador.'
              : 'Faltan ' + data.missing.length + ' datos esenciales para publicar.'}
          </p>
          <div className="checklist-sections">
            {data.sections.map((s, i) => (
              <section key={s.title}>
                <button type="button" className="text-button" onClick={() => onSection(i)}>
                  {s.title} · {s.completed}/{s.total}
                </button>
                <ul>
                  {s.items.map((x) => (
                    <li key={x.key}>
                      {x.complete ? '✓' : '○'}{' '}
                      {x.complete ? (
                        x.label
                      ) : (
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => onSection(i, x.key)}
                        >
                          {x.label}
                        </button>
                      )}
                      {x.required ? ' · Esencial' : ' · Opcional'}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </details>
  );
}
