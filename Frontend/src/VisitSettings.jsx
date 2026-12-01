import React, { useEffect, useState } from 'react';
import { api } from './api';
export default function VisitSettings({
  churchId,
  token,
  value = {},
  enabled,
  representatives = [],
  accounts = {},
  onChange,
  onEnabled,
}) {
  const [staff, setStaff] = useState(null),
    [loadError, setLoadError] = useState('');
  useEffect(() => {
    let live = true;
    setStaff(null);
    if (churchId)
      api('/churches/manage/' + churchId, { token })
        .then((r) => {
          if (live) setStaff(r.assignedAccounts || []);
        })
        .catch(() => {
          if (live)
            setLoadError(
              'No se pudo consultar la elegibilidad del equipo. Vuelve a abrir esta sección.',
            );
        });
    return () => {
      live = false;
    };
  }, [churchId, token]);
  const settings = {
      welcomeEmailEnabled: true,
      accessMode: 'all',
      representativeIds: [],
      emailEnabled: false,
      emailRecipients: [],
      ...value,
    },
    edit = (k, v) => onChange({ ...settings, [k]: v });
  return (
    <section className="visit-settings-private">
      <h3>Configuración privada de avisos</h3>
      {loadError && <p role="alert">{loadError}</p>}
      <label className="check-option">
        <input
          type="checkbox"
          checked={settings.welcomeEmailEnabled !== false}
          onChange={(e) => edit('welcomeEmailEnabled', e.target.checked)}
        />
        Avisar por correo a los integrantes de bienvenida autorizados
      </label>
      <p>
        Para nuevas visitas se usa el correo de sus cuentas activas. En acceso seleccionado solo
        reciben quienes estén incluidos. El aviso no contiene datos personales del visitante. Guarda
        para aplicar cambios.
      </p>
      <p>
        Estos ajustes no aparecen en la ficha pública. Definen quién puede atender Visitas y cómo
        recibe los avisos.
      </p>
      <label className="check-option">
        <input
          type="checkbox"
          checked={enabled === true}
          onChange={(e) => onEnabled(e.target.checked)}
        />
        Recibir avisos de visitas
      </label>
      <label className="manage-field">
        Acceso a Visitas
        <select
          aria-label="Acceso a Visitas"
          value={settings.accessMode}
          onChange={(e) => edit('accessMode', e.target.value)}
        >
          <option value="all">Todos los integrantes con permiso para gestionar visitas</option>
          <option value="selected">Elegir representantes</option>
        </select>
      </label>
      {settings.accessMode === 'selected' && (
        <fieldset data-field="visitSettings.representativeIds">
          <legend>Representantes que atenderán los avisos</legend>
          {[...new Set([...representatives, ...settings.representativeIds])].map((id) => (
            <label className="check-option" key={id}>
              <input
                type="checkbox"
                disabled={
                  !staff?.some((u) => u._id === id && u.visitEligible) &&
                  !settings.representativeIds.includes(id)
                }
                checked={settings.representativeIds.includes(id)}
                onChange={(e) =>
                  edit(
                    'representativeIds',
                    e.target.checked
                      ? [...settings.representativeIds, id]
                      : settings.representativeIds.filter((x) => x !== id),
                  )
                }
              />
              {accounts[id] || staff?.find((u) => u._id === id)?.name || 'Integrante'} ·{' '}
              {staff === null
                ? 'Elegibilidad pendiente'
                : staff.some((u) => u._id === id && u.visitEligible)
                  ? 'Elegible · ' +
                    ({
                      administrator: 'Administración',
                      moderator: 'Moderación',
                      welcome: 'Bienvenida',
                    }[staff.find((u) => u._id === id).subrole] || 'Administración')
                  : 'No elegible: sin permiso de visitas, cuenta inactiva o fuera del equipo'}
            </label>
          ))}
          {!representatives.length && (
            <p>Asigna representantes a la iglesia antes de seleccionarlos.</p>
          )}
          {!settings.representativeIds.length && (
            <p>
              Solo los administradores globales podrán atender las visitas mientras no selecciones
              representantes.
            </p>
          )}
        </fieldset>
      )}
      <p>
        Los administradores globales conservan acceso. Marcar un aviso como leído o atendido lo
        resuelve para todo el equipo autorizado.
      </p>
      <label className="check-option">
        <input
          type="checkbox"
          checked={settings.emailEnabled}
          onChange={(e) => edit('emailEnabled', e.target.checked)}
        />
        Enviar también avisos por correo
      </label>
      <p>
        Los destinatarios pueden no tener cuenta. Reciben un aviso breve, sin identidad espiritual
        ni mensaje personal del visitante; el detalle requiere acceso autorizado a Visitas. Añade
        solo correos del equipo que haya aceptado recibirlos.
      </p>
      {settings.emailRecipients.map((email, i) => (
        <div className="custom-option" key={i}>
          <label className="manage-field">
            Correo de avisos {i + 1}
            <input
              name={'visitSettings.emailRecipients.' + i}
              type="email"
              required
              maxLength={254}
              value={email}
              onChange={(e) =>
                edit(
                  'emailRecipients',
                  settings.emailRecipients.map((x, n) => (n === i ? e.target.value : x)),
                )
              }
            />
          </label>
          <button
            type="button"
            className="text-button"
            onClick={() =>
              edit(
                'emailRecipients',
                settings.emailRecipients.filter((_, n) => n !== i),
              )
            }
          >
            Quitar correo {i + 1}
          </button>
        </div>
      ))}
      <button
        type="button"
        className="secondary"
        disabled={settings.emailRecipients.length >= 10}
        onClick={() => edit('emailRecipients', [...settings.emailRecipients, ''])}
      >
        Añadir correo de avisos
      </button>
      <small>
        Máximo 10 destinatarios. Requiere el proveedor de correo configurado en el servidor.
      </small>
    </section>
  );
}
