import { outreachLimits } from './churchOutreachAdminConfig';
import React, { useEffect, useRef, useState } from 'react';
import { api } from './api';
const root = '/church-outreach-mail-batches',
  states = {
    prepared: 'Preparado · sin envío',
    queued: 'En cola',
    accepted: 'Aceptado por proveedor',
    delivered: 'Entrega confirmada por webhook',
    failed: 'Fallido',
    bounced: 'Rebote · detenido',
    complained: 'Queja · detenido',
    cancelled: 'Cancelado',
  };
export const reasons = {
  reserved_for_make: 'Este contacto se envía desde la cola de Make',
  invitation_missing: 'La invitación no existe',
  church_missing_or_merged: 'Ficha inexistente o fusionada',
  test_data: 'Ficha de prueba: este destinatario está excluido del envío',
  cycle_closed_expired_or_suppressed: 'Ciclo cerrado, vencido o sin contacto',
  no_contact_or_permanent_delivery_failure: 'No contacto, rebote o queja registrados',
  institutional_contact_stopped: 'Contacto institucional detenido',
  target_review_required: 'Hay que revisar el destino',
  already_responded: 'Ya existe respuesta',
  reminder_after_response: 'No recordar después de una respuesta',
  legal_texts_pending: 'Faltan textos legales definitivos',
  member_not_pending: 'Representante sin invitación pendiente',
  initial_not_accepted: 'El proveedor aún no aceptó el correo inicial',
  reminder_limit: 'Ya se prepararon dos recordatorios',
  reminder_cooldown: 'No han transcurrido 72 horas',
  delivery_unresolved_or_stopped: 'Entrega pendiente, fallida o detenida',
  initial_already_prepared: 'Ya se preparó este correo inicial',
  link_cooldown: 'Espera un minuto tras emitir un enlace',
};
const date = (v) => (v ? new Date(v).toLocaleString('es-CL') : '—'),
  clean = (rows) =>
    rows.map((s) => ({
      invitation: s.invitation,
      kind: s.kind,
      ...(s.kind === 'member' ? { email: s.email } : {}),
      reminder: !!s.reminder,
    }));
