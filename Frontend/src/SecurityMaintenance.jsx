import Loading from './Loading';
import React, { useState } from 'react';
import { api } from './api';
const status = { pending: 'Pendiente', expired: 'Vencida', revoked: 'Revocada' },
  labels = {
    email_tokens: 'Tokens de correo',
    reset_tokens: 'Tokens de recuperación',
    mfa_setup: 'Configuraciones MFA vencidas',
    mfa_challenges: 'Desafíos MFA vencidos',
    limits: 'Contadores de límites',
    risk: 'Contadores de riesgo',
    captcha_deduplication: 'Registros de uso de CAPTCHA',
    mail_jobs: 'Trabajos terminales de correo',
    mail_events: 'Eventos del proveedor',
  };
export default function SecurityMaintenance({ token }) {
  const [rows, setRows] = useState(null),
    [page, setPage] = useState(1),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [preview, setPreview] = useState(null),
    [history, setHistory] = useState(null);
  async function load(n = 1) {
    setBusy(true);
    setError('');
    try {
      setRows(await api('/security/invitations?page=' + n, { token }));
      setPage(n);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function act(row, action) {
    if (
      !window.confirm(
        action === 'revoke'
          ? '¿Revocar la invitación? Se conservarán la cuenta y sus asignaciones.'
          : '¿Solicitar otro enlace de invitación? El anterior dejará de servir.',
      )
    )
      return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const r = await api('/security/invitations/' + row.id, {
        token,
        method: 'POST',
        body: { action },
      });
      setMessage(r.message);
      await load(page);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function simulate() {
    setBusy(true);
    setError('');
    try {
      setPreview(await api('/security/maintenance/simulate', { token, method: 'POST', body: {} }));
      setHistory((await api('/security/maintenance', { token })).data);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label="Mantenimiento de seguridad">
      <h2>Mantenimiento e invitaciones</h2>
      <p>
        Las cuentas y sus asignaciones se conservan. Un correo sin verificar no significa que la
        cuenta esté abandonada.
      </p>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      {busy && <Loading label="Procesando…" />}
      <details>
        <summary>Simular limpieza</summary>
        <p>
          Solo contará artefactos vencidos y registrará la simulación. La aplicación de limpieza se
          ejecuta por separado en el servidor; no hay eliminación de cuentas.
        </p>
        <button disabled={busy} onClick={simulate}>
          Simular sin limpiar
        </button>
        {preview?.state === 'busy' ? (
          <p>Hay otro mantenimiento en curso. Intenta después.</p>
        ) : (
          preview?.categories && (
            <>
              <p>Cuentas protegidas: {preview.accounts.protected}. Cuentas a eliminar: 0.</p>
              <ul>
                {Object.entries(preview.categories).map(([key, value]) => (
                  <li key={key}>
                    {labels[key]}: {value.eligible}
                  </li>
                ))}
              </ul>
            </>
          )
        )}
        {history && (
          <details>
            <summary>Últimas ejecuciones</summary>
            {history.map((r) => (
              <p key={r._id}>
                {new Date(r.startedAt).toLocaleString('es-CL')} ·{' '}
                {r.mode === 'apply' ? 'Aplicación' : 'Simulación'} ·{' '}
                {r.state === 'completed'
                  ? 'Completada'
                  : r.state === 'interrupted'
                    ? 'Interrumpida; revisar conteos parciales'
                    : 'En curso'}
              </p>
            ))}
          </details>
        )}
      </details>
      <details>
        <summary>Revisar invitaciones</summary>
        <button disabled={busy} onClick={() => load()}>
          Consultar invitaciones
        </button>
        {rows && !rows.data.length && <p>No hay invitaciones pendientes de activación.</p>}
        {rows?.data.map((row) => (
          <article className="question-card" key={row.id}>
            <h3>{row.name || 'Representante pendiente'}</h3>
            <p>
              {status[row.status]} · {row.assignments} asignaciones conservadas ·{' '}
              {row.active ? 'Cuenta activa' : 'Cuenta inactiva'}
            </p>
            <p>
              Vencimiento del enlace:{' '}
              {row.expiresAt
                ? new Date(row.expiresAt).toLocaleString('es-CL')
                : 'Sin enlace vigente'}
            </p>
            {row.role === 'representative' && row.status !== 'revoked' && (
              <div className="security-mail-controls">
                <button disabled={busy || !row.active} onClick={() => act(row, 'resend')}>
                  Reenviar invitación
                </button>
                <button disabled={busy} onClick={() => act(row, 'revoke')}>
                  Revocar invitación
                </button>
              </div>
            )}
          </article>
        ))}
        {rows && (page > 1 || rows.total > 20) && (
          <nav aria-label="Páginas de invitaciones">
            <button disabled={busy || page === 1} onClick={() => load(page - 1)}>
              Anterior
            </button>
            <span>Página {page}</span>
            <button disabled={busy || page * 20 >= rows.total} onClick={() => load(page + 1)}>
              Siguiente
            </button>
          </nav>
        )}
      </details>
    </section>
  );
}
