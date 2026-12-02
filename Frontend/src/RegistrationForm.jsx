import LocationInput from './LocationInput';
import React, { useState, useEffect, useRef } from 'react';
import { api } from './api';
import { functions } from './registrationShared';
const steps = [
  ['Tu iglesia', 'Nombre y ubicación'],
  ['Tu contacto', 'Quién presenta la solicitud'],
  ['Contacto y representantes', 'Contacto de la iglesia y equipo opcional'],
  ['Revisar y enviar', 'Confirmación de los datos'],
];
const descriptions = [
  'Escribe el nombre de tu iglesia y cuéntanos dónde se reúne tu comunidad.',
  'Usaremos este correo para comunicarte el avance de la solicitud.',
  'Si aún no han elegido representantes, puedes enviar la inscripción sin proponer a nadie. Podremos contactar a la autoridad que indiques para coordinar quién gestionará la ficha.',
  'Comprueba los datos y confirma que estás autorizado para realizar la inscripción.',
];
const normalize = (value) => value.trim().toLowerCase();
export default function RegistrationForm({ action, onCreated }) {
  const [step, setStep] = useState(0),
    [data, setData] = useState({
      church: { name: '', address: '', commune: '', city: '', website: '', socialLinks: [] },
      applicant: { name: '', email: '', relationship: '' },
      representatives: [],
      comments: '',
      authorized: false,
      communications: false,
    }),
    [authority,setAuthority]=useState(''),
    [contactAllowed,setContactAllowed]=useState(false),
    [social, setSocial] = useState('');
  const heading = useRef(null),
    initial = useRef(true);
  useEffect(() => {
    if (initial.current) {
      initial.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);
  const set = (group, key, value) =>
    setData((d) => ({ ...d, [group]: { ...d[group], [key]: value } }));
  function field(group, key, label, type = 'text', max = 100, required = true, placeholder = '') {
    return (
      <label className="registration-field">
        <span>
          {label}
          {!required && <small>Opcional</small>}
        </span>
        <LocationInput field={key} aria-label={label}
          type={type}
          value={data[group][key]}
          required={required}
          maxLength={max}
          placeholder={placeholder}
          autoComplete={
            group === 'applicant'
              ? key === 'email'
                ? 'email'
                : key === 'name'
                  ? 'name'
                  : 'organization-title'
              : 'off'
          }
          onValue={value => set(group, key, value)}
        />
      </label>
    );
  }
  function addSelf() {
    const email = normalize(data.applicant.email);
    if (data.representatives.some((p) => normalize(p.email) === email)) return;
    setData((d) => ({
      ...d,
      representatives: [...d.representatives, { email, proposedSubrole: 'administrator' }],
    }));
  }
  async function submit(e) {
    e.preventDefault();
    if (step < 3) {
      setStep(step + 1);
      return;
    }
    await action.run(async () => {
      const r = await api('/church-registrations', {
        method: 'POST',
        body: {
          ...data,
          church: {
            ...data.church,
            authorityContact:{[authority.includes('@')?'email':'phone']:authority.trim(),authorized:contactAllowed},
            socialLinks: social
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean),
          },
        },
      });
      onCreated(r);
      action.setMessage(r.message);
    });
  }
  const selfIncluded = data.representatives.some(
    (p) => normalize(p.email) === normalize(data.applicant.email),
  );
  return (
    <div className="registration-wizard">
      <aside className="registration-sidebar">
        <ol>
          {steps.map(([title, subtitle], i) => (
            <li key={title}>
              <button
                type="button"
                disabled={i > step || action.busy}
                aria-current={step === i ? 'step' : undefined}
                onClick={() => setStep(i)}
              >
                <span className="registration-step-number">{i + 1}</span>
                <span>
                  <strong>{title}</strong>
                  <small>{subtitle}</small>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </aside>
      <div className="registration-wizard-main">
        <div className="registration-step-top">
          <span>
            Paso {step + 1} de {steps.length}
          </span>
          <span>{Math.round(((step + 1) / steps.length) * 100)} %</span>
        </div>
        <div className="registration-progress" aria-hidden="true">
          <span style={{ width: ((step + 1) / steps.length) * 100 + '%' }} />
        </div>
        <div className="registration-card">
          <h2 ref={heading} tabIndex={-1}>
            {steps[step][0]}
          </h2>
          <p className="registration-intro">{descriptions[step]}</p>
          <form onSubmit={submit}>
            <fieldset disabled={action.busy}>
              <legend className="sr-only">{steps[step][0]}</legend>
              {step === 0 ? (
                <>
                  <h3 className="registration-section-title">Datos de la iglesia</h3>
                  {field(
                    'church',
                    'name',
                    'Nombre de la iglesia',
                    'text',
                    200,
                    true,
                    'Nombre habitual de la comunidad',
                  )}
                  {field('church', 'address', 'Dirección', 'text', 300, true, 'Calle y número')}
                  <div className="registration-columns">
                    {field('church', 'commune', 'Comuna')}
                    {field('church', 'city', 'Ciudad')}
                  </div>
                  <details className="registration-disclosure">
                    <summary>
                      Sitio web y redes sociales <span>Opcional</span>
                    </summary>
                    {field('church', 'website', 'Sitio web', 'url', 500, false, 'https://…')}
                    <label>
                      Redes sociales<small>Un enlace completo por línea.</small>
                      <textarea
                        value={social}
                        maxLength={3000}
                        onChange={(e) => setSocial(e.target.value)}
                        placeholder="https://www.instagram.com/tuiglesia"
                      />
                    </label>
                  </details>
                </>
              ) : step === 1 ? (
                <>
                  {field('applicant', 'name', 'Tu nombre')}
                  {field('applicant', 'email', 'Tu correo electrónico', 'email', 254)}
                  {field(
                    'applicant',
                    'relationship',
                    'Tu función o vínculo con la iglesia',
                    'text',
                    200,
                    true,
                    'Por ejemplo: pastor, secretaria o miembro autorizado',
                  )}
                  <div className="registration-help">
                    <strong>También puedes ser representante.</strong>
                    <p>Puedes usar este mismo correo al proponer el equipo en el siguiente paso.</p>
                  </div>
                </>
              ) : step === 2 ? (
                <>
                  <label className="registration-field">
                    <span>Correo electrónico o teléfono de una autoridad de la iglesia</span>
                    <input required maxLength={254} value={authority} onChange={e=>{
                      const value=e.target.value;
                      setAuthority(value);
                      const digits=value.replace(/\D/g,'');
                      const valid=value.includes('@')?/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()):/^[+\d\s().-]+$/.test(value)&&value.trim().length<=30&&digits.length>=8&&digits.length<=15&&new Set(digits).size>=3;
                      e.target.setCustomValidity(!value||valid?'':'Indica un correo válido o un teléfono con código de país o de área.');
                    }}/>
                  </label>
                  <label className="registration-check"><input type="checkbox" required checked={contactAllowed} onChange={e=>setContactAllowed(e.target.checked)}/><span>Tengo autorización para compartir este contacto con el equipo que revisará la inscripción.</span></label>
                  <h3 className="registration-section-title">Representantes (opcional)</h3>
                  <div className="registration-actions registration-team-add">
                    <button
                      className="secondary"
                      type="button"
                      disabled={selfIncluded || data.representatives.length >= 19}
                      onClick={addSelf}
                    >
                      {selfIncluded ? 'Ya estás en el equipo' : 'Incluirme con mi correo'}
                    </button>
                    <button
                      className="secondary"
                      type="button"
                      disabled={data.representatives.length >= 19}
                      onClick={() =>
                        setData((d) => ({
                          ...d,
                          representatives: [
                            ...d.representatives,
                            { email: '', proposedSubrole: 'editor' },
                          ],
                        }))
                      }
                    >
                      Añadir otra persona
                    </button>
                  </div>
                  {!data.representatives.length && (
                    <div className="registration-empty">
                      <strong>Puedes continuar sin añadir personas.</strong>
                      <p>Administración revisará quién gestionará la ficha contigo.</p>
                    </div>
                  )}
                  {data.representatives.map((p, i) => (
                    <div className="registration-person" key={i}>
                      <div className="registration-section-heading">
                        <h3>Representante {i + 1}</h3>
                        <button
                          type="button"
                          className="text-button"
                          onClick={() =>
                            setData((d) => ({
                              ...d,
                              representatives: d.representatives.filter((_, n) => n !== i),
                            }))
                          }
                        >
                          Quitar
                        </button>
                      </div>
                      <label>
                        Correo
                        <input
                          type="email"
                          required
                          maxLength={254}
                          value={p.email}
                          onChange={(e) =>
                            setData((d) => ({
                              ...d,
                              representatives: d.representatives.map((v, n) =>
                                n === i ? { ...v, email: e.target.value } : v,
                              ),
                            }))
                          }
                        />
                      </label>
                      <label>
                        Función propuesta
                        <select
                          value={p.proposedSubrole}
                          onChange={(e) =>
                            setData((d) => ({
                              ...d,
                              representatives: d.representatives.map((v, n) =>
                                n === i ? { ...v, proposedSubrole: e.target.value } : v,
                              ),
                            }))
                          }
                        >
                          {Object.entries(functions).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </label>
                      <small>
                        {p.proposedSubrole === 'administrator'
                          ? 'Puede actualizar la ficha y gestionar el equipo.'
                          : p.proposedSubrole === 'editor'
                            ? 'Puede trabajar con eventos y comunidades vinculadas.'
                            : p.proposedSubrole === 'moderator'
                              ? 'Puede moderar experiencias y atender visitas según sus permisos.'
                              : 'Puede atender las solicitudes de visita que tenga asignadas.'}
                      </small>
                      {normalize(p.email) === normalize(data.applicant.email) && (
                        <span className="registration-tag">Mismo correo del solicitante</span>
                      )}
                    </div>
                  ))}
                  <label>
                    Comentarios adicionales <small>Opcional</small>
                    <textarea
                      value={data.comments}
                      maxLength={3000}
                      onChange={(e) => setData((d) => ({ ...d, comments: e.target.value }))}
                      placeholder="Puedes aclarar un cambio de dirección, otra sede o información que debamos revisar."
                    />
                  </label>
                </>
              ) : (
                <>
                  <div className="registration-summary">
                    <section>
                      <div className="registration-section-heading">
                        <h3>Iglesia</h3>
                        <button type="button" className="text-button" onClick={() => setStep(0)}>
                          Editar
                        </button>
                      </div>
                      <strong>{data.church.name}</strong>
                      <p>
                        {[data.church.address, data.church.commune, data.church.city].join(' · ')}
                      </p>
                      {data.church.website && <p>{data.church.website}</p>}
                      {social && <p className="registration-lines">{social}</p>}
                    </section>
                    <section>
                      <div className="registration-section-heading">
                        <h3>Solicitante</h3>
                        <button type="button" className="text-button" onClick={() => setStep(1)}>
                          Editar
                        </button>
                      </div>
                      <strong>{data.applicant.name}</strong>
                      <p>
                        {data.applicant.email}
                        <br />
                        {data.applicant.relationship}
                      </p>
                    </section>
                    <section>
                      <div className="registration-section-heading">
                        <h3>Equipo propuesto</h3>
                        <button type="button" className="text-button" onClick={() => setStep(2)}>
                          Editar
                        </button>
                      </div>
                      <p>Contacto de la autoridad: {authority}</p>
                      {data.representatives.length ? (
                        <ul>
                          {data.representatives.map((p, i) => (
                            <li key={i}>
                              <strong>{p.email}</strong>
                              <span>{functions[p.proposedSubrole]}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p>Representantes por definir con la iglesia.</p>
                      )}
                      {data.comments && <p className="registration-lines">{data.comments}</p>}
                    </section>
                  </div>
                  <div className="registration-declarations">
                    <label className="registration-check">
                      <input
                        type="checkbox"
                        required
                        checked={data.authorized}
                        onChange={(e) => setData((d) => ({ ...d, authorized: e.target.checked }))}
                      />
                      <span>
                        <strong>Estoy autorizado para presentar esta solicitud.</strong>
                        <small>
                          Declaro que cuento con autorización de la iglesia para realizar su
                          inscripción.
                        </small>
                      </span>
                    </label>
                    <label className="registration-check">
                      <input
                        type="checkbox"
                        required
                        checked={data.communications}
                        onChange={(e) =>
                          setData((d) => ({ ...d, communications: e.target.checked }))
                        }
                      />
                      <span>
                        <strong>Acepto las comunicaciones sobre la inscripción.</strong>
                        <small>
                          Incluyen seguimiento, revisión y resolución de la solicitud. No
                          incluyen publicidad.
                        </small>
                      </span>
                    </label>
                  </div>
                  <p className="registration-footnote">
                    Tus datos de contacto serán privados. Podrás consultar el avance, retirar la
                    solicitud o pedir que dejemos de contactarte.
                  </p>
                </>
              )}
              <div className="registration-actions registration-form-actions">
                {step > 0 ? (
                  <button className="secondary" type="button" onClick={() => setStep(step - 1)}>
                    Atrás
                  </button>
                ) : (
                  <span>Los campos opcionales están indicados.</span>
                )}
                <button className="primary" disabled={action.busy}>
                  {action.busy ? 'Enviando…' : step === 3 ? 'Enviar inscripción' : 'Continuar'}
                </button>
              </div>
            </fieldset>
          </form>
        </div>
      </div>
    </div>
  );
}