function Preview({ value }) {
  return (
    value && (
      <section>
        <h3>{value.simulation ? 'Resultado de simulación' : 'Vista previa'}</h3>
        <p>Vista de prueba: los enlaces no son válidos y no se envían correos.</p>
        {value.items.map((p, i) => (
          <article className="oa-mail-preview" key={i}>
            <h4>
              {p.churchName || 'Iglesia no disponible'} · {p.email || 'Sin destinatario válido'}
            </h4>
            <p>
              Remitente: {p.sender || 'Sin configurar'} · Sitio del enlace:{' '}
              {p.frontendOrigin || 'Sin configurar'}
            </p>
            <p>
              {p.selection.kind === 'member' ? 'Invitación individual' : 'Invitación institucional'}
              {p.selection.reminder ? ' · Recordatorio' : ''}
            </p>
            <p>
              {p.eligible
                ? 'Sin exclusiones detectadas'
                : p.reasons.map((r) => reasons[r] || r).join(' · ')}
            </p>
            {p.content && (
              <details>
                <summary>{p.content.subject}</summary>
                {p.content.html && (
                  <iframe
                    title={'Vista previa de correo para ' + p.email}
                    sandbox=""
                    referrerPolicy="no-referrer"
                    srcDoc={p.content.html}
                    style={{
                      width: '100%',
                      height: 720,
                      border: '1px solid #ccd8cf',
                      borderRadius: 8,
                    }}
                  />
                )}
                <details>
                  <summary>Versión de texto</summary>
                  <pre>{p.content.text}</pre>
                </details>
              </details>
            )}
          </article>
        ))}
      </section>
    )
  );
}
export default function ChurchOutreachMailAdmin({ token, selections, setSelections }) {
  const [list, setList] = useState(null),
    [page, setPage] = useState(1),
    [batch, setBatch] = useState(null),
    [preview, setPreview] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [confirm, setConfirm] = useState(false),
    [revision, setRevision] = useState(0);
  const command = useRef(null);
  useEffect(() => {
    let live = true;
    api(root + '?page=' + page, { token })
      .then((r) => {
        if (live) setList(r);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [token, page, revision]);
  async function run(fn) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function open(id) {
    setBatch(await api(root + '/' + id, { token }));
    setPreview(null);
    setConfirm(false);
  }
  async function prepare() {
    await run(async () => {
      const body = { selections: clean(selections) },
        signature = JSON.stringify(body);
      if (command.current?.signature !== signature)
        command.current = { signature, key: crypto.randomUUID() };
      const r = await api(root, {
        token,
        method: 'POST',
        headers: { 'Idempotency-Key': command.current.key },
        body,
      });
      await open(r.data._id);
      setRevision((v) => v + 1);
      setMessage('Lote guardado. Aún no se enviaron correos.');
    });
  }
  const caps = batch?.capabilities || list?.capabilities,
    canSend = caps?.enabled && caps?.configured;
  return (
    <section className="oa-card">
      <h2>Correos y lotes · Resend</h2>
      <p>
        Añade destinatarios desde la bandeja o una invitación. Revisa el lote antes de enviarlo. Los
        contactos reservados para Make se gestionan en su propia pestaña.
      </p>
      <p>
        Envío del flujo: {caps?.enabled ? 'habilitado por configuración' : 'deshabilitado'} · Cola:{' '}
        {caps?.queueEnabled ? 'habilitada' : 'deshabilitada'}
      </p>
      <h3>
        Destinatarios ({selections.length}/{outreachLimits.mailSelections})
      </h3>
      {!selections.length && (
        <p>Añade destinatarios desde la bandeja. Ninguna selección se realiza automáticamente.</p>
      )}
      <ul className="oa-mail-selection">
        {selections.map((s, i) => (
          <li key={s.invitation + ':' + s.kind + ':' + s.email}>
            <strong>{s.label || s.email || s.invitation}</strong>
            <span> · {s.kind === 'member' ? 'Representante' : 'Contacto institucional'}</span>
            <label className="oa-check">
              <input
                disabled={busy}
                type="checkbox"
                checked={!!s.reminder}
                onChange={(e) =>
                  setSelections(
                    selections.map((v, j) => (i === j ? { ...v, reminder: e.target.checked } : v)),
                  )
                }
              />
              <span>Enviar como recordatorio</span>
            </label>
            <button
              disabled={busy}
              onClick={() => setSelections(selections.filter((_, j) => i !== j))}
            >
              Quitar de la selección
            </button>
          </li>
        ))}
      </ul>
      <div className="oa-actions">
        <button
          disabled={busy || !selections.length}
          onClick={() =>
            run(async () => {
              setPreview(
                await api(root + '/preview', {
                  token,
                  method: 'POST',
                  body: { selections: clean(selections) },
                }),
              );
              setBatch(null);
            })
          }
        >
          Revisar correos
        </button>
        <button disabled={busy || !selections.length} onClick={prepare}>
          Guardar lote preparado
        </button>
        <button
          disabled={busy}
          onClick={() => {
            command.current = null;
            setBatch(null);
            setPreview(null);
            setConfirm(false);
          }}
        >
          Nueva preparación
        </button>
      </div>
      <Preview value={preview} />
      {batch && (
        <section className="oa-mail-batch">
          <h3>Lote {batch.data._id}</h3>
          <p>
            {states[batch.data.state]} · Versión {batch.data.version} · Preparación válida hasta{' '}
            {date(batch.data.expiresAt)}
          </p>
          <Preview value={batch.data.preview} />
          <div className="oa-actions">
            <button
              disabled={busy}
              onClick={() =>
                run(async () =>
                  setPreview(
                    await api(root + '/' + batch.data._id + '/simulate', {
                      token,
                      method: 'POST',
                      body: {},
                    }),
                  ),
                )
              }
            >
              Simular con el estado actual
            </button>
            <button disabled={busy} onClick={() => run(() => open(batch.data._id))}>
              Actualizar estado
            </button>
            <button
              disabled={busy || batch.data.state === 'cancelled'}
              onClick={() =>
                run(async () => {
                  await api(root + '/' + batch.data._id + '/cancel', {
                    token,
                    method: 'POST',
                    headers: { 'If-Match': '"' + batch.data.version + '"' },
                    body: {},
                  });
                  await open(batch.data._id);
                  setRevision((v) => v + 1);
                  setMessage(
                    'Lote cancelado. No puede retirarse un mensaje ya entregado al proveedor.',
                  );
                })
              }
            >
              Cancelar lote y pendientes
            </button>
            <button
              disabled={busy}
              onClick={() => {
                setSelections(
                  batch.data.selections.map((s, i) => ({
                    ...s,
                    label: batch.data.preview.items[i]?.email,
                  })),
                );
                command.current = null;
                setBatch(null);
                setPreview(null);
                setConfirm(false);
              }}
            >
              Copiar selección a una nueva preparación
            </button>
          </div>
          {!canSend && (
            <p role="status">
              Envío no disponible. Revisa la configuración de correo del servidor.
            </p>
          )}
          <label className="oa-check">
            <input
              type="checkbox"
              disabled={busy || !canSend || batch.data.state !== 'prepared'}
              checked={confirm}
              onChange={(e) => setConfirm(e.target.checked)}
            />
            <span>Autorizo enviar este lote y reemplazar los enlaces anteriores.</span>
          </label>
          <button
            className="primary"
            disabled={
              busy ||
              !confirm ||
              !canSend ||
              batch.data.state !== 'prepared' ||
              batch.data.preview.items.some((p) => !p.eligible) ||
              (preview?.simulation && preview.digest !== batch.data.digest)
            }
            onClick={() =>
              run(async () => {
                await api(root + '/' + batch.data._id + '/enqueue', {
                  token,
                  method: 'POST',
                  headers: { 'If-Match': '"' + batch.data.version + '"' },
                  body: { confirm: true },
                });
                await open(batch.data._id);
                setRevision((v) => v + 1);
                setMessage(
                  caps.queueEnabled
                    ? 'Lote en cola. Consulta el estado de cada correo.'
                    : 'Envío procesado. Consulta el resultado de cada destinatario.',
                );
              })
            }
          >
            Confirmar envío de este lote
          </button>
          <h4>Trazabilidad de mensajes</h4>
          {!batch.messages.length ? (
            <p>Sin trabajos de transporte.</p>
          ) : (
            <ul>
              {batch.messages.map((m) => (
                <li key={m._id}>
                  {m.email} · {states[m.state]} · Intentos {m.attempts} · Origen{' '}
                  {m.source || 'aplicación'}
                  <p>
                    Trabajo {m.jobId} · Aceptado {date(m.acceptedAt)} · Entregado{' '}
                    {date(m.deliveredAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <h3>Lotes guardados</h3>
      {list?.data.map((b) => (
        <div key={b._id}>
          <button disabled={busy} onClick={() => run(() => open(b._id))}>
            {date(b.createdAt)} · {b.selections.length} destinatarios · {states[b.state]}
          </button>
        </div>
      ))}
      <div className="oa-actions">
        <button disabled={busy || page === 1} onClick={() => setPage(page - 1)}>
          Anterior
        </button>
        <span>Página {page}</span>
        <button
          disabled={busy || page * outreachLimits.pageSize >= (list?.total || 0)}
          onClick={() => setPage(page + 1)}
        >
          Siguiente
        </button>
      </div>
      {message && <p role="status">{message}</p>}
      {error && (
        <p role="alert" className="oa-error">
          {error}
        </p>
      )}
    </section>
  );
}
