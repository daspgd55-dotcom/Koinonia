import Loading from './Loading';
import React, { useEffect, useState } from 'react';
import { api } from './api';
export default function VerifyEmail({ route }) {
  const invite = route.startsWith('/aceptar-invitacion'),
    token = new URLSearchParams(route.split('?')[1]).get('token'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [done, setDone] = useState(false),
    [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (!cooldown) return;
    const t = setTimeout(() => setCooldown((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget,
      d = new FormData(form);
    setError('');
    setMessage('');
    setBusy(true);
    try {
      if (invite && token && d.get('password') !== d.get('confirmation'))
        throw Error('Las contraseñas no coinciden.');
      const r = await api(
        '/auth/' + (!token ? 'resend-verification' : invite ? 'accept-invitation' : 'verify-email'),
        {
          method: 'POST',
          body: token
            ? invite
              ? { token, newPassword: d.get('password') }
              : { token, password: d.get('password') }
            : { email: d.get('email') },
        },
      );
      setMessage(r.message);
      form.reset();
      if (token) {
        setDone(true);
        history.replaceState(
          null,
          '',
          location.pathname +
            location.search +
            '#/' +
            (invite ? 'aceptar-invitacion' : 'verificar-correo'),
        );
      } else setCooldown(60);
    } catch (e) {
      setError(e.message);
      if (e.status === 429) setCooldown(60);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="narrow account-page">
      <a href="#/login">← Iniciar sesión</a>
      <h1>{invite ? 'Acepta tu invitación' : 'Verifica tu correo'}</h1>
      <p>
        {token
          ? invite
            ? 'Establece tu contraseña para activar tu cuenta de representante.'
            : 'Introduce la contraseña de tu cuenta para confirmar este correo.'
          : 'Solicita un nuevo enlace para verificar tu correo o aceptar una invitación pendiente.'}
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
      {!done && (
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            <div className="question-card">
              {token ? (
                <>
                  <label>
                    {invite ? 'Nueva contraseña' : 'Contraseña de tu cuenta'}
                    <input
                      name="password"
                      type="password"
                      autoComplete={invite ? 'new-password' : 'current-password'}
                      minLength={invite ? 8 : 1}
                      maxLength={72}
                      required
                    />
                  </label>
                  {invite && (
                    <label>
                      Confirmar contraseña
                      <input
                        name="confirmation"
                        type="password"
                        autoComplete="new-password"
                        minLength={8}
                        maxLength={72}
                        required
                      />
                    </label>
                  )}
                </>
              ) : (
                <label>
                  Correo electrónico
                  <input name="email" type="email" autoComplete="email" maxLength={254} required />
                </label>
              )}
              <button className="primary" disabled={busy || cooldown > 0}>
                {busy ? (
                  <Loading inline label="Procesando…" />
                ) : cooldown ? (
                  `Puedes reenviar en ${cooldown} s`
                ) : token ? (
                  invite ? (
                    'Aceptar invitación'
                  ) : (
                    'Verificar correo'
                  )
                ) : (
                  'Enviar enlace'
                )}
              </button>
            </div>
          </fieldset>
        </form>
      )}
      {token && !done && (
        <>
          <p>
            <a href="#/verificar-correo">Solicitar otro enlace</a>
          </p>
          <a href="#/recuperar">¿Olvidaste tu contraseña?</a>
        </>
      )}
      {done && (
        <a className="primary" href="#/login">
          Iniciar sesión
        </a>
      )}
      <p>
        <a href="#/explorar">Seguir explorando iglesias</a>
      </p>
    </main>
  );
}
