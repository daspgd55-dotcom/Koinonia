import React, { useEffect, useState } from 'react';
import { api } from './api';
const displayReason = (value) =>
  value === 'InvitaciÃ³n no disponible' ? 'Invitación no disponible' : value;
const states = {
    blocked: 'Requiere resolución',
    pending: 'Pendiente de Make',
    prepared: 'Enlace preparado · pendiente de envío',
    reserved: 'Reservado por Make',
    accepted: 'Aceptado por Gmail',
    failed: 'Envío fallido',
    uncertain: 'Revisar Gmail antes de reenviar',
    cancelled: 'Cancelado',
  },
  date = (v) => (v ? new Date(v).toLocaleString('es-CL') : '—');
export default function ChurchMakeQueue({ token, onOpen }) {
  const [kind, setKind] = useState(''),
    [trash, setTrash] = useState(false),
    [page, setPage] = useState(1),
    [result, setResult] = useState(null),
    [refresh, setRefresh] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [selected, setSelected] = useState([]),
    [failures, setFailures] = useState([]),
    [finalPlan, setFinalPlan] = useState(null),
    [finalSelected, setFinalSelected] = useState([]);
  useEffect(() => {
    let active = true;
    setResult(null);
    setError('');
    api(
      '/church-make-messages?' +
        new URLSearchParams({ page, trash: String(trash), ...(kind ? { kind } : {}) }),
      { token },
    )
      .then((r) => {
        if (active)
          setResult({
            ...r,
            data: r.data.map((m) => ({
              ...m,
              invitation:
                m.invitationDetails ||
                (typeof m.invitation === 'object' ? m.invitation : { _id: m.invitation }),
            })),
          });
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [token, kind, page, trash, refresh]);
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
  async function prepare(ids) {
    await run(async () => {
      setFailures([]);
      let ok = 0;
      const failed = [];
      for (let i = 0; i < ids.length; i++) {
        setNotice(`Preparando ${i + 1} de ${ids.length}…`);
        try {
          const r = await api('/church-make-messages/' + ids[i] + '/prepare', {
            token,
            method: 'POST',
            body: {},
          });
          if (r.state === 'prepared') ok++;
          else
            failed.push({
              id: ids[i],
              reason: r.reason || 'No se preparó: ' + (states[r.state] || r.state),
            });
        } catch (e) {
          failed.push({ id: ids[i], reason: e.message });
        }
      }
      setFailures(failed);
      setSelected(failed.map((f) => f.id));
      setNotice(
        `${ok} enlaces preparados; ${failed.length} pendientes de resolver. No se enviaron correos.`,
      );
      setRefresh((v) => v + 1);
    });
  }
  async function reviewFinalAttempts() {
    await run(async () => {
      setNotice('Separando invitaciones iniciales aceptadas, fallidas e inciertas…');
      const r = await api('/church-make-messages/final-attempt-candidates', {
        token,
        timeoutMs: 180000,
      });
      setFinalPlan(r);
      setFinalSelected([]);
      setNotice(
        `Revisión lista: ${r.items.length} invitaciones iniciales disponibles para el último intento.`,
      );
    });
  }
  async function queueFinalAttempts() {
    await run(async () => {
      const r = await api('/church-make-messages/final-attempts', {
        token,
        method: 'POST',
        body: { ids: finalSelected },
        timeoutMs: 180000,
      });
      setFinalPlan(null);
      setFinalSelected([]);
      setSelected([]);
      setRefresh((v) => v + 1);
      setNotice(
        `${r.count} invitaciones agregadas a la cola como último intento. No se enviaron correos; selecciónalas y prepara sus enlaces para Make.`,
      );
    });
  }
  async function discard(m) {
    await run(async () => {
      await api('/church-make-messages/' + m._id + '/trash', {
        token,
        method: 'POST',
        body: { restore: trash },
      });
      setSelected((v) => v.filter((id) => id !== m._id));
      setRefresh((v) => v + 1);
      setNotice(
        trash
          ? 'Mensaje restaurado. No se envió ni preparó automáticamente.'
          : 'Mensaje movido a papelera.',
      );
    });
  }
  return (
    <section className="oa-card">
      <h2>Cola Make y renovaciones</h2>
      <p>
        Prepara enlaces y deja que Make recoja los mensajes. Preparar inicia la vigencia: Make tiene
        hasta 23 horas para recogerlos.
      </p>
      <div className="oa-actions">
        <button
          disabled={busy}
          aria-pressed={!trash}
          onClick={() => {
            setTrash(false);
            setPage(1);
            setSelected([]);
          }}
        >
          Mensajes
        </button>
        <button
          disabled={busy}
          aria-pressed={trash}
          onClick={() => {
            setTrash(true);
            setPage(1);
            setSelected([]);
          }}
        >
          Papelera de mensajes
        </button>
        <label>
          Mostrar
          <select
            disabled={busy}
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              setPage(1);
              setSelected([]);
            }}
          >
            <option value="">Todos</option>
            <option value="renewal">Solicitudes de nuevo enlace</option>
            <option value="initial">Invitaciones iniciales</option>
            <option value="member">Aceptación de representantes · recuperación</option>
          </select>
        </label>
        <button disabled={busy} onClick={() => setRefresh((v) => v + 1)}>
          Actualizar
        </button>
      </div>
      {!trash && kind === 'initial' && (
        <section className="oa-card">
          <h3>Último intento de invitaciones iniciales</h3>
          <p>
            Revisa los correos iniciales que Gmail aceptó y que aún pueden volver a invitarse. Los
            envíos fallidos, inciertos o que siguen reservados se cuentan por separado y nunca se
            agregan aquí. “Aceptado por Gmail” confirma recepción por el servidor de correo, no la
            llegada a la bandeja de entrada.
          </p>
          <button disabled={busy} onClick={reviewFinalAttempts}>
            Revisar invitaciones iniciales enviadas
          </button>
          {finalPlan && (
            <>
              <p>
                Aceptadas por Gmail: {finalPlan.counts.accepted} · Disponibles para seleccionar:{' '}
                {finalPlan.counts.eligible} · Ya tienen último intento:{' '}
                {finalPlan.counts.alreadyAttempted} · No elegibles por estado actual:{' '}
                {finalPlan.counts.notCurrentlyEligible}
              </p>
              <p>
                Separadas de esta cola: fallidas {finalPlan.counts.failed} · inciertas{' '}
                {finalPlan.counts.uncertain} · aún reservadas {finalPlan.counts.inProgress}
              </p>
              <div className="oa-actions">
                <button
                  disabled={busy || !finalPlan.items.length}
                  onClick={() => setFinalSelected(finalPlan.items.map((i) => i.id))}
                >
                  Seleccionar todas las disponibles ({finalPlan.items.length})
                </button>
                <button
                  disabled={busy || !finalSelected.length}
                  onClick={() => setFinalSelected([])}
                >
                  Limpiar selección
                </button>
                <button
                  className="primary"
                  disabled={busy || !finalSelected.length}
                  onClick={queueFinalAttempts}
                >
                  Agregar {finalSelected.length} al último intento
                </button>
              </div>
              {finalPlan.items.map((item) => (
                <label className="oa-check" key={item.id}>
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={finalSelected.includes(item.id)}
                    onChange={(e) =>
                      setFinalSelected((v) =>
                        e.target.checked ? [...v, item.id] : v.filter((id) => id !== item.id),
                      )
                    }
                  />
                  <span>
                    <strong>{item.churchName}</strong>
                    <br />
                    {item.email}
                  </span>
                </label>
              ))}
            </>
          )}
        </section>
      )}
      {!trash && kind !== 'member' && (
        <div className="oa-actions">
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                setNotice('Comprobando qué mensajes pueden prepararse…');
                const r = await api(
                  '/church-make-messages/preparable?' + new URLSearchParams(kind ? { kind } : {}),
                  { token, timeoutMs: 180000 },
                );
                setSelected(r.ids);
                setNotice(
                  `${r.ids.length} mensajes seleccionados en todas las páginas. Una solicitud por ciclo.`,
                );
              })
            }
          >
            Seleccionar todos los preparables
          </button>
          <button disabled={busy || !selected.length} onClick={() => setSelected([])}>
            Limpiar selección
          </button>
          <button
            className="primary"
            disabled={busy || !selected.length}
            onClick={() => prepare(selected)}
          >
            Preparar {selected.length} enlaces
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="oa-error">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {failures.length > 0 && (
        <details open>
          <summary>Mensajes que requieren revisión ({failures.length})</summary>
          {failures.map((f) => (
            <p key={f.id}>
              {f.id}: {f.reason}
            </p>
          ))}
        </details>
      )}
      {!result && !error ? (
        <p>Cargando cola…</p>
      ) : result && !result.data.length ? (
        <p>No hay mensajes.</p>
      ) : (
        result?.data.map((m) => (
          <div key={m._id} className="oa-queue-row">
            {!trash && m.kind !== 'member' && (
              <label className="oa-check">
                <input
                  type="checkbox"
                  disabled={busy || !m.canPrepare}
                  checked={selected.includes(m._id)}
                  onChange={(e) =>
                    setSelected((v) =>
                      e.target.checked ? [...v, m._id] : v.filter((id) => id !== m._id),
                    )
                  }
                />
                <span>Seleccionar {m.invitation?.recipient?.email || 'mensaje'}</span>
              </label>
            )}
            <details className="oa-fold">
              <summary>
                <strong>
                  {m.invitation?.registration?.church?.name || m.invitation?.church?.identification?.name || 'Ficha no disponible'}
                </strong>{' '}
                ·{' '}
                {m.kind === 'renewal'
                  ? 'Renovación'
                  : m.kind === 'member'
                    ? 'Aceptación de rol'
                    : 'Invitación inicial'}{' '}
                · <span className="oa-badge">{states[m.state] || m.state}</span>
              </summary>
              <p>{m.member?.email || m.invitation?.recipient?.email}</p>
              {m.invitation?.registration?.reference && <p>Inscripción · {m.invitation.registration.reference}</p>}
              {m.member && <p>Representante · {m.member.subrole}</p>}
              <p>
                Registrada: {date(m.createdAt)} · Recogida hasta: {date(m.expiresAt)}
              </p>
              {m.reason && <p>{displayReason(m.reason)}</p>}
              {!m.canPrepare && !trash && ['cancelled', 'blocked'].includes(m.state) && (
                <p>
                  Abre la invitación para revisar vigencia, estado o entregas pendientes antes de
                  preparar.
                </p>
              )}
              <div className="oa-actions">
                {m.canPrepare && !trash && (
                  <button disabled={busy} onClick={() => prepare([m._id])}>
                    Preparar enlace
                  </button>
                )}
                {m.invitation?._id && (
                  <button disabled={busy} onClick={() => onOpen(m.invitation._id)}>
                    Abrir invitación
                  </button>
                )}
                <button
                  disabled={busy || ['reserved', 'uncertain'].includes(m.state)}
                  onClick={() => discard(m)}
                >
                  {trash ? 'Restaurar mensaje' : 'Descartar a papelera'}
                </button>
              </div>
              {['reserved', 'uncertain'].includes(m.state) && (
                <p>
                  Revisa primero el envío en Gmail; no se puede descartar mientras su resultado esté
                  pendiente.
                </p>
              )}
            </details>
          </div>
        ))
      )}
      <div className="oa-actions">
        <button disabled={page === 1 || busy} onClick={() => setPage((p) => p - 1)}>
          Anterior
        </button>
        <span>
          Página {page} · {result?.total || 0} mensajes
        </span>
        <button
          disabled={!result || page * 20 >= result.total || busy}
          onClick={() => setPage((p) => p + 1)}
        >
          Siguiente
        </button>
      </div>
    </section>
  );
}
