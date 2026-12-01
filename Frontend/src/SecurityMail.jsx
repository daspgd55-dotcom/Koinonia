import PersonalEmpty from './PersonalEmpty';
import './AdminPanels.css';
import Loading from './Loading';
import React, { useEffect, useState } from 'react';
import { api } from './api';
import SecurityMaintenance from './SecurityMaintenance';
const states = {
  pending: 'En cola',
  processing: 'Procesando',
  retry: 'Espera de reintento',
  accepted: 'Aceptado por el proveedor',
  failed: 'Fallo',
  obsolete: 'Descartado',
  direct_pending: 'Envío directo sin confirmar',
};
const events = {
  'email.sent': 'Enviado por el proveedor',
  'email.delivered': 'Entregado al servidor destinatario',
  'email.delivery_delayed': 'Retrasado',
  'email.bounced': 'Rebotado',
  'email.complained': 'Queja',
  'email.failed': 'Fallo del proveedor',
};
const source = { application: 'Aplicación', provider: 'Proveedor', simulated: 'Simulado' },
  date = (v) => (v ? new Date(v).toLocaleString('es-CL') : 'Sin dato');
export default function SecurityMail({ token }) {
  const [data, setData] = useState(null),
    [page, setPage] = useState(1),
    [filter, setFilter] = useState(''),
    [revision, setRevision] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  useEffect(() => {
    let live = true;
    setBusy(true);
    setError('');
    api('/security/mail?page=' + page + (filter ? '&state=' + filter : ''), { token })
      .then((r) => {
        if (live) setData(r);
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
  }, [token, page, filter, revision]);
  async function retry(job) {
    if (!window.confirm('¿Dejar este trabajo en cola para reintentar? No se renovará el enlace.'))
      return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const r = await api('/security/mail/' + job.id + '/retry', { token, method: 'POST' });
      setMessage(r.message);
      setRevision((n) => n + 1);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  const volumes = data?.metrics.volumes || [],
    waiting = volumes.filter((x) => ['pending', 'retry', 'processing'].includes(x._id.state)),
    oldest = waiting.length ? Math.min(...waiting.map((x) => new Date(x.oldest).getTime())) : null;
  return (
    <main className="security-mail admin-panel">
      <h1>Seguridad y correo</h1>
      <p>
        Entregado significa recibido por el servidor destinatario. No confirma lectura, verificación
        de cuenta ni llegada a la bandeja principal.
      </p>
      {error && (
        <p role="alert" className="notice error">
          {error}{' '}
          <button className="text-button" onClick={() => setRevision((n) => n + 1)}>
            Reintentar consulta
          </button>
        </p>
      )}
      {message && (
        <p role="status" className="notice">
          {message}
        </p>
      )}
      {busy && <Loading label="Cargando…" />}
      {data && !error && (
        <>
          <section aria-label="Resumen de correo" className="security-mail-metrics">
            <article>
              <strong>{waiting.reduce((n, x) => n + x.count, 0)}</strong>
              <span>Trabajos pendientes</span>
            </article>
            <article>
              <strong>{data.metrics.outboxPending}</strong>
              <span>Pendientes de incorporar a la cola</span>
              <small>Desde: {date(data.metrics.outboxOldest)}</small>
            </article>
            <article>
              <strong>
                {oldest === null
                  ? 'Sin pendientes'
                  : Math.max(0, Math.floor((Date.now() - oldest) / 60000)) + ' min'}
              </strong>
              <span>Antigüedad del trabajo pendiente más antiguo</span>
            </article>
          </section>
          <details>
            <summary>Configuración y alcance</summary>
            <p>
              Transporte: {data.configuration.queueEnabled ? 'Cola' : 'Directo'}. Webhook:{' '}
              {data.configuration.webhookConfigured ? 'Configurado' : 'Sin configurar'}.
              Verificación obligatoria:{' '}
              {data.configuration.emailVerificationRequired ? 'Activa' : 'En pausa'}.
            </p>
            <p>
              CAPTCHA: {data.configuration.captchaMode}. Abuso avanzado:{' '}
              {data.configuration.advancedAbuseMode}. Retención: {data.retentionDays} días. Los
              datos simulados se identifican por separado. No hay seguimiento de aperturas.
            </p>
          </details>
          <details>
            <summary>Volumen, intentos y tiempos por origen</summary>
            {!volumes.length ? (
              <p>Sin datos registrados.</p>
            ) : (
              volumes.map((v, i) => (
                <p key={i}>
                  {source[v._id.source] || 'Origen no registrado'} · {states[v._id.state]}:{' '}
                  {v.count} mensajes, {v.attempts} intentos, {v.retries} reintentos. Tiempo medio
                  hasta aceptación:{' '}
                  {v.meanAcceptanceMs == null
                    ? 'Sin dato'
                    : Math.round(v.meanAcceptanceMs / 1000) + ' s'}
                  .
                </p>
              ))
            )}
            <h2>Eventos recibidos</h2>
            {!data.metrics.eventVolumes.length ? (
              <p>Sin eventos del proveedor. Esto no indica entrega ni ausencia de fallos.</p>
            ) : (
              data.metrics.eventVolumes.map((e, i) => (
                <p key={i}>
                  {source[e._id.source]} · {events[e._id.type]}: {e.count}
                </p>
              ))
            )}
            <p>
              Un mensaje puede tener varios eventos. Estos conteos no deben sumarse como mensajes
              distintos; incluyen eventos aún sin asociación.
            </p>
          </details>
          <div className="security-mail-controls">
            <button
              className="secondary"
              aria-pressed={filter === 'failed'}
              onClick={() => {
                setFilter('failed');
                setPage(1);
              }}
            >
              Revisar fallos
            </button>
            <button
              className="secondary"
              aria-pressed={filter === 'retry'}
              onClick={() => {
                setFilter('retry');
                setPage(1);
              }}
            >
              En espera de reintento
            </button>
            <details className="admin-filter-details">
              <summary>Otros estados{filter ? ' · ' + states[filter] : ' · Todos'}</summary>
              <label>
                Estado del trabajo
                <select
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Todos</option>
                  {Object.entries(states).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </details>
            <button className="secondary" disabled={busy} onClick={() => setRevision((n) => n + 1)}>
              Actualizar
            </button>
          </div>
          <section aria-label="Trabajos de correo">
            {!data.data.length ? (
              <PersonalEmpty
                title={
                  filter
                    ? 'No hay trabajos en este estado'
                    : 'Todavía no hay trabajos de correo registrados'
                }
              >
                {filter
                  ? 'Selecciona otro estado para consultar los demás trabajos.'
                  : 'Los trabajos aparecerán cuando se registren solicitudes de envío. No se generan envíos desde esta vista.'}
              </PersonalEmpty>
            ) : (
              data.data.map((j) => (
                <article className="question-card" key={j.id}>
                  <h2>{states[j.state]}</h2>
                  <p>
                    {source[j.source] || 'Origen no registrado'} ·{' '}
                    {j.transport === 'direct' ? 'Envío directo' : 'Cola'} · {j.attempts} intentos
                  </p>
                  <p>Estado del proveedor: {events[j.providerStatus] || 'Sin evento confirmado'}</p>
                  <p>
                    Creado: {date(j.createdAt)}
                    {j.nextAttemptAt ? ' · Próximo intento: ' + date(j.nextAttemptAt) : ''}
                  </p>
                  {j.failure && <p>Motivo técnico: {j.failure}</p>}
                  <details>
                    <summary>Identificadores y auditoría</summary>
                    <p className="mail-id">
                      Mensaje: {j.id}
                      <br />
                      Proveedor: {j.providerId || 'Sin identificador'}
                    </p>
                    {j.events.map((e, i) => (
                      <p key={i}>
                        {source[e.source]} · {events[e.type]} · {date(e.occurredAt)}
                      </p>
                    ))}
                    {j.audit.map((a, i) => (
                      <p key={i}>
                        Reintento solicitado · {date(a.at)} · Administrador {a.actor}
                      </p>
                    ))}
                  </details>
                  {j.canRetry ? (
                    <button disabled={busy} onClick={() => retry(j)}>
                      Reintentar este trabajo
                    </button>
                  ) : (
                    ['failed', 'retry', 'obsolete'].includes(j.state) && (
                      <p>
                        No elegible para reintento manual: debe conservar contenido, enlace vigente,
                        intentos disponibles y haber cumplido su espera. Los fallos definitivos no
                        se reenvían.
                      </p>
                    )
                  )}
                </article>
              ))
            )}
          </section>
          {(page > 1 || data.total > 20) && (
            <nav className="pagination" aria-label="Páginas de correo">
              <button disabled={busy || page <= 1} onClick={() => setPage((p) => p - 1)}>
                Anterior
              </button>
              <span> Página {page} </span>
              <button
                disabled={busy || page * 20 >= data.total}
                onClick={() => setPage((p) => p + 1)}
              >
                Siguiente
              </button>
            </nav>
          )}
          <details className="admin-guidance">
            <summary>Mantenimiento e invitaciones</summary>
            <SecurityMaintenance token={token} />
          </details>
        </>
      )}
    </main>
  );
}
