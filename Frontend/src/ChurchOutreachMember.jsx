import { memberRoleLabels as roles } from './representativeRoles';
import React, { useState } from 'react';
import { api } from './api';
import './ChurchOutreach.css';

export default function ChurchOutreachMember({ route, token, user, onRelogin, onSwitchAccount }) {
  const raw = new URLSearchParams(route.split('?')[1] || '').get('token') || '',
    [info, setInfo] = useState(null),
    [result, setResult] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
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
  async function inspect() {
    await run(async () => {
      const value = await api('/church-outreach-members/inspect', {
        token,
        method: 'POST',
        body: { token: raw },
      });
      if (value.accepted) setResult({ ...value, reauthRequired: false, replayed: true });
      else setInfo(value);
    });
  }
  async function respond(answer) {
    await run(async () => {
      const value = await api('/church-outreach-members/respond', {
        token,
        method: 'POST',
        body: { token: raw, answer },
      });
      setResult(value);
      setInfo(null);
      history.replaceState(null, '', location.pathname + location.search + '#/invitacion-equipo');
    });
  }
  return (
    <main className="outreach-page">
      <div className="outreach-header">
        <span className="eyebrow">INVITACIÓN AL EQUIPO</span>
        <h1>Tu participación en Koinonía</h1>
        <p>
          El enlace es personal. Abrirlo no acepta ni concede permisos. Debes usar una cuenta del
          correo destinatario; se mantienen los controles de verificación y segundo factor.
        </p>
      </div>
      <section className="outreach-card">
        {result ? (
          <>
            <h2>{result.accepted ? 'Participación aceptada' : 'Invitación rechazada'}</h2>
            {result.accepted ? (
              <>
                <p>
                  {result.replayed
                    ? 'Esta aceptación ya fue registrada. No se vuelven a asignar permisos que hayan cambiado posteriormente.'
                    : 'La función se asignó a la iglesia invitada. Su publicación, actividad y verificación no cambiaron.'}
                </p>
                {result.reauthRequired ? (
                  <>
                    <p>
                      Por seguridad, tus sesiones anteriores dejaron de ser válidas. Inicia sesión
                      nuevamente para cargar los permisos y completar MFA si corresponde.
                    </p>
                    <button className="primary" onClick={() => onRelogin(result.churchId)}>
                      Iniciar sesión y abrir esta iglesia
                    </button>
                  </>
                ) : (
                  <a className="primary" href={'#/administracion?iglesia=' + result.churchId}>
                    Ir a la administración de esta iglesia
                  </a>
                )}
              </>
            ) : (
              <p>No se concedieron accesos ni se retiraron permisos anteriores.</p>
            )}
          </>
        ) : !user ? (
          <>
            <h2>Usa tu propia cuenta</h2>
            <p>
              Inicia sesión o regístrate con el correo que recibió esta invitación. Si necesitas
              verificarlo, completa ese paso y vuelve a este enlace.
            </p>
            <a className="primary" href={'#/login?equipo=' + encodeURIComponent(raw)}>
              Iniciar sesión
            </a>{' '}
            <a href={'#/registro?equipo=' + encodeURIComponent(raw)}>Crear cuenta</a>
          </>
        ) : !info ? (
          <>
            <p>Sesión actual: {user.email}</p>
            <button disabled={busy || !raw} className="primary" onClick={inspect}>
              Consultar mi invitación
            </button>
            <p>
              Si este correo no es el que recibió la invitación, cambia de cuenta para continuar con
              el mismo enlace.
            </p>
            <button type="button" disabled={busy || !raw} onClick={() => onSwitchAccount(raw)}>
              Cambiar de cuenta para esta invitación
            </button>
          </>
        ) : (
          <>
            <h2>{info.church.name}</h2>
            <p>Destinatario: {info.email}</p>
            <p>
              <strong>{roles[info.subrole]}</strong>
            </p>
            <p>Vence: {new Date(info.expiresAt).toLocaleString('es-CL')}</p>
            {info.requiresAdministratorFirst && (
              <p role="status">
                Primero debe aceptar una persona administradora. Tu invitación permanece pendiente;
                puedes consultar de nuevo más tarde.
              </p>
            )}
            <p>
              Al aceptar confirmas tu participación con esta función en esta iglesia. No se
              sustituyen automáticamente otros miembros. El acceso a visitas puede requerir además
              estar entre los encargados elegidos por la iglesia.
            </p>
            <div className="outreach-actions">
              <button
                className="primary"
                disabled={busy || info.requiresAdministratorFirst}
                onClick={() => respond('accept')}
              >
                Aceptar participación
              </button>
              <button className="secondary" disabled={busy} onClick={() => respond('decline')}>
                Rechazar invitación
              </button>
              <button disabled={busy} onClick={inspect}>
                Actualizar estado
              </button>
            </div>
          </>
        )}
        {busy && <p role="status">Procesando…</p>}
        {error && <p role="alert">{error}</p>}
      </section>
    </main>
  );
}
