import React, { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { outreachRoleLabels as roles } from './representativeRoles';
import { reasons as mailReasons } from './ChurchOutreachMailAdmin';
import { root, label, date, location } from './churchOutreachAdminConfig';
import { sendApprovedMembers } from './churchOutreachDelivery';
export default function Detail({ id, token, draft, setDraft, onChanged, onBack, onSelectMail }) {
  const [sendReport, setSendReport] = useState('');
  const [context, setContext] = useState(null),
    [events, setEvents] = useState(null),
    [eventPage, setEventPage] = useState(1),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [link, setLink] = useState('');
  const alive = useRef(true),
    errorRef = useRef(null);
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  useEffect(() => {
    alive.current = true;
    let live = true;
    Promise.all([api(root + '/' + id, { token }), api(root + '/' + id + '/events', { token })])
      .then(([c, e]) => {
        if (!live) return;
        setContext(c);
        setEvents(e);
        if (!draft)
          setDraft({
            version: c.data.version,
            fingerprint: c.target.fingerprint,
            reason: '',
            message: '',
            people: {},
            inactive: false,
            team: false,
          });
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
      alive.current = false;
    };
  }, [id, token]);
  const update = (k, v) => setDraft({ ...draft, [k]: v });
  async function reload() {
    const c = await api(root + '/' + id, { token });
    setContext(c);
    setEvents(
      await api(root + '/' + id + '/events?' + new URLSearchParams({ page: eventPage }), { token }),
    );
    return c;
  }
  async function run(fn) {
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await fn();
    } catch (e) {
      if (alive.current) setError(e.message);
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  async function mutate(path, body) {
    await run(async () => {
      const signature = JSON.stringify({ version: draft.version, body }),
        command =
          draft.command?.signature === signature
            ? draft.command
            : { signature, key: crypto.randomUUID() };
      if (path === '/review') setDraft({ ...draft, command });
      const r = await api(root + '/' + id + path, {
        token,
        method: 'POST',
        headers: {
          'If-Match': '"' + draft.version + '"',
          ...(path === '/review' ? { 'Idempotency-Key': command.key } : {}),
        },
        body,
      });
      setDraft({
        ...draft,
        command: undefined,
        ...(path === '/review' ? { people: {} } : {}),
        version: r.data?.version || r.version,
      });
      setMessage('Cambio guardado. No se envió correo ni se sustituyó el equipo.');
      onChanged();
      await reload();
    });
  }
  async function review(action) {
    if (action === 'clarify' && !draft.message.trim()) {
      setError('Escribe la aclaración para el contacto.');
      return;
    }
    if (action === 'people' && !Object.values(draft.people).some((p) => p.state !== 'pending')) {
      setError('Selecciona al menos una decisión para guardar.');
      return;
    }
    let body = { action, reason: draft.reason.trim() || 'Sin motivo adicional' };
    if (action === 'clarify') body.message = draft.message;
    if (action === 'people')
      body = {
        ...body,
        targetFingerprint: draft.fingerprint,
        people: Object.entries(draft.people)
          .filter(([, p]) => p.state !== 'pending')
          .map(([email, p]) => ({ email, ...p })),
      };
    await mutate('/review', body);
  }
  const sendApproved = () => sendApprovedMembers({ id, token, members: context.members });
  const resendFailed = !!context?.mails?.some((m) => m.kind === 'member' && m.state === 'failed');
  async function queueFailedMembers() {
    await run(async () => {
      const r = await api(root + '/' + id + '/make-failed-members', {
        token,
        method: 'POST',
        body: {},
      });
      setSendReport(
        r.notice + (r.added ? ' · ' + r.added + ' correo(s) agregado(s) a la cola Make.' : ''),
      );
      await reload();
    });
  }
  async function issue() {
    await run(async () => {
      const r = await api(root + '/' + id + '/link', {
        token,
        method: 'POST',
        headers: { 'If-Match': '"' + draft.version + '"' },
        body: {},
      });
      setLink(new URL(r.path, window.location.origin).href);
      setDraft({ ...draft, version: r.version });
      setMessage('Enlace generado; no enviado. Se invalidaron los accesos anteriores.');
      onChanged();
      await reload();
    });
  }
  if (!context || !draft)
    return (
      <section className="oa-card">
        <button onClick={onBack}>Volver</button>
        <p role="status">Cargando invitación…</p>
        {error && <p role="alert">{error}</p>}
        <button
          onClick={() =>
            run(async () => {
              const c = await reload();
              if (!draft)
                setDraft({
                  version: c.data.version,
                  fingerprint: c.target.fingerprint,
                  reason: '',
                  message: '',
                  people: {},
                  inactive: false,
                  team: false,
                });
            })
          }
        >
          Reintentar
        </button>
      </section>
    );
  const row = context.data,
    stale = draft.version !== row.version,
    canReview = ['received', 'approved', 'needs_clarification'].includes(row.response.state),
    live = ['draft', 'ready'].includes(row.lifecycle) && new Date(row.expiresAt) > new Date();
  return (
    <section className="oa-card">
      <button onClick={onBack} disabled={busy}>
        ← Volver a la bandeja
      </button>
      <h2>{context.church?.identification?.name || 'Ficha no disponible'}</h2>
      <p>
        {location(context.church)} · {context.church?.active ? 'Activa' : 'Inactiva'}
      </p>
      <p>
        <strong>{row.recipient.email}</strong> · Ciclo {row.reference}
      </p>
      <p>
        Creada: {date(row.createdAt)} · Vence: {date(row.expiresAt)}
      </p>
      <dl className="oa-status">
        <div>
          <dt>Ciclo</dt>
          <dd>{label(row.lifecycle)}</dd>
        </div>
        <div>
          <dt>Entrega</dt>
          <dd>{label(row.delivery?.state)}</dd>
        </div>
        <div>
          <dt>Revisión</dt>
          <dd>{label(row.review?.state)}</dd>
        </div>
        <div>
          <dt>Respuesta</dt>
          <dd>{label(row.response.state)}</dd>
        </div>
      </dl>
      <details>
        <summary>Procedencia y contexto</summary>
        <p>Contacto publicado: {context.church?.contact?.email || 'No registrado'}</p>
        <p>
          {row.contactSource.kind} ·{' '}
          {row.contactSource.collectedAt
            ? date(row.contactSource.collectedAt)
            : 'Fecha de obtención no indicada'}
        </p>
        <p>{row.contactSource.url}</p>
        <p>{row.contactSource.evidence}</p>
        <p>{row.note}</p>
      </details>
      <details className="oa-fold">
        <summary>Equipo existente · {context.team.length}</summary>
        {context.team.length ? (
          <ul>
            {context.team.map((p) => (
              <li key={p._id}>
                {p.name || p.email} · {p.email} · {roles[p.subrole]}
                {!p.active ? ' · Cuenta inactiva' : ''}
              </li>
            ))}
          </ul>
        ) : (
          <p>No hay representantes registrados en esta ficha.</p>
        )}
        <p>Las aprobaciones de esta bandeja no reemplazan ni modifican estas asignaciones.</p>
      </details>
      <h3>Respuesta recibida</h3>
      {row.response.respondent ? (
        <p>
          {row.response.respondent.name} · {row.response.respondent.relationship} ·{' '}
          {row.respondentParticipates ? 'También participa' : 'Solo coordina'} ·{' '}
          {date(row.response.submittedAt)}
        </p>
      ) : (
        <p>Todavía no se recibió una propuesta.</p>
      )}
      {row.consent && (
        <p>
          Términos {row.consent.termsVersion} · Privacidad {row.consent.privacyVersion} · Aceptación{' '}
          {date(row.consent.acceptedAt)}
        </p>
      )}
      <h3>Personas y funciones propuestas</h3>
      <p>
        Aprobar no acredita aceptación individual ni activa acceso. Cada persona debe aceptar con
        una cuenta del correo destinatario. Si falta administración, primero debe aceptar alguien
        con esa función.
      </p>
      <fieldset disabled={busy}>
        <div className="oa-people">
          {row.proposedRepresentatives.map((p) => {
            const choice = draft.people[p.email] || {
              state: 'pending',
              subrole: p.approvedSubrole || p.proposedSubrole,
              changeExistingRole: false,
            };
            const change = (k, v) =>
              update('people', { ...draft.people, [p.email]: { ...choice, [k]: v } });
            return (
              <section key={p.email}>
                <h4>
                  {p.name} · {p.email}
                </h4>
                <p>Propuso: {roles[p.proposedSubrole]}</p>
                {context.team.some((u) => u.email?.toLowerCase() === p.email) && (
                  <p>
                    Este correo ya pertenece al equipo existente. Su función actual se conserva
                    salvo que marques un cambio deliberado.
                  </p>
                )}
                <p>
                  Revisión: {label(p.reviewState)} · Aceptación:{' '}
                  {p.acceptanceState === 'accepted'
                    ? 'Aceptada por la persona'
                    : label(p.acceptanceState)}{' '}
                  · Activación: {label(p.activationState)}
                </p>
                <label>
                  Decisión para {p.name}
                  <select value={choice.state} onChange={(e) => change('state', e.target.value)}>
                    <option value="pending">Sin cambios</option>
                    <option value="approved">Aprobar</option>
                    <option value="rejected">Rechazar</option>
                  </select>
                </label>
                <label>
                  Función aprobada
                  <select
                    value={choice.subrole}
                    onChange={(e) => change('subrole', e.target.value)}
                  >
                    {Object.entries(roles).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="oa-check">
                  <input
                    type="checkbox"
                    checked={!!choice.changeExistingRole}
                    onChange={(e) => change('changeExistingRole', e.target.checked)}
                  />
                  <span>
                    Cambiar deliberadamente la función de esta persona si ya pertenece al equipo. El
                    motivo escrito documenta esta decisión.
                  </span>
                </label>
              </section>
            );
          })}
        </div>
        <label>
          Motivo de la revisión o acción (opcional)
          <textarea
            maxLength={2000}
            value={draft.reason}
            onChange={(e) => update('reason', e.target.value)}
          />
        </label>
        <button disabled={!live || !canReview || stale} onClick={() => review('people')}>
          Guardar decisiones seleccionadas
        </button>
        <details>
          <summary>Pedir aclaración</summary>
          <label>
            Mensaje para el contacto
            <textarea
              maxLength={2000}
              value={draft.message}
              onChange={(e) => update('message', e.target.value)}
            />
          </label>
          <p>
            Se guarda como comunicación preparada, sin envío. Invalida las aprobaciones pendientes;
            después podrás generar un enlace nuevo para responder.
          </p>
          <button disabled={!live || !canReview || stale} onClick={() => review('clarify')}>
            Registrar solicitud de aclaración
          </button>
        </details>
        <details>
          <summary>Revisar destino y preparar acceso</summary>
          <p>
            {context.target.reason || 'Revisa la ficha y su equipo antes de habilitar el enlace.'}
          </p>
          <label className="oa-check">
            <input
              type="checkbox"
              checked={draft.inactive}
              onChange={(e) => update('inactive', e.target.checked)}
            />
            <span>Revisé que la ficha está inactiva, si corresponde.</span>
          </label>
          <label className="oa-check">
            <input
              type="checkbox"
              checked={draft.team}
              onChange={(e) => update('team', e.target.checked)}
            />
            <span>Revisé el equipo existente y no lo sustituiré automáticamente.</span>
          </label>
          <button
            disabled={!live || stale}
            onClick={() =>
              mutate('/actions', {
                action: 'review_target',
                reason: draft.reason.trim() || 'Destino revisado por administración',
                acknowledgeInactive: draft.inactive,
                acknowledgeExistingTeam: draft.team,
              })
            }
          >
            Confirmar revisión del destino
          </button>
          <button
            disabled={
              !context.readiness.preparationReady ||
              stale ||
              !['awaiting_response', 'needs_clarification'].includes(row.response.state)
            }
            onClick={issue}
          >
            Generar / renovar enlace personal (sin enviar)
          </button>
          <p>
            {stale
              ? 'Actualiza el contexto y acepta la nueva versión del borrador.'
              : !live
                ? 'El ciclo ya no está vigente.'
                : !['awaiting_response', 'needs_clarification'].includes(row.response.state)
                  ? 'Ya hay una respuesta. Usa las invitaciones individuales de abajo.'
                  : !context.readiness.preparationReady
                    ? 'Confirma primero la revisión de la ficha y del equipo existente.'
                    : 'El enlace está disponible.'}{' '}
            No hay envíos automáticos al guardar ni aprobar.
          </p>
          {link && (
            <label>
              Enlace personal; trátalo como una credencial
              <input readOnly value={link} onFocus={(e) => e.target.select()} />
            </label>
          )}
        </details>
        <details>
          <summary>Rechazar, cerrar o detener contacto</summary>
          <div className="oa-actions">
            <button disabled={!live || !canReview || stale} onClick={() => review('reject')}>
              Rechazar propuesta
            </button>
            <button
              disabled={stale || ['revoked', 'closed'].includes(row.lifecycle)}
              onClick={() =>
                mutate('/actions', {
                  action: 'close',
                  reason: draft.reason.trim() || 'Sin motivo adicional',
                })
              }
            >
              Cerrar ciclo
            </button>
            <button
              disabled={stale || row.noContact?.requested}
              onClick={() =>
                mutate('/actions', {
                  action: 'no_contact',
                  reason: draft.reason.trim() || 'Sin motivo adicional',
                })
              }
            >
              Registrar no contacto
            </button>
          </div>
        </details>
      </fieldset>
      <div className="oa-sync">
        <p>
          Versión del borrador: {draft.version} · Contexto cargado: {row.version}. Tus notas y
          decisiones se conservan al actualizar.
        </p>
        <button disabled={busy} onClick={() => run(reload)}>
          Actualizar contexto
        </button>
        {(stale || draft.fingerprint !== context.target.fingerprint) && (
          <>
            <p role="status">Contrasta tus decisiones con el nuevo contexto antes de continuar.</p>
            <button
              disabled={busy}
              onClick={() =>
                setDraft({
                  ...draft,
                  version: row.version,
                  fingerprint: context.target.fingerprint,
                })
              }
            >
              Revisé los cambios; usar esta versión
            </button>
          </>
        )}
      </div>
      <button
        disabled={busy}
        onClick={() =>
          onSelectMail({ invitation: id, kind: 'institutional', label: row.recipient.email })
        }
      >
        Añadir contacto institucional al lote de correo
      </button>
      <h3>Invitaciones individuales</h3>
      {context.members?.length > 0 && (
        <>
          <button
            type="button"
            className="primary"
            disabled={busy || !live || stale || resendFailed}
            onClick={() =>
              run(async () => {
                setSendReport('Comprobando destinatarios y procesando las invitaciones…');
                try {
                  const r = await sendApproved();
                  const details = [
                    ...(r.messages || []).map((m) => m.email + ' · ' + label(m.state)),
                    ...(r.excluded || []).map(
                      (m) => m.email + ' · ' + m.reasons.map((k) => mailReasons[k] || k).join(', '),
                    ),
                  ];
                  setSendReport(
                    [
                      !r.processed
                        ? 'No se envió ningún correo.'
                        : r.queued
                          ? 'Invitaciones en cola: ' + r.processed + '.'
                          : 'Invitaciones procesadas: ' + r.processed + '.',
                      ...details,
                    ].join('\n'),
                  );
                } catch (e) {
                  setSendReport('No se pudo confirmar el envío. ' + e.message);
                  return;
                }
                const fresh = await reload();
                setDraft({ ...draft, version: fresh.data.version });
              })
            }
          >
            {resendFailed
              ? 'Resend detenido por un fallo registrado'
              : 'Enviar invitaciones a representantes aprobados'}
          </button>
          {resendFailed && (
            <>
              <p role="alert">
                Resend registró un fallo en este ciclo. Detén los envíos directos; puedes pasar los
                correos fallidos a Make y continuar desde la cola.
              </p>
              <button
                type="button"
                className="secondary"
                disabled={busy || !live || stale}
                onClick={queueFailedMembers}
              >
                Agregar invitaciones fallidas a cola Make
              </button>
            </>
          )}
          <p role="status" style={{ whiteSpace: 'pre-line' }}>
            {!live
              ? 'Envío bloqueado: el ciclo ya no está vigente.'
              : stale
                ? 'Actualiza el contexto y confirma la versión antes de enviar.'
                : sendReport}
          </p>
        </>
      )}
      <p>
        Preparadas al aprobar; no crean cuentas ni envían correo. Generar o renovar un enlace
        invalida el anterior. Una revocación no retira accesos ya aceptados.
      </p>
      {context.members?.map((m) => (
        <article key={m._id}>
          <strong>{m.email}</strong>
          <button
            disabled={busy}
            onClick={() =>
              onSelectMail({ invitation: id, kind: 'member', email: m.email, label: m.email })
            }
          >
            Añadir representante al lote de correo
          </button>
          <p>
            {roles[m.subrole]} ·{' '}
            {m.effectiveState === 'accepted' ? 'Aceptada por la persona' : label(m.effectiveState)}{' '}
            · Vence {date(m.expiresAt)}
          </p>
          <button
            disabled={
              busy ||
              stale ||
              !live ||
              ['accepted', 'declined', 'revoked', 'expired'].includes(m.effectiveState)
            }
            onClick={() =>
              run(async () => {
                const r = await api(root + '/' + id + '/member-link', {
                  token,
                  method: 'POST',
                  headers: { 'If-Match': '"' + draft.version + '"' },
                  body: { email: m.email },
                });
                setLink(new URL(r.path, window.location.origin).href);
                setDraft({ ...draft, version: r.version });
                setMessage('Enlace individual generado, sin envío.');
                onChanged();
                await reload();
              })
            }
          >
            Generar / renovar enlace individual
          </button>
          <button
            disabled={busy || stale || m.state === 'accepted' || m.state === 'revoked'}
            onClick={() =>
              mutate('/member-revoke', {
                email: m.email,
                reason: draft.reason.trim() || 'Sin motivo adicional',
              })
            }
          >
            Revocar invitación individual
          </button>
        </article>
      ))}
      {link && (
        <label>
          Último enlace personal generado (sin enviar)
          <input readOnly value={link} onFocus={(e) => e.target.select()} />
        </label>
      )}
      <details className="oa-fold">
        <summary>Comunicaciones y estado de entrega</summary>
        {context.mails?.map((m) => (
          <p key={m._id}>
            {m.email} · {m.kind === 'member' ? 'Individual' : 'Institucional'} · {label(m.state)} ·
            Origen {m.source || 'aplicación'} · Trabajo {m.jobId}
          </p>
        ))}
        <p>
          Entrega institucional: {label(row.delivery?.state)} · Intentos registrados:{' '}
          {row.delivery?.attempts || 0}
        </p>
        {row.communications?.map((c, i) => (
          <article key={i}>
            <strong>
              {label(c.state)} · {date(c.at)}
            </strong>
            <p>{c.text}</p>
          </article>
        ))}
        {!row.communications?.length && <p>No hay comunicaciones preparadas.</p>}
      </details>
      <details className="oa-fold">
        <summary>Historial · {events?.pagination.total || 0} cambios</summary>
        <ol>
          {events?.data.map((e) => (
            <li key={e._id}>
              {date(e.at)} · {e.action} ·{' '}
              {e.actorType === 'recipient'
                ? 'Contacto con sesión'
                : e.actorType === 'member'
                  ? 'Representante destinatario'
                  : 'Administrador'}
              <p>{e.reason}</p>
              {e.decisions?.map((d) => (
                <p key={d.email}>
                  {d.email} · {label(d.state)} · {roles[d.subrole] || 'Sin función aprobada'}
                </p>
              ))}
            </li>
          ))}
        </ol>
        <div className="oa-actions">
          <button
            disabled={busy || eventPage === 1}
            onClick={() =>
              run(async () => {
                setEvents(
                  await api(root + '/' + id + '/events?page=' + (eventPage - 1), { token }),
                );
                setEventPage(eventPage - 1);
              })
            }
          >
            Historial anterior
          </button>
          <button
            disabled={busy || eventPage * 50 >= (events?.pagination.total || 0)}
            onClick={() =>
              run(async () => {
                setEvents(
                  await api(root + '/' + id + '/events?page=' + (eventPage + 1), { token }),
                );
                setEventPage(eventPage + 1);
              })
            }
          >
            Más historial
          </button>
        </div>
      </details>
      {message && <p role="status">{message}</p>}
      {error && (
        <p ref={errorRef} tabIndex={-1} role="alert" className="oa-error">
          {error}
        </p>
      )}
    </section>
  );
}
