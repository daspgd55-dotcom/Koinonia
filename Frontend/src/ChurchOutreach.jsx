import { roles as roleCatalog } from './representativeRoles';
import React, { useEffect, useRef, useState, useId } from 'react';
import { api } from './api';
import './ChurchOutreach.css';
const roles = Object.fromEntries(
  Object.entries(roleCatalog).map(([key, role]) => [key, [role.label, role.description]]),
);
const emptyPerson = () => ({
    id: crypto.randomUUID(),
    name: '',
    email: '',
    proposedSubrole: 'editor',
  }),
  normalize = (s) => s.trim().toLowerCase();
function Role({ value, onChange, locked = false }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id}>Función propuesta</label>
      <select
        disabled={locked}
        id={id}
        aria-describedby={id + '-help'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {Object.entries(roles).map(([k, v]) => (
          <option key={k} value={k}>
            {v[0]}
          </option>
        ))}
      </select>
      <small id={id + '-help'}>{roles[value][1]}</small>
    </div>
  );
}
function Documents({ legal }) {
  return (
    <>
      <details>
        <summary>Términos y condiciones</summary>
        <p className="outreach-legal">{legal.terms.text}</p>
      </details>
      <details>
        <summary>Política de privacidad</summary>
        <p className="outreach-legal">{legal.privacy.text}</p>
      </details>
    </>
  );
}
function Check({ checked, onChange, children, disabled = false }) {
  return (
    <label className="outreach-check">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
      />
      <span>{children}</span>
    </label>
  );
}
export default function ChurchOutreach({ route }) {
  const preview = new URLSearchParams(route.split('?')[1] || '').get('vista') === 'inscripcion';
  const [link, setLink] = useState(
      () => new URLSearchParams(route.split('?')[1] || '').get('token') || '',
    ),
    [access, setAccess] = useState(null),
    [step, setStep] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [done, setDone] = useState(''),
    [renewal, setRenewal] = useState(''),
    [renewing, setRenewing] = useState(false),
    [renewalOffered, setRenewalOffered] = useState(false);
  const [respondent, setRespondent] = useState({ name: '', relationship: '' }),
    [participates, setParticipates] = useState(false),
    [self, setSelf] = useState({ email: '', proposedSubrole: 'editor' }),
    [people, setPeople] = useState([]),
    [editing, setEditing] = useState(null),
    [consent, setConsent] = useState({
      terms: false,
      privacy: false,
      authorized: false,
      communications: false,
    }),
    [problem, setProblem] = useState('wrong_church'),
    [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!preview || access) return;
    setLink('vista-previa-sin-token');
    setAccess({
      sessionToken: 'vista-previa',
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
      church: { name: 'Iglesia Bíblica Alma', location: { address: 'Av. Perú 9065', commune: 'La Florida', city: 'Santiago' } },
      registration: { name: 'Iglesia Bíblica Alma', address: 'Av. Perú 9065', commune: 'La Florida', city: 'Santiago' },
      legal: { enabled: true, testBypass: true, revision: 'vista-previa' },
    });
    setStep(0);
  }, [preview]);
  const title = useRef(null),
    errorRef = useRef(null),
    form = useRef(null),
    focusNew = useRef(false),
    teamRef = useRef(null);
  useEffect(() => {
    title.current?.focus();
  }, [step, access, done]);
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  useEffect(() => {
    if (focusNew.current) {
      teamRef.current?.querySelector('details[open] input')?.focus();
      focusNew.current = false;
    }
  }, [people.length]);
  useEffect(() => {
    if (!access) return;
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, [access]);
  const expired = access && now >= new Date(access.expiresAt).getTime(),
    team = [...(participates ? [{ ...self, name: respondent.name }] : []), ...people],
    duplicates =
      new Set(team.map((p) => normalize(p.email)).filter(Boolean)).size !==
      team.filter((p) => p.email.trim()).length;
  const validPerson = (p) =>
      p.name.trim().length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim()),
    hasAdmin = team.some((p) => p.proposedSubrole === 'administrator' && validPerson(p)),
    adminDraft = team.some((p) => p.proposedSubrole === 'administrator');
  const testBypass = !!access?.legal?.testBypass;
  const ready = access?.legal?.enabled,
    accepted =
      consent.authorized &&
      consent.communications &&
      (access?.legal?.testBypass || (consent.terms && consent.privacy)),
    location =
      access &&
      Object.values(access.church.location || {})
        .filter(Boolean)
        .join(', ');
  function updatePerson(id, field, value) {
    setPeople((rows) => rows.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
  }
  async function run(task) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function begin() {
    setRenewalOffered(false);
    setRenewal('');
    try {
      if (preview) return;
      const result = await api('/church-outreach-access/begin', {
        method: 'POST',
        body: { token: link },
      });
      setAccess(result);
      setNow(Date.now());
      setLink('');
      history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search + '#/invitacion-iglesia',
      );
    } catch (e) {
      setRenewalOffered(true);
      throw e;
    }
  }
  function navigate(n) {
    setError('');
    setStep(n);
  }
  function next(e) {
    e.preventDefault();
    if (step === 1 && !access.registration && !hasAdmin) {
      setError('Registra primero un representante administrador con nombre y correo válidos.');
      return;
    }
    if (step === 1) {
      const invalid = people.find(
        (p) => p.name.trim().length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email),
      );
      if (invalid) {
        setEditing(invalid.id);
        setError('Completa el nombre y un correo válido de cada representante.');
        return;
      }
    }
    if (step === 1 && ((!access.registration && !team.length) || team.length > 20 || duplicates)) {
      setError(
        !team.length
          ? 'Propón al menos una persona para el equipo.'
          : team.length > 20
            ? 'Puedes proponer hasta 20 personas, incluyendo tu participación.'
            : 'Cada correo debe aparecer una sola vez, incluyendo tu participación.',
      );
      return;
    }
    navigate(step + 1);
  }
  async function send(answer) {
    await run(async () => {
      if (answer === 'received' && (!ready || !accepted || (!access.registration && (!hasAdmin || !team.length)) || duplicates))
        throw Error('Revisa el equipo y las declaraciones antes de enviar.');
      const body = { answer };
      if (answer === 'received')
        body.submission = {
          respondent: {
            name: respondent.name.trim(),
            relationship: respondent.relationship.trim(),
            ...(participates ? { email: normalize(self.email) } : {}),
          },
          participates,
          representatives: [...team]
            .sort(
              (a, b) =>
                Number(b.proposedSubrole === 'administrator') -
                Number(a.proposedSubrole === 'administrator'),
            )
            .map((p) => ({
              name: p.name.trim(),
              email: normalize(p.email),
              proposedSubrole: p.proposedSubrole,
            })),
          consent: { ...consent, revision: access.legal.revision },
        };
      if (preview) { setDone(answer); return; }
      await api('/church-outreach-access/response', {
        method: 'POST',
        headers: { 'X-Outreach-Session': access.sessionToken },
        body,
      });
      setDone(answer);
      setAccess(null);
    });
  }
  return (
    <main className="outreach-page">
      <header className="outreach-header">
        <a href="#/">← Inicio</a>
        <span className="eyebrow">INVITACIÓN PERSONAL · KOINONÍA</span>
        <h1>Un equipo para tu iglesia</h1>
        <p>
          Ayuda a mantener su información al día. Puedes coordinar esta respuesta sin formar parte
          del equipo.
        </p>
      </header>
      {done ? (
        <section className="outreach-card">
          <h2 ref={title} tabIndex={-1}>
            {done === 'received' ? (access.registration ? 'Registramos tu solicitud de inscripción' : 'Recibimos tu propuesta') : 'Recibimos tu respuesta'}
          </h2>
          <p>
            {done === 'received'
              ? access.registration ? (team.length ? 'Recibimos los representantes propuestos. La solicitud seguirá en revisión y no se crean cuentas ni se concede acceso con este envío.' : 'Registramos la solicitud. Koinonía contactará a la iglesia para obtener los datos de sus representantes.') : 'El equipo administrador revisará la iglesia y las personas propuestas. Esta recepción no crea cuentas ni concede acceso inmediato.'
              : done === 'no_contact'
                ? 'Registramos que este correo no debe volver a contactarse por esta iglesia.'
                : 'El equipo administrador podrá revisar lo informado. No se cambió la iglesia ni se concedieron permisos.'}
          </p>
          <a href="#/">Volver al inicio</a>
        </section>
      ) : !access ? (
        <section className="outreach-card">
          <h2 ref={title} tabIndex={-1}>
            Antes de comenzar
          </h2>
          <p>
            Este enlace es personal para el contacto que recibió {access?.registration ? 'la solicitud de inscripción' : 'la invitación'}. No lo compartas.
            Recibirlo no acredita autoridad institucional ni concede permisos.
          </p>
          <p>
            Esta fase consiste en definir el equipo de administración de la iglesia invitiada por lo
            que es recomendable ya tener considerados quienes formarán parte del equipo de
            administración de la iglesia
          </p>
          <p>
            Abrir la página no significa aceptar la invitación ni enviar una respuesta. Al iniciar
            tendrás hasta 60 minutos para responder. Los datos se conservan al retroceder y ante
            errores, pero no al salir o recargar. Por lo que evita Salir o recargar la pagina, de lo
            contrario se tendrá que solicitar un enlace nuevo.
          </p>
          <p>
            Si aún no estás preparado para definir al equipo puedes darte tu tiempo antes de dar al
            botón "Comenzar". Puedes volver a entrar a este enlace cuando estés listo.
          </p>
          <button className="primary" disabled={busy || !link} onClick={() => run(begin)}>
            {busy && !renewing ? 'Iniciando…' : preview ? 'Abrir vista previa' : 'Comenzar'}
          </button>
          {!preview && (renewalOffered || renewing || renewal) && link && (
            <section className="outreach-renewal" aria-label="Solicitar otro enlace">
              <h3>¿No puedes abrir la invitación?</h3>
              <p>Solicita un nuevo enlace para el correo que recibió la invitación.</p>
              <button
                disabled={busy || renewing}
                onClick={() => {
                  setRenewing(true);
                  run(async () => {
                    try {
                      const r = await api('/church-outreach-access/renew', {
                        method: 'POST',
                        body: { token: link },
                      });
                      setRenewal(r.message);
                    } finally {
                      setRenewing(false);
                    }
                  });
                }}
              >
                {renewing ? 'Solicitando…' : 'Solicitar nuevo enlace'}
              </button>
              {renewal && (
                <p className="outreach-note" role="status">
                  {renewal}
                </p>
              )}
            </section>
          )}
          {!link && (
            <p>
              Abre el enlace personal recibido. Si venció o fue utilizado, solicita uno nuevo a
              quien te invitó.
            </p>
          )}
        </section>
      ) : (
        <>
          <nav aria-label="Pasos de la respuesta">
            <ol className="outreach-steps">
              {['Reconocer la iglesia', 'Proponer representantes', 'Revisar y aceptar'].map(
                (label, i) => (
                  <li key={label} aria-current={step === i ? 'step' : undefined}>
                    <button type="button" disabled={busy || i > step} onClick={() => navigate(i)}>
                      <span>{i + 1}</span>
                      {label}
                    </button>
                  </li>
                ),
              )}
            </ol>
          </nav>
          <div className="outreach-layout">
            <aside className="outreach-context">
              <span>{access.registration ? 'INSCRIPCIÓN DE IGLESIA' : 'IGLESIA INVITADA'}</span>
              <h2>{access.church.name}</h2>
              <p>{location || 'Ubicación no registrada'}</p>
              <p>La iglesia está vinculada por Koinonía.</p>
              {access.registration && <p><strong>Datos de la solicitud</strong><br />
                {[access.registration.name, access.registration.address, access.registration.commune, access.registration.city].filter(Boolean).join(' · ')}
              </p>}
              <p>Sesión hasta {new Date(access.expiresAt).toLocaleTimeString('es-CL')}.</p>
              {expired && (
                <p role="status">
                  La sesión venció. Conservamos lo escrito en esta pantalla; solicita un nuevo
                  enlace antes de salir.
                </p>
              )}
            </aside>
            <section className="outreach-card">
              <h2 ref={title} tabIndex={-1}>
                {
                  [
                    '¿Reconoces esta iglesia?',
                    '¿Quiénes podrían colaborar?',
                    'Revisa antes de enviar',
                  ][step]
                }
              </h2>
              <>
                {access.clarification && (
                  <p className="outreach-note">
                    <strong>Aclaración solicitada:</strong> {access.clarification}
                  </p>
                )}
              </>
              <form
                ref={form}
                onSubmit={
                  step < 2
                    ? next
                    : (e) => {
                        e.preventDefault();
                        send('received');
                      }
                }
              >
                <fieldset disabled={busy}>
                  {step === 0 && (
                    <>
                      <p>
                        Comprueba el nombre y la ubicación precargados. Si no corresponden, informa
                        el problema abajo. Si deseas que esta iglesia no forme parte de la
                        plataforma puedes indicarlo abajo
                      </p>
                      {ready && !testBypass && <Documents legal={access.legal} />}
                      <label>
                        Tu nombre
                        <input
                          required
                          minLength={2}
                          maxLength={100}
                          autoComplete="name"
                          value={respondent.name}
                          onChange={(e) => setRespondent({ ...respondent, name: e.target.value })}
                        />
                      </label>
                      <label>
                        Tu vínculo con la iglesia
                        <input
                          required
                          minLength={2}
                          maxLength={200}
                          placeholder="Por ejemplo: secretaria, miembro o contacto de coordinación"
                          value={respondent.relationship}
                          onChange={(e) =>
                            setRespondent({ ...respondent, relationship: e.target.value })
                          }
                        />
                      </label>
                    </>
                  )}
                  {step === 1 && (
                    <>
                      <section className="outreach-role-guide" aria-label="Funciones del equipo">
                        <h3>Una función para cada forma de colaborar</h3>
                        <p>
                          Elige según las tareas que cada persona realizará. Mantener completa y
                          actualizada la información de la iglesia requiere tiempo y disposición.
                          Propón personas que puedan asumir esa responsabilidad. No es necesario que
                          quien responde forme parte del equipo. Y si se desean más representantes
                          después, el representante administrador puede asignar a mas usuarios que
                          participen de la administración de la iglesia.
                        </p>
                        <dl>
                          {Object.entries(roles).map(([key, [label, description]]) => (
                            <div key={key}>
                              <dt>{label}</dt>
                              <dd>{description}</dd>
                            </div>
                          ))}
                        </dl>
                        <p>
                          Las visitas están sujetas a la configuración de atención de cada
                          iglesia.{' '}
                        </p>
                      </section>
                      <p>
                        {access.registration ? 'Propón a las personas que representarán a la iglesia o continúa sin agregarlas. En ese caso, Koinonía solicitará los datos a la iglesia más adelante.' : 'Propón entre 1 y 20 personas.'} Las funciones se revisan antes de conceder
                        cualquier permiso. No repitas a una persona usando distintos correos.
                      </p>
                      <p className="outreach-note">
                        Primero registra a una persona con la función{' '}
                        <strong>Representante administrador</strong>. Tras la aprobación, esa
                        persona debe aceptar su invitación antes que el resto del equipo.
                      </p>
                      <Check
                        checked={participates}
                        onChange={(value) => {
                          if (value && !adminDraft)
                            setSelf({ ...self, proposedSubrole: 'administrator' });
                          setParticipates(value);
                        }}
                      >
                        También participaré como representante
                      </Check>
                      {participates && (
                        <div className="outreach-person">
                          <h3>{respondent.name} · Tu participación</h3>
                          <label>
                            Tu correo como representante
                            <input
                              required
                              type="email"
                              maxLength={254}
                              autoComplete="email"
                              value={self.email}
                              onChange={(e) => setSelf({ ...self, email: e.target.value })}
                            />
                          </label>
                          <small>Puede ser el mismo correo que recibió la invitación.</small>
                          <Role
                            locked={
                              self.proposedSubrole === 'administrator' &&
                              !people.some(
                                (p) => p.proposedSubrole === 'administrator' && validPerson(p),
                              )
                            }
                            value={self.proposedSubrole}
                            onChange={(proposedSubrole) => setSelf({ ...self, proposedSubrole })}
                          />
                        </div>
                      )}
                      <p className="outreach-team-count" role="status">
                        {team.length} de 20 representantes propuestos
                      </p>
                      <div
                        ref={teamRef}
                        className="outreach-team-list"
                        role="region"
                        aria-label="Representantes propuestos"
                        tabIndex={0}
                      >
                        {people.map((p, i) => (
                          <details
                            className="outreach-person outreach-person-fold"
                            key={p.id}
                            open={editing === p.id}
                          >
                            <summary
                              onClick={(e) => {
                                e.preventDefault();
                                setEditing(editing === p.id ? null : p.id);
                              }}
                            >
                              <strong>{p.name || `Representante ${i + 1}`}</strong>
                              <span>
                                {p.email || 'Correo pendiente'} · {roles[p.proposedSubrole][0]}
                              </span>
                              <small>{editing === p.id ? 'Cerrar edición' : 'Editar datos'}</small>
                            </summary>
                            <div className="outreach-person-fields">
                              <label>
                                Nombre
                                <input
                                  disabled={editing !== p.id}
                                  required={editing === p.id}
                                  minLength={2}
                                  maxLength={100}
                                  autoComplete="off"
                                  value={p.name}
                                  onChange={(e) => updatePerson(p.id, 'name', e.target.value)}
                                />
                              </label>
                              <label>
                                Correo
                                <input
                                  disabled={editing !== p.id}
                                  required={editing === p.id}
                                  type="email"
                                  maxLength={254}
                                  autoComplete="off"
                                  value={p.email}
                                  onChange={(e) => updatePerson(p.id, 'email', e.target.value)}
                                />
                              </label>
                              <Role
                                locked={
                                  p.proposedSubrole === 'administrator' &&
                                  !team.some(
                                    (other) =>
                                      other !== p &&
                                      other.proposedSubrole === 'administrator' &&
                                      validPerson(other),
                                  )
                                }
                                value={p.proposedSubrole}
                                onChange={(value) => updatePerson(p.id, 'proposedSubrole', value)}
                              />
                              <button
                                type="button"
                                className="secondary"
                                onClick={() => {
                                  setPeople(people.filter((row) => row.id !== p.id));
                                  form.current?.querySelector('[data-add]')?.focus();
                                }}
                              >
                                Quitar representante {i + 1}
                              </button>
                              <button
                                type="button"
                                className="secondary"
                                onClick={(e) => {
                                  e.currentTarget
                                    .closest('details')
                                    .querySelector('summary')
                                    .focus();
                                  setEditing(null);
                                }}
                              >
                                Listo
                              </button>
                            </div>
                          </details>
                        ))}
                      </div>
                      <button
                        data-add
                        type="button"
                        className="secondary"
                        disabled={team.length >= 20 || (!hasAdmin && adminDraft)}
                        onClick={() => {
                          const person = {
                            ...emptyPerson(),
                            proposedSubrole: hasAdmin ? 'editor' : 'administrator',
                          };
                          focusNew.current = true;
                          setEditing(person.id);
                          setPeople([...people, person]);
                        }}
                      >
                        {hasAdmin
                          ? 'Añadir otro representante'
                          : adminDraft
                            ? 'Completa los datos del administrador'
                            : 'Registrar representante administrador'}
                      </button>
                      {duplicates && (
                        <p role="status">
                          Hay correos repetidos. Si marcaste «También participaré», no vuelvas a
                          añadirte.
                        </p>
                      )}
                    </>
                  )}
                  {step === 2 && (
                    <>
                      <div className="outreach-review">
                        <h3>
                          Quien responde{' '}
                          <button type="button" onClick={() => navigate(0)}>
                            Editar
                          </button>
                        </h3>
                        <p>
                          {respondent.name} · {respondent.relationship}
                        </p>
                        <p>
                          {participates
                            ? 'También formas parte del equipo propuesto.'
                            : 'Solo coordinas esta respuesta; no formas parte del equipo.'}
                        </p>
                        <h3>
                          Equipo propuesto{' '}
                          <button type="button" onClick={() => navigate(1)}>
                            Editar
                          </button>
                        </h3>
                        <ul>
                          {team.map((p) => (
                            <li key={normalize(p.email)}>
                              <strong>{p.name}</strong>
                              <span>{p.email}</span>
                              <span>{roles[p.proposedSubrole][0]}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      {testBypass ? (
                        <p className="outreach-note" role="status">
                          Modo de prueba: puedes enviar la propuesta sin aceptar términos o
                          privacidad todavía pendientes. Se registrará como prueba, sin aceptación
                          legal. La revisión administrativa sigue siendo necesaria.
                        </p>
                      ) : !ready ? (
                        <p className="outreach-note" role="status">
                          La recepción de propuestas está pendiente de publicar los términos y la
                          política de privacidad definitivos. Puedes revisar tus datos, pero todavía
                          no enviarlos. Informar un problema o pedir no contacto sigue disponible.
                        </p>
                      ) : (
                        <>
                          <Documents legal={access.legal} />
                        </>
                      )}
                      <Check
                        checked={consent.authorized}
                        onChange={(v) => setConsent({ ...consent, authorized: v })}
                      >
                        Confirmo que tengo autorización para presentar esta propuesta y compartir
                        los datos de estas personas con esta finalidad. Esto no acredita por sí solo
                        representación institucional.
                      </Check>
                      {!testBypass && (
                        <>
                          <Check
                            disabled={!ready}
                            checked={consent.terms}
                            onChange={(v) => setConsent({ ...consent, terms: v })}
                          >
                            Acepto los términos y condiciones de participación.
                          </Check>
                          <Check
                            disabled={!ready}
                            checked={consent.privacy}
                            onChange={(v) => setConsent({ ...consent, privacy: v })}
                          >
                            He leído y acepto la política de privacidad.
                          </Check>
                        </>
                      )}
                      <Check
                        checked={consent.communications}
                        onChange={(v) => setConsent({ ...consent, communications: v })}
                      >
                        Acepto las comunicaciones necesarias para gestionar esta invitación y su
                        revisión.
                      </Check>
                    </>
                  )}
                  <div className="outreach-actions">
                    {step > 0 && (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => navigate(step - 1)}
                      >
                        Atrás
                      </button>
                    )}
                    <button
                      className="primary"
                      disabled={
                        (step === 2 && (!ready || !accepted || !hasAdmin || expired)) || busy
                      }
                    >
                      {busy
                        ? 'Guardando…'
                        : step === 2
                          ? 'Enviar propuesta a revisión'
                          : 'Continuar'}
                    </button>
                  </div>
                </fieldset>
              </form>
            </section>
          </div>
          <section className="outreach-problem-panel" aria-label="Problemas con la invitación">
            <h2>¿Hay un problema con esta invitación?</h2>
            <p>Esta opción es independiente de la propuesta de representantes.</p>
            <details className="outreach-problem">
              <summary>La iglesia no corresponde u otro problema</summary>
              <p>
                Informar un problema cierra esta invitación. No envía el borrador del equipo ni
                permite escoger otra iglesia.
              </p>
              <label>
                Qué deseas informar
                <select
                  value={problem}
                  disabled={busy}
                  onChange={(e) => setProblem(e.target.value)}
                >
                  <option value="wrong_church">No es la iglesia correcta</option>
                  <option value="wrong_contact">No soy el contacto adecuado</option>
                  <option value="declined">No deseo participar</option>
                  <option value="no_contact">No contactar más este correo por esta iglesia</option>
                </select>
              </label>
              <button
                type="button"
                className="secondary"
                disabled={busy || expired}
                onClick={() => send(problem)}
              >
                Cerrar invitación y comunicar este problema
              </button>
            </details>
          </section>
        </>
      )}
      {error && (
        <div ref={errorRef} tabIndex={-1} role="alert" className="outreach-error">
          {error}
        </div>
      )}
    </main>
  );
}
