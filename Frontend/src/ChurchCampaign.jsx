import React, { useState } from 'react';
import { api } from './api';
export default function ChurchCampaign({ token, history }) {
  const [imports, setImports] = useState([]),
    [plan, setPlan] = useState(null),
    [keys, setKeys] = useState([]),
    [reviewed, setReviewed] = useState([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  async function run(fn) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="oa-section">
      <h3>Preparar convocatoria para Make</h3>
      <p>Selecciona lotes y destinatarios. No genera enlaces ni envía correos.</p>
      <fieldset disabled={busy}>
        {!history.length && <p>Primero importa y guarda una lista de contactos.</p>}
        {history.map((b) => (
          <label className="oa-check" key={b._id}>
            <input
              type="checkbox"
              checked={imports.includes(b._id)}
              onChange={(e) => {
                setImports((v) =>
                  e.target.checked ? [...v, b._id] : v.filter((x) => x !== b._id),
                );
                setPlan(null);
              }}
            />
            <span>{b.source}</span>
          </label>
        ))}
        <button
          disabled={!imports.length}
          onClick={() =>
            run(async () => {
              setMessage('Revisando destinatarios del lote seleccionado…');
              setPlan(
                await api('/church-campaigns/preview', {
                  token,
                  method: 'POST',
                  body: { imports },
                  timeoutMs: 180000,
                }),
              );
              setKeys([]);
              setReviewed([]);
              setMessage('Revisión lista. Confirma los destinatarios antes de preparar la cola.');
            })
          }
        >
          Revisar destinatarios
        </button>
        {plan && (
          <>
            <button onClick={() => setKeys(plan.rows.filter((r) => r.eligible).map((r) => r.key))}>
              Seleccionar disponibles
            </button>
            {plan.rows.map((r) => (
              <div className="oa-item" key={r.key}>
                <label className="oa-check">
                  <input
                    type="checkbox"
                    disabled={!r.eligible}
                    checked={keys.includes(r.key)}
                    onChange={(e) =>
                      setKeys((v) =>
                        e.target.checked ? [...v, r.key] : v.filter((k) => k !== r.key),
                      )
                    }
                  />
                  <span>
                    <strong>{r.name}</strong>
                    <br />
                    {r.email}
                  </span>
                </label>
                {r.testData && <p>Datos de prueba · habilitada para probar invitaciones.</p>}
                <p>{r.reasons.join(' · ') || 'Disponible'}</p>
                {r.eligible && r.reviewRequired && (
                  <label>
                    <input
                      type="checkbox"
                      checked={reviewed.includes(r.key)}
                      onChange={(e) =>
                        setReviewed((v) =>
                          e.target.checked ? [...v, r.key] : v.filter((k) => k !== r.key),
                        )
                      }
                    />
                    He revisado el borrador, inactividad o equipo existente.
                  </label>
                )}
              </div>
            ))}
            <button
              className="primary"
              disabled={
                !keys.length ||
                plan.rows.some(
                  (r) => keys.includes(r.key) && r.reviewRequired && !reviewed.includes(r.key),
                )
              }
              onClick={() =>
                run(async () => {
                  setMessage(
                    `Preparando ${keys.length} destinatarios para la cola Make… No se enviarán correos.`,
                  );
                  const r = await api('/church-campaigns/prepare', {
                    token,
                    method: 'POST',
                    body: { imports, keys, reviewed, digest: plan.digest },
                    timeoutMs: 180000,
                  });
                  setPlan(null);
                  setMessage(`${r.count} destinatarios reservados para Make. Sin envíos.`);
                })
              }
            >
              Preparar {keys.length} destinatarios
            </button>
          </>
        )}
      </fieldset>
      <p>
        Consulta los envíos iniciales y las solicitudes de nuevo enlace en la pestaña «Cola Make y
        renovaciones».
      </p>
      <p role="status" aria-live="polite">
        {message}
      </p>
    </section>
  );
}
