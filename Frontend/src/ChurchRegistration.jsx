import React, { useState } from 'react';
import { api } from './api';
import RegistrationAdmin from './RegistrationAdmin';
import './ChurchRegistration.css';
import {
  statuses,
  functions,
  invitationLabels,
  privacyLabels,
  useRegistrationAction,
  Feedback,
} from './registrationShared';
import RegistrationForm from './RegistrationForm';
function Recover({ action }) {
  return (
    <details>
      <summary>Consultar una inscripción o reenviar el correo</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          action.run(async () =>
            action.setMessage(
              (
                await api('/church-registrations/recover', {
                  method: 'POST',
                  body: { reference: f.get('reference'), email: f.get('email') },
                })
              ).message,
            ),
          );
        }}
      >
        <label>
          Referencia de la solicitud
          <input name="reference" required maxLength={36} />
        </label>
        <label>
          Correo de la persona solicitante
          <input name="email" required type="email" maxLength={254} />
        </label>
        <button disabled={action.busy}>Enviar enlace de seguimiento</button>
      </form>
    </details>
  );
}
function Tracking({ row, setRow, access, action }) {
  const headers = { 'X-Registration-Session': access };
  async function respond(f) {
    const r = await api('/church-registrations/respond', {
      method: 'POST',
      headers,
      body: { version: row.version, ...f },
    });
    setRow(r.data);
    action.setMessage(r.message);
  }
  return (
    <section className="registration-tracking">
      <h2>Tu inscripción</h2>
      <h3>{row.church.name}</h3>
      <span className="registration-badge">{statuses[row.status]}</span>
      <div className="registration-next-step">
        <strong>
          {row.noContact
            ? 'Comunicaciones detenidas'
            : row.status === 'pending_email'
              ? 'Tu siguiente paso: confirma tu correo'
              : row.status === 'approved'
                ? 'Solicitud aprobada'
                : row.status === 'contacted'
                  ? 'Revisa el mensaje del equipo'
                  : row.status === 'pending_review'
                    ? 'Estamos revisando tu solicitud'
                    : 'Esta solicitud ya tiene una resolución'}
        </strong>
        <p>
          {row.noContact
            ? 'Registramos tu petición de no contacto.'
            : row.status === 'pending_email'
              ? `Abre el correo enviado a ${row.applicant.email} y confirma con su enlace. Revisa también spam. No necesitas volver a inscribir la iglesia.`
              : row.status === 'pending_review'
                ? 'Por ahora no necesitas hacer nada. La confirmación del correo no sustituye la revisión de la autorización institucional.'
                : row.status === 'approved'
                  ? 'Cada representante aprobado debe recibir y aceptar su propia invitación antes de obtener acceso.'
                  : 'Consulta el mensaje y los detalles de abajo.'}
        </p>
        {row.publicMessage && <p>{row.publicMessage}</p>}
      </div>
      <button
        disabled={action.busy}
        onClick={() =>
          action.run(async () =>
            setRow((await api('/church-registrations/track', { headers })).data),
          )
        }
      >
        Actualizar estado
      </button>
      {row.status === 'pending_email' && !row.applicant.confirmed && !row.noContact && (
        <>
          <button
            disabled={action.busy}
            onClick={() =>
              action.run(async () =>
                action.setMessage(
                  (
                    await api('/church-registrations/recover', {
                      method: 'POST',
                      body: { reference: row.reference, email: row.applicant.email },
                    })
                  ).message,
                ),
              )
            }
          >
            Reenviar confirmación
          </button>
          <details className="registration-disclosure">
            <summary>¿Escribiste mal tu correo?</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const email = new FormData(e.currentTarget).get('email');
                action.run(() => respond({ action: 'change_email', email }));
              }}
            >
              <label>
                Corregir correo
                <input type="email" name="email" required maxLength={254} />
              </label>
              <button disabled={action.busy}>Guardar y enviar confirmación</button>
            </form>
          </details>
        </>
      )}
      {row.applicant.confirmed &&
        ['pending_review', 'contacted'].includes(row.status) &&
        !row.noContact && (
          <details className="registration-disclosure">
            <summary>Enviar información al equipo</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const text = new FormData(e.currentTarget).get('text');
                action.run(() => respond({ action: 'reply', text }));
              }}
            >
              <label>
                Respuesta o antecedentes adicionales
                <textarea name="text" required maxLength={3000} />
              </label>
              <button disabled={action.busy}>Enviar respuesta</button>
            </form>
          </details>
        )}
      <details className="registration-disclosure">
        <summary>Ver equipo propuesto ({row.representatives.length})</summary>
        <ul>
          {row.representatives.map((p) => (
            <li key={p.email}>
              {p.email} · {functions[p.proposedSubrole]} ·{' '}
              {invitationLabels[p.invitationStatus] || p.invitationStatus}
            </li>
          ))}
        </ul>
        {!row.representatives.length && <p>No añadiste representantes adicionales.</p>}
      </details>
      <details className="registration-disclosure">
        <summary>Referencia de la inscripción</summary>
        <p>Guarda este código para recuperar el seguimiento:</p>
        <code>{row.reference}</code>
        <p>{row.applicant.email}</p>
      </details>
      <details className="registration-disclosure">
        <summary>Cancelar inscripción o gestionar mis datos</summary>
        <p>
          Estas acciones no eliminan la iglesia ni las cuentas y no revocan permisos previamente
          asignados. La eliminación de datos requiere revisión administrativa.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            action.run(() => respond({ action: f.get('action'), text: f.get('reason') }));
          }}
        >
          <label>
            Petición
            <select name="action">
              <option value="withdraw">Retirar esta solicitud</option>
              <option value="no_contact">No recibir más comunicaciones</option>
              <option value="delete">Solicitar eliminación de mis datos</option>
            </select>
          </label>
          <label>
            Comentarios opcionales
            <textarea name="reason" maxLength={3000} />
          </label>
          <label className="registration-check">
            <input type="checkbox" required /> Entiendo el alcance y confirmo la petición.
          </label>
          <button disabled={action.busy}>Enviar petición</button>
        </form>
        <ul>
          {row.privacyRequests.map((p, i) => (
            <li key={i}>
              {privacyLabels[p.kind] || p.kind} —{' '}
              {p.resolvedAt ? p.resolution : 'Pendiente de atención'}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
function Invitation({ raw, token, user, action }) {
  const [info, setInfo] = useState(null),
    [done, setDone] = useState(false);
  async function inspect() {
    setInfo(
      await api('/church-registrations/invitation', { method: 'POST', body: { token: raw } }),
    );
  }
  return (
    <section>
      <h2>Invitación al equipo</h2>
      {done ? (
        <p>
          El enlace ya no concede acceso. Puedes volver a iniciar sesión para actualizar tu cuenta.
        </p>
      ) : !info ? (
        <button disabled={action.busy} onClick={() => action.run(inspect)}>
          Revisar invitación
        </button>
      ) : (
        <>
          <p>
            {info.churchName} · {info.email}
          </p>
          <p>
            Función aprobada: <strong>{functions[info.subrole]}</strong>
          </p>
          <p>
            Al aceptar confirmas el control de este correo y tu participación. Si ya perteneces al
            equipo, se conservan tus permisos actuales.
          </p>
          {!user ? (
            <>
              <p>
                Inicia sesión o crea una cuenta con el mismo correo antes de aceptar. No se crean
                cuentas por recibir una invitación.
              </p>
              <a href={'#/login?inscripcion=' + raw}>Iniciar sesión</a>
              <a href={'#/registro?inscripcion=' + raw}>Crear cuenta</a>
            </>
          ) : (
            <p>Sesión actual: {user.email}</p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              action.run(async () => {
                const r = await api('/church-registrations/accept', {
                  method: 'POST',
                  token,
                  body: { token: raw, accept: true },
                });
                action.setMessage(r.message);
                setDone(true);
                history.replaceState(
                  null,
                  '',
                  location.pathname + location.search + '#/inscribe-tu-iglesia',
                );
              });
            }}
          >
            <label className="registration-check">
              <input type="checkbox" required /> Acepto participar con la función indicada.
            </label>
            <button disabled={action.busy || !user || user.email !== info.email}>
              Aceptar invitación
            </button>
          </form>
          <button
            disabled={action.busy}
            onClick={() =>
              action.run(async () => {
                action.setMessage(
                  (
                    await api('/church-registrations/decline', {
                      method: 'POST',
                      body: { token: raw, noContact: true },
                    })
                  ).message,
                );
                setDone(true);
                history.replaceState(
                  null,
                  '',
                  location.pathname + location.search + '#/inscribe-tu-iglesia',
                );
              })
            }
          >
            Rechazar y no recibir más invitaciones de esta solicitud
          </button>
        </>
      )}
    </section>
  );
}
export default function ChurchRegistration({ route, token, user, manage = false }) {
  const action = useRegistrationAction(),
    [row, setRow] = useState(null),
    [access, setAccess] = useState('');
  const params = new URLSearchParams(route.split('?')[1] || ''),
    confirmation = params.get('token'),
    invite = params.get('invite');
  if (manage) return <RegistrationAdmin token={token} user={user} />;
  function adopt(r) {
    setRow(r.data);
    setAccess(r.session);
  }
  return (
    <main className="registration-page">
      <a href="#/">← Inicio</a>
      <div className="registration-heading">
        <span className="eyebrow">TU COMUNIDAD EN KOINONÍA</span>
        <h1>Inscribe tu iglesia</h1>
        <p>Un espacio para dar a conocer tu comunidad y mantener su información al día.</p>
      </div>
      {invite ? (
        <Invitation raw={invite} token={token} user={user} action={action} />
      ) : row ? (
        <Tracking row={row} setRow={setRow} access={access} action={action} />
      ) : confirmation ? (
        <section>
          <p>
            Abre el seguimiento de tu inscripción y confirma el correo si todavía está pendiente.
            Abrir la página no consume el enlace.
          </p>
          <button
            disabled={action.busy}
            onClick={() =>
              action.run(async () => {
                const r = await api('/church-registrations/confirm', {
                  method: 'POST',
                  body: { token: confirmation },
                });
                adopt(r);
                action.setMessage(r.message);
                history.replaceState(
                  null,
                  '',
                  location.pathname + location.search + '#/inscribe-tu-iglesia',
                );
              })
            }
          >
            Confirmar y abrir seguimiento
          </button>
        </section>
      ) : (
        <RegistrationForm action={action} onCreated={adopt} />
      )}
      <Feedback action={action} />
      {!invite && !row && <Recover action={action} />}
      {row && (
        <p className="registration-footnote">
          Guarda tu referencia. Podrás consultar el avance con tu correo cuando lo necesites.
        </p>
      )}
    </main>
  );
}
