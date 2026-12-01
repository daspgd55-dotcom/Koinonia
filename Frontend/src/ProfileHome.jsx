import React from 'react';
import ProfileIdentity from './ProfileIdentity';
import Membership from './Membership';
import { fromUser, displayValue } from './profile';
const groups = [
  ['Tu identidad', ['spiritualIdentity', 'goal']],
  ['Tu tradición', ['branches', 'denominations']],
  ['Tu ubicación', ['commune', 'radiusKm']],
];
const sections = [
  ['profile-personal', 'Perfil'],
  ['profile-church', 'Mi iglesia'],
  ['profile-preferences', 'Preferencias de búsqueda'],
  ['profile-account', 'Cuenta y seguridad'],
];
function jump(id) {
  const node = document.getElementById(id);
  node?.scrollIntoView({ block: 'start' });
  node?.focus({ preventScroll: true });
}
export default function ProfileHome({
  user,
  token,
  titleRef,
  notices,
  draft,
  onSaved,
  onRefresh,
  openSettings,
}) {
  const saved = fromUser(user);
  return (
    <main className="profile-page">
      <div className="profile-heading">
        <div>
          <span className="eyebrow">TU ESPACIO PERSONAL</span>
          <h1 ref={titleRef} tabIndex={-1}>
            Mi perfil
          </h1>
        </div>
      </div>
      {notices}
      <nav className="profile-quick-activity" aria-label="Accesos a tu actividad">
        <span>Tu actividad</span>
        <a href="#/guardadas">
          Guardadas <span aria-hidden="true">→</span>
        </a>
        <a href="#/mis-eventos">
          Mis eventos <span aria-hidden="true">→</span>
        </a>
        <a href="#/visitas">
          Mis visitas <span aria-hidden="true">→</span>
        </a>
      </nav>
      <div className="profile-hub">
        <nav className="profile-sidebar" aria-label="Apartados de mi perfil">
          {sections.map(([id, label]) => (
            <button type="button" className="text-button" key={id} onClick={() => jump(id)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="profile-content">
          <div id="profile-personal" tabIndex={-1}>
            <ProfileIdentity user={user} token={token} onSaved={onSaved} onRefresh={onRefresh} />
          </div>
          <div id="profile-church" tabIndex={-1}>
            <Membership />
          </div>
          <section
            id="profile-preferences"
            tabIndex={-1}
            className="profile-block"
            aria-label="Preferencias de búsqueda"
          >
            <h2>Preferencias de búsqueda</h2>
            <p>Respuestas privadas que ayudan a encontrar comunidades afines a lo que buscas.</p>
            {draft?.dirty.length > 0 && (
              <p className="notice">
                Tienes cambios de preferencias sin guardar. Estos resúmenes muestran lo que ya
                guardaste.
              </p>
            )}
            <div className="preference-summaries">
              {groups.map(([title, keys], i) => (
                <div className="preference-summary" key={title}>
                  <div>
                    <h3>{title}</h3>
                    <p>
                      {keys
                        .map((k) => displayValue(k, saved))
                        .filter((v, i, a) => a.indexOf(v) === i)
                        .join(' · ')}
                    </p>
                  </div>
                  <button type="button" className="text-button" onClick={() => openSettings(i)}>
                    Editar<span className="sr-only"> {title}</span>
                  </button>
                </div>
              ))}
            </div>
            <div className="profile-preferences-actions">
              <button type="button" className="secondary" onClick={() => openSettings()}>
                Editar preferencias
              </button>
              {user.onboarding?.status !== 'completed' && (
                <a className="text-button" href="#/encuesta">
                  Continuar encuesta →
                </a>
              )}
            </div>
          </section>
          <section
            id="profile-account"
            tabIndex={-1}
            className="profile-block"
            aria-label="Cuenta y seguridad"
          >
            <h2>Cuenta y seguridad</h2>
            <div className="account-setting">
              <div>
                <h3>Correo de acceso</h3>
                <p className="account-email">{user.email}</p>
                <small>Es privado y no se puede modificar desde la aplicación.</small>
              </div>
            </div>
            <div className="account-setting">
              <div>
                <h3>Contraseña</h3>
                <p>Actualiza la contraseña con la que inicias sesión.</p>
              </div>
              <a className="secondary" href="#/cuenta">
                Cambiar contraseña
              </a>
            </div>
            {user.role === 'admin' && (
              <div className="account-setting">
                <div>
                  <h3>Segundo factor</h3>
                  <p>Protege tu acceso administrativo.</p>
                </div>
                <a className="secondary" href="#/cuenta">
                  Configurar segundo factor
                </a>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
