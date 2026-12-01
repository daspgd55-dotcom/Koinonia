import { outreachLimits } from './churchOutreachAdminConfig';
import React, { useState } from 'react';
import { api } from './api';
import { root, location } from './churchOutreachAdminConfig';
export default function Preparation({ token, draft, setDraft, onCreated }) {
  const [q, setQ] = useState(''),
    [page, setPage] = useState(1),
    [results, setResults] = useState(null),
    [related, setRelated] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const update = (k, v) => setDraft({ ...draft, [k]: v });
  async function run(fn) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function search(p = 1) {
    await run(async () => {
      setResults(await api(root + '/churches?' + new URLSearchParams({ q, page: p }), { token }));
      setPage(p);
    });
  }
  async function check() {
    await run(async () =>
      setRelated(
        await api(
          root +
            '/related?' +
            new URLSearchParams({
              churchId: draft.church._id,
              ...(draft.email ? { email: draft.email } : {}),
            }),
          { token },
        ),
      ),
    );
  }
  async function submit(e) {
    e.preventDefault();
    await run(async () => {
      const data = {
        churchId: draft.church._id,
        recipient: { email: draft.email, ...(draft.name ? { name: draft.name } : {}) },
        contactSource: {
          kind: draft.kind,
          ...(draft.url ? { url: draft.url } : {}),
          ...(draft.collectedAt ? { collectedAt: new Date(draft.collectedAt).toISOString() } : {}),
          ...(draft.evidence.trim() ? { evidence: draft.evidence.trim() } : {}),
        },
        ...(draft.expiresAt ? { expiresAt: new Date(draft.expiresAt).toISOString() } : {}),
        ...(draft.note ? { note: draft.note } : {}),
        acknowledgeRelated: draft.acknowledgeRelated,
      };
      const result = await api(root, { token, method: 'POST', body: data });
      onCreated(result.data._id);
    });
  }
  return (
    <section className="oa-card">
      <h2>Preparar invitación</h2>
      <p>
        Elige una ficha existente, incluidos borradores e inactivas. Preparar no envía correo ni
        cambia el contacto publicado.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
      >
        <label>
          Buscar iglesia por nombre o ubicación
          <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={120} />
        </label>
        <button disabled={busy}>Buscar</button>
      </form>
      {results && (
        <>
          <ul className="oa-results">
            {results.data.map((c) => (
              <li key={c._id}>
                <strong>{c.identification?.name}</strong>
                <p>
                  {location(c)} · {c.active ? 'Activa' : 'Inactiva'} · {c.metadata?.dataStatus}
                </p>
                <button
                  disabled={busy || !!c.mergedInto}
                  onClick={() => {
                    setDraft({ ...draft, church: c, acknowledgeRelated: false });
                    setRelated(null);
                  }}
                >
                  {c.mergedInto ? 'Ficha fusionada' : 'Elegir esta iglesia'}
                </button>
              </li>
            ))}
          </ul>
          {!results.data.length && <p>No hay coincidencias.</p>}
          <div className="oa-actions">
            <button disabled={busy || page === 1} onClick={() => search(page - 1)}>
              Anterior
            </button>
            <span>Página {page}</span>
            <button
              disabled={busy || page * outreachLimits.pageSize >= results.total}
              onClick={() => search(page + 1)}
            >
              Siguiente
            </button>
          </div>
        </>
      )}
      {draft.church && (
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            <h3>{draft.church.identification?.name}</h3>
            <p>{location(draft.church)}</p>
            <p>
              Correo en la ficha: {draft.church.contact?.email || 'No registrado'}. Revísalo antes
              de copiarlo.
            </p>
            {draft.church.contact?.email && (
              <button type="button" onClick={() => update('email', draft.church.contact.email)}>
                Copiar al destinatario de esta invitación
              </button>
            )}
            <div className="oa-grid">
              <label>
                Correo destinatario
                <input
                  type="email"
                  required
                  maxLength={254}
                  value={draft.email}
                  onChange={(e) => {
                    update('email', e.target.value);
                    setRelated(null);
                  }}
                />
              </label>
              <label>
                Nombre del contacto (opcional)
                <input
                  maxLength={100}
                  value={draft.name}
                  onChange={(e) => update('name', e.target.value)}
                />
              </label>
              <label>
                Procedencia
                <select value={draft.kind} onChange={(e) => update('kind', e.target.value)}>
                  <option value="direct_contact">Contacto directo</option>
                  <option value="institutional_website">Sitio institucional</option>
                  <option value="institutional_social">Red institucional</option>
                  <option value="administrative_record">Registro administrativo</option>
                </select>
              </label>
              <label>
                Fecha de obtención (opcional)
                <input
                  type="datetime-local"
                  value={draft.collectedAt}
                  onChange={(e) => update('collectedAt', e.target.value)}
                />
              </label>
            </div>
            <label>
              URL de procedencia
              <input
                type="url"
                required={['institutional_website', 'institutional_social'].includes(draft.kind)}
                maxLength={500}
                value={draft.url}
                onChange={(e) => update('url', e.target.value)}
              />
            </label>
            <label>
              Evidencia del contacto (opcional)
              <textarea
                maxLength={2000}
                value={draft.evidence}
                onChange={(e) => update('evidence', e.target.value)}
              />
            </label>
            <label>
              Vencimiento (opcional, por defecto 30 días)
              <input
                type="datetime-local"
                value={draft.expiresAt}
                onChange={(e) => update('expiresAt', e.target.value)}
              />
            </label>
            <label>
              Nota interna (opcional)
              <textarea
                maxLength={2000}
                value={draft.note}
                onChange={(e) => update('note', e.target.value)}
              />
            </label>
            <button type="button" onClick={check}>
              Consultar ciclos vigentes relacionados
            </button>
            {related && (
              <div role="status">
                <p>{related.total} ciclos relacionados por iglesia o correo.</p>
                <ul>
                  {related.data.map((r) => (
                    <li key={r._id}>
                      {r.church?.identification?.name} · {r.recipient.email} · {r.reference}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <label className="oa-check">
              <input
                type="checkbox"
                checked={draft.acknowledgeRelated}
                onChange={(e) => update('acknowledgeRelated', e.target.checked)}
              />
              <span>
                Revisé los ciclos relacionados y justifico preparar uno adicional cuando
                corresponda. Un ciclo vigente de la misma iglesia y correo no puede duplicarse.
              </span>
            </label>
            <button className="primary">Guardar invitación sin enviar</button>
          </fieldset>
        </form>
      )}
      {error && (
        <p role="alert" className="oa-error">
          {error}
        </p>
      )}
    </section>
  );
}
