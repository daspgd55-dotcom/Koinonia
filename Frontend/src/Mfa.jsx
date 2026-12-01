import Loading from './Loading';
import React, { useEffect, useState } from 'react';
import { api } from './api';
export function MfaChallenge({ remember, challenge, onSession, onBack }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    const code = new FormData(e.currentTarget).get('code');
    setBusy(true);
    setError('');
    try {
      onSession(await api('/auth/mfa/login', { method: 'POST', body: { challenge, code, remember } }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="narrow">
      <h1>Verifica tu acceso</h1>
      <p>
        Introduce el código de tu aplicación autenticadora o uno de tus códigos de recuperación. El
        acceso pendiente vence en cinco minutos.
      </p>
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <label>
            Código de acceso
            <input name="code" autoComplete="one-time-code" maxLength={64} required autoFocus />
          </label>
          <button className="primary">
            {busy ? <Loading inline label="Verificando…" /> : 'Verificar y entrar'}
          </button>
        </fieldset>
      </form>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      <button className="text-button" disabled={busy} onClick={onBack}>
        Volver al inicio de sesión
      </button>
    </main>
  );
}
export default function MfaSettings({ token, onFinished }) {
  const [status, setStatus] = useState(null),
    [setup, setSetup] = useState(null),
    [codes, setCodes] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [done, setDone] = useState(false);
  async function load() {
    setError('');
    try {
      setStatus(await api('/auth/mfa', { token }));
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    load();
  }, [token]);
  async function submit(e, action) {
    e.preventDefault();
    const form = e.currentTarget,
      d = new FormData(form);
    setBusy(true);
    setError('');
    try {
      const endpoint = action === 'setup' ? 'setup' : action === 'confirm' ? 'confirm' : 'manage',
        body =
          action === 'setup'
            ? { currentPassword: d.get('password') }
            : action === 'confirm'
              ? { code: d.get('code') }
              : { currentPassword: d.get('password'), code: d.get('code'), action };
      const r = await api('/auth/mfa/' + endpoint, { token, method: 'POST', body });
      form.reset();
      if (action === 'setup') setSetup(r);
      else {
        setSetup(null);
        setCodes(r.recoveryCodes || null);
        setDone(true);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="question-card" aria-label="Segundo factor administrativo">
      <h2>Segundo factor administrativo</h2>
      {done ? (
        <>
          <p role="status">Configuración actualizada. Las sesiones anteriores se cerraron.</p>
          {codes && (
            <>
              <h3>Guarda tus códigos de recuperación</h3>
              <p>
                Solo se muestran ahora. Guarda una copia privada fuera de esta aplicación. Cada
                código sirve una sola vez.
              </p>
              <ul className="mfa-codes">
                {codes.map((c) => (
                  <li key={c}>
                    <code>{c}</code>
                  </li>
                ))}
              </ul>
            </>
          )}
          <button className="primary" onClick={onFinished}>
            {codes ? 'Ya los guardé. Volver a iniciar sesión' : 'Volver a iniciar sesión'}
          </button>
        </>
      ) : !status ? (
        <>
          <Loading label="Cargando seguridad…" />
          {error && <button onClick={load}>Reintentar</button>}
        </>
      ) : setup ? (
        <>
          <p>
            Escanea el QR en tu aplicación autenticadora o introduce la clave manual. Esta
            configuración vence en diez minutos.
          </p>
          <img
            src={setup.qr}
            alt="QR para configurar tu aplicación autenticadora"
            width="220"
            height="220"
          />
          <p className="mfa-secret">
            <strong>Clave manual:</strong> <code>{setup.secret}</code>
          </p>
          <form onSubmit={(e) => submit(e, 'confirm')}>
            <fieldset disabled={busy}>
              <label>
                Código de la aplicación
                <input
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  required
                  maxLength={6}
                />
              </label>
              <button className="primary">Confirmar segundo factor</button>
              <button type="button" className="text-button" onClick={() => setSetup(null)}>
                Cancelar configuración
              </button>
            </fieldset>
          </form>
        </>
      ) : status.enabled ? (
        <>
          <p>Activado · {status.recoveryRemaining} códigos de recuperación disponibles.</p>
          <form onSubmit={(e) => submit(e, e.nativeEvent.submitter.value)}>
            <fieldset disabled={busy}>
              <label>
                Contraseña actual para segundo factor
                <input name="password" type="password" autoComplete="current-password" required />
              </label>
              <label>
                Código de aplicación o recuperación
                <input name="code" autoComplete="one-time-code" maxLength={64} required />
              </label>
              <button className="secondary" value="regenerate">
                Regenerar códigos
              </button>
              {!status.required && (
                <button className="danger" value="disable">
                  Desactivar segundo factor
                </button>
              )}
            </fieldset>
          </form>
        </>
      ) : status.configured ? (
        <>
          <p>
            Protege tu acceso administrativo con una aplicación autenticadora. Al activarlo se
            cerrarán tus sesiones y se pedirá un código al iniciar sesión.
          </p>
          <form onSubmit={(e) => submit(e, 'setup')}>
            <fieldset disabled={busy}>
              <label>
                Contraseña actual para segundo factor
                <input name="password" type="password" autoComplete="current-password" required />
              </label>
              <button className="primary">Configurar segundo factor</button>
            </fieldset>
          </form>
        </>
      ) : (
        <p>La configuración del segundo factor aún no está disponible en este servidor.</p>
      )}
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
