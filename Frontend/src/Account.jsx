import Loading from './Loading';
import MfaSettings from './Mfa';
import ActionFeedback from './ActionFeedback';
import React, { useState } from 'react';
import { api } from './api';
export default function Account({ token, onChanged, onMfaChanged, user, route = '' }) {
  const reset = route.startsWith('/restablecer'),
    change = !!token && !reset,
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget,
      d = new FormData(form);
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if ((change || reset) && d.get('password') !== d.get('confirmation'))
        throw Error('Las contraseñas nuevas no coinciden.');
      const body = change
        ? { currentPassword: d.get('currentPassword'), newPassword: d.get('password') }
        : reset
          ? {
              token: new URLSearchParams(route.split('?')[1]).get('token'),
              newPassword: d.get('password'),
            }
          : { email: d.get('email') };
      const r = await api(
        '/auth/' + (change ? 'change-password' : reset ? 'reset-password' : 'forgot-password'),
        { method: 'POST', token: change ? token : undefined, body },
      );
      form.reset();
      setMessage(r.message);
      if (reset)
        history.replaceState(null, '', location.pathname + location.search + '#/restablecer');
      if (change || reset) onChanged();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="narrow account-page">
      <a href={change ? '#/perfil' : '#/login'}>← {change ? 'Mi perfil' : 'Iniciar sesión'}</a>
      <h1>
        {change
          ? 'Cuenta y seguridad'
          : reset
            ? 'Elige una nueva contraseña'
            : 'Recuperar contraseña'}
      </h1>
      <p>
        {change
          ? 'Confirma tu contraseña actual. Al cambiarla se cerrarán las sesiones abiertas.'
          : reset
            ? 'El enlace se puede usar una vez y vence en 30 minutos.'
            : 'Te enviaremos un enlace para elegir una nueva contraseña.'}
      </p>
      {error && (
        <div role="alert" className="notice error">
          {error}
        </div>
      )}
      {message && (
        <div role="status" className="notice">
          {message}
        </div>
      )}
      <form onSubmit={submit} aria-label={change ? 'Cambiar contraseña' : undefined}>
        {change && <h2>Cambiar contraseña</h2>}
        <fieldset disabled={busy || !!message}>
          <div className="question-card">
            {change && (
              <label>
                Contraseña actual
                <input
                  name="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </label>
            )}
            {change || reset ? (
              <>
                <label>
                  Nueva contraseña
                  <input
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={72}
                    required
                  />
                </label>
                <label>
                  Confirmar nueva contraseña
                  <input
                    name="confirmation"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={72}
                    required
                  />
                </label>
                <small>Usa al menos 8 caracteres.</small>
              </>
            ) : (
              <label>
                Correo electrónico
                <input name="email" type="email" autoComplete="email" required />
              </label>
            )}
            <button className="primary" disabled={busy}>
              {busy ? (
                <Loading inline label="Procesando…" />
              ) : change ? (
                'Cambiar contraseña'
              ) : reset ? (
                'Guardar nueva contraseña'
              ) : (
                'Enviar enlace de recuperación'
              )}
            </button>
            <ActionFeedback error={error} />
          </div>
        </fieldset>
      </form>
      {message && <a href="#/login">Ir a iniciar sesión</a>}
      {change && user?.role === 'admin' && <MfaSettings token={token} onFinished={onMfaChanged} />}
    </main>
  );
}
