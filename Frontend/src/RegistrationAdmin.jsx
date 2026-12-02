import React, { useState, useEffect, useRef } from 'react';
import { api } from './api';
import {
  statuses,
  functions,
  invitationLabels,
  privacyLabels,
  useRegistrationAction,
  Feedback,
} from './registrationShared';
const fields = {
    name: 'Nombre',
    address: 'Dirección',
    commune: 'Comuna',
    city: 'Ciudad',
    website: 'Sitio web',
  },
  publication = { draft: 'Borrador', published: 'Publicada', verified: 'Verificada' },
  identity = {
    pending: 'Pendiente',
    matched_existing: 'Ficha existente convalidada',
    new_church_confirmed: 'Nueva iglesia confirmada',
  },
  deliveries = {
    sent: 'Enviado',
    queued: 'En cola',
    failed: 'Falló el envío',
    cancelled: 'Cancelado',
  };
const tabs = [
  ['review', 'Revisión'],
  ['approval', 'Aprobación'],
  ['team', 'Equipo y contacto'],
  ['history', 'Historial y privacidad'],
];
const initialState = (row) =>
  ['pending_review', 'contacted', 'rejected', 'duplicate', 'closed'].includes(row.status)
      ? row.status
      : 'pending_review';
export default function RegistrationAdmin({ token, user }) {
  const action = useRegistrationAction(),
    [rows, setRows] = useState([]),
    [row, setRow] = useState(null),
    [events, setEvents] = useState([]),
    [candidates, setCandidates] = useState([]),
    [target, setTarget] = useState(null),
    [page, setPage] = useState(1),
    [total, setTotal] = useState(0),
    [counts, setCounts] = useState({}),
    [status, setStatus] = useState(''),
    [query, setQuery] = useState(''),
    [queryInput, setQueryInput] = useState(''),
    [selectedTarget, setSelectedTarget] = useState(''),
    [tab, setTab] = useState('review'),
    [reviewState, setReviewState] = useState('pending_review'),
    [searched, setSearched] = useState(false),
    [loadingList, setLoadingList] = useState(true),
    [listError, setListError] = useState('');
  const listSequence = useRef(0),
    detailHeading = useRef(null),
    nav = useRef(null);
  async function load() {
    const sequence = ++listSequence.current;
    setLoadingList(true);
    setListError('');
    try {
      const r = await api(
        '/church-registrations?page=' +
          page +
          (status ? '&status=' + status : '') +
          (query ? '&q=' + encodeURIComponent(query) : ''),
        { token, background: true },
      );
      if (sequence !== listSequence.current) return;
      setRows(r.data);
      setTotal(r.pagination.total);
      setCounts(r.counts || {});
    } catch (e) {
      if (sequence === listSequence.current) setListError(e.message);
    } finally {
      if (sequence === listSequence.current) setLoadingList(false);
    }
  }
  async function open(id, preserve = false) {
    const r = await api('/church-registrations/' + id, { token });
    setRow(r.data);
    setEvents(r.events);
    setCandidates([]);
    setSearched(false);
    setTarget(null);
    setSelectedTarget('');
    setReviewState(initialState(r.data));
    if (!preserve) setTab(r.data.status === 'approved' ? 'team' : 'review');
    if (r.data.identityReview?.churchId) {
      try {
        setTarget(
          (await api('/church-registrations/target/' + r.data.identityReview.churchId, { token }))
            .data,
        );
      } catch (e) {
        action.setMessage('No pudimos cargar la ficha vinculada: ' + e.message);
      }
    }
    if (!r.data.anonymizedAt && r.data.status !== 'approved') {
      try {
        setCandidates(
          (await api('/church-registrations/candidates?requestId=' + id, { token })).data,
        );
        setSearched(true);
      } catch {
        action.setMessage(
          'La solicitud está abierta. Puedes volver a buscar coincidencias desde Revisión.',
        );
      }
    }
    if (!preserve) requestAnimationFrame(() => detailHeading.current?.focus());
  }
  async function mutate(path, body) {
    const r = await api('/church-registrations/' + row._id + path, {
      token,
      method: path ? 'POST' : 'PATCH',
      body: { version: row.version, ...body },
    });
    await open(row._id, true);
    await load();
    if (path === '/approve') setTab('team');
    else if (
      path === '' &&
      r.data?.status === 'pending_review' &&
      ['matched_existing', 'new_church_confirmed'].includes(r.data?.identityReview?.status)
    )
      setTab('approval');
    action.setMessage(r.message || 'Revisión guardada.');
    if (r.delivery)
      action.setMessage(
        (r.message || 'Comunicación procesada.') +
          ' ' +
          (deliveries[r.delivery] || r.delivery) +
          '.',
      );
  }
  useEffect(() => {
    if (user?.role === 'admin') load();
    return () => {
      listSequence.current++;
    };
  }, [token, user?.role, page, status, query]);
  function chooseTab(value) {
    setTab(value);
  }
  function tabKeys(e, index) {
    let next;
    if (e.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    else return;
    e.preventDefault();
    setTab(tabs[next][0]);
    nav.current?.querySelectorAll('[role=tab]')[next]?.focus();
  }
  if (user?.role !== 'admin')
    return (
      <main className="registration-page">
        <h1>Inscripciones</h1>
        <p>Se requiere una sesión de administrador global.</p>
        <a href="#/login">Iniciar sesión</a>
      </main>
    );
  const team = row
    ? [
        { email: row.applicant.email, proposedSubrole: 'administrator' },
        ...row.representatives.filter((p) => p.email !== row.applicant.email),
      ]
    : [];
  const approvable =
    row &&
    !row.anonymizedAt &&
    ['pending_email', 'pending_review', 'contacted'].includes(row.status) &&
    !row.noContact &&
    !selectedTarget &&
    ['matched_existing', 'new_church_confirmed'].includes(row.identityReview?.status);
  return (
    <main className="registration-page registration-admin">
      <a href="#/administracion">← Administración</a>
      <div className="registration-heading">
        <span className="eyebrow">SOLICITUDES DE INSCRIPCIÓN</span>
        <h1>Recibe a nuevas iglesias</h1>
        <p>Revisa cada solicitud, vincula su ficha y prepara el acceso de sus representantes.</p>
      </div>
      <div className="registration-stats">
        {[
          ['pending_review', 'Por revisar'],
          ['contacted', 'Contactadas'],
          ['approved', 'Aprobadas'],
        ].map(([key, label]) => (
          <button
            key={key}
            aria-pressed={status === key}
            onClick={() => {
              setStatus(status === key ? '' : key);
              setPage(1);
            }}
          >
            <strong>{counts[key] || 0}</strong>
            <span>{label}</span>
          </button>
        ))}
      </div>
      <div className="registration-admin-layout">
        <aside className="registration-inbox">
          <div className="registration-section-heading">
            <h2>Solicitudes</h2>
            <button className="text-button" disabled={loadingList} onClick={load}>
              Actualizar
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setQuery(queryInput.trim());
            }}
            className="registration-inbox-search"
          >
            <label>
              <span className="sr-only">Buscar por iglesia, correo o referencia</span>
              <input
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                maxLength={120}
                placeholder="Iglesia, correo o referencia"
              />
            </label>
            <button className="secondary" disabled={loadingList}>
              Buscar
            </button>
          </form>
          <label className="registration-inbox-filter">
            Estado
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos los estados</option>
              {Object.entries(statuses).filter(([key]) => key !== 'pending_email').map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          {(query || status) && (
            <button
              className="text-button"
              onClick={() => {
                setQuery('');
                setQueryInput('');
                setStatus('');
                setPage(1);
              }}
            >
              Limpiar filtros
            </button>
          )}
          <div role="status" aria-live="polite">
            {loadingList
              ? 'Cargando solicitudes…'
              : listError
                ? 'No se pudo cargar la bandeja.'
                : `${total} solicitud${total === 1 ? '' : 'es'}`}
          </div>
          {listError && (
            <p role="alert" className="notice error">
              {listError}
            </p>
          )}
          <div className="registration-list" aria-busy={loadingList}>
            {!loadingList && !rows.length && !listError && (
              <p className="registration-empty">No hay solicitudes con estos criterios.</p>
            )}
            {rows.map((r) => (
              <button
                disabled={action.busy}
                aria-pressed={row?._id === r._id}
                key={r._id}
                onClick={() => action.run(() => open(r._id))}
              >
                <strong>{r.church.name}</strong>
                <small>
                  {r.church.commune || 'Sin comuna'} · {new Date(r.createdAt).toLocaleDateString()}
                </small>
                <span className={'registration-badge status-' + r.status}>
                  {statuses[r.status]}
                </span>
                {r.privacyRequests.some((p) => !p.resolvedAt) && (
                  <span className="registration-pending-note">
                    Petición de privacidad pendiente
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="registration-pagination">
            <button
              className="secondary"
              disabled={loadingList || page === 1}
              onClick={() => setPage(page - 1)}
            >
              Anterior
            </button>
            <span>
              {page} / {Math.max(1, Math.ceil(total / 20))}
            </span>
            <button
              className="secondary"
              disabled={loadingList || page * 20 >= total}
              onClick={() => setPage(page + 1)}
            >
              Siguiente
            </button>
          </div>
        </aside>
        <div className="registration-detail">
          {!row ? (
            <div className="registration-empty registration-empty-detail">
              <span className="registration-empty-mark" aria-hidden="true">
                01
              </span>
              <h2>Selecciona una solicitud</h2>
              <p>
                Abre una iglesia desde la bandeja para ver sus antecedentes y continuar la revisión.
              </p>
              <Feedback action={action} />
            </div>
          ) : (
            <article key={row._id}>
              <div className="registration-detail-header">
                <div>
                  <span className={'registration-badge status-' + row.status}>
                    {statuses[row.status]}
                  </span>
                  <h2 ref={detailHeading} tabIndex={-1}>
                    {row.church.name}
                  </h2>
                  <p>
                    {[row.church.address, row.church.commune, row.church.city]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <button
                  className="text-button"
                  disabled={action.busy}
                  onClick={() => action.run(() => open(row._id, true))}
                >
                  Recargar
                </button>
              </div>
              <div className="registration-contact-summary">
                <div>
                  <small>Persona solicitante</small>
                  <strong>{row.applicant.name || 'Datos retirados'}</strong>
                  <span>{row.applicant.email}</span>
                  <small>{row.applicant.relationship}</small>
                </div>
                <div>
                  <span className="registration-tag">
                    {row.applicant.confirmedAt ? 'Correo confirmado' : 'Correo sin confirmar'}
                  </span>
                  {row.noContact && <span className="registration-pending-note">No contactar</span>}
                </div>
              </div>
              {(row.church.authorityContact?.name || row.church.authorityContact?.email || row.church.authorityContact?.phone) ? (
                <section className="registration-help">
                  <h3>Autoridad de contacto · información privada</h3>
                  <p>
                    <strong>{row.church.authorityContact.name}</strong>{row.church.authorityContact.role && ' · '}
                    {row.church.authorityContact.role}
                  </p>
                  <p>
                    {[row.church.authorityContact.email, row.church.authorityContact.phone]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <p>
                    Contacto declarado por el solicitante, pendiente de comprobación administrativa.
                    Registra la comprobación en el fundamento de autorización antes de aprobar. No
                    se publica ni se contacta automáticamente.
                  </p>
                  {row.outreachInvitation ? <p>Contacto vinculado a Invitaciones de Make.</p> :
                    row.church.authorityContact.email && row.church.authorityContact.authorized && !row.noContact &&
                    ['pending_email', 'pending_review', 'contacted'].includes(row.status) && (
                      ['matched_existing', 'new_church_confirmed'].includes(row.identityReview?.status) ?
                        <form key={row._id} onSubmit={(e) => {
                          e.preventDefault();
                          const fields = new FormData(e.currentTarget);
                          const body = fields.has('lat') ? { coordinates: [Number(fields.get('lng')), Number(fields.get('lat'))] } : {};
                          action.run(() => mutate('/queue-authority', body));
                        }}>
                          {row.identityReview.status === 'new_church_confirmed' && <fieldset>
                            <legend>Ubicación de la ficha en borrador que se vinculará al correo</legend>
                            <label>Latitud<input name="lat" type="number" step="any" min="-90" max="90" required /></label>
                            <label>Longitud<input name="lng" type="number" step="any" min="-180" max="180" required /></label>
                          </fieldset>}
                          <button className="secondary" disabled={action.busy}>Agregar correo a la cola de Make</button>
                        </form> : <p>Convalida la iglesia en Revisión para habilitar el envío a la cola de Make.</p>
                    )}
                </section>
              ) : (
                !row.anonymizedAt && (
                  <p className="registration-help">
                    Solicitud anterior sin contacto de autoridad. Solicita ese antecedente antes de
                    aprobar.
                  </p>
                )
              )}
              <Feedback action={action} />
              <nav
                ref={nav}
                role="tablist"
                aria-label="Secciones de la solicitud"
                className="registration-tabs"
              >
                {tabs.map(([key, label], i) => (
                  <button
                    key={key}
                    id={'registration-tab-' + key}
                    role="tab"
                    aria-selected={tab === key}
                    aria-controls={'registration-panel-' + key}
                    tabIndex={tab === key ? 0 : -1}
                    onClick={() => chooseTab(key)}
                    onKeyDown={(e) => tabKeys(e, i)}
                  >
                    {label}
                    {key === 'history' && row.privacyRequests.some((p) => !p.resolvedAt) && (
                      <span
                        className="registration-tab-dot"
                        aria-label="Hay peticiones pendientes"
                      />
                    )}
                  </button>
                ))}
              </nav>
              <div
                id="registration-panel-review"
                role="tabpanel"
                aria-labelledby="registration-tab-review"
                hidden={tab !== 'review'}
              >
                <div className="registration-next-step">
                  <strong>
                    {row.status === 'approved'
                      ? 'Esta solicitud ya fue aprobada.'
                      : row.noContact
                          ? 'El solicitante pidió detener el contacto'
                          : 'Primero identifica la ficha correcta'}
                  </strong>
                  <p>
                    {row.status === 'approved'
                      ? 'Puedes gestionar las invitaciones en Equipo y contacto.'
                      : 'Las coincidencias se sugieren automáticamente. La decisión de vincular una ficha sigue siendo tuya.'}
                  </p>
                </div>
                {row.comments && (
                  <blockquote className="registration-comment">{row.comments}</blockquote>
                )}
                {row.identityReview?.suggestedChurchId && (
                  <button
                    className="secondary"
                    disabled={action.busy}
                    onClick={() =>
                      action.run(async () => {
                        const r = await api(
                          '/church-registrations/target/' + row.identityReview.suggestedChurchId,
                          { token },
                        );
                        setTarget(r.data);
                        setSelectedTarget(r.data._id);
                      })
                    }
                  >
                    Ver ficha sugerida por el solicitante
                  </button>
                )}
                {!row.anonymizedAt && row.status !== 'approved' && (
                  <>
                    <section>
                      <h3>1. Identifica la ficha de la iglesia</h3>
                      <p>
                        Se incluyen borradores e inactivas. Una ficha con equipo existente requiere
                        comprobar si corresponde incorporar personas, sin sustituir responsables.
                      </p>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const q = new FormData(e.currentTarget).get('q');
                          action.run(async () => {
                            setCandidates(
                              (
                                await api(
                                  '/church-registrations/candidates?requestId=' +
                                    row._id +
                                    (q ? '&q=' + encodeURIComponent(q) : ''),
                                  { token },
                                )
                              ).data,
                            );
                            setSearched(true);
                          });
                        }}
                      >
                        <label>
                          Nombre, dirección, comuna o enlace (vacío para sugerencias)
                          <input name="q" maxLength={200} />
                        </label>
                        <button disabled={action.busy}>Buscar coincidencias</button>
                      </form>
                      <p>
                        Se muestran hasta 100 candidatos. Refina la búsqueda si hace falta; una
                        coincidencia no es una decisión automática.
                      </p>
                      <div aria-live="polite">
                        {searched && !candidates.length && (
                          <p className="registration-empty">
                            No encontramos coincidencias. Cambia la búsqueda o indica que
                            corresponde crear una ficha nueva.
                          </p>
                        )}
                      </div>
                      <div className="registration-candidates">
                        {candidates.map((c) => (
                          <div className="registration-candidate" key={c._id}>
                            <strong>{c.identification.name}</strong>
                            <p>
                              {c.location?.address} · {c.location?.commune}
                            </p>
                            <p>
                              {c.active ? 'Activa' : 'Inactiva'} ·{' '}
                              {publication[c.metadata?.dataStatus] || 'Sin estado'} ·{' '}
                              {(c.representatives || []).length} representantes
                              {c.metadata?.testData ? ' · Datos de prueba' : ''}
                              {c.mergedInto
                                ? ' · Fusionada: se resolverá a la ficha principal'
                                : ''}
                            </p>
                            <p>
                              Coincidencia {c.confidence === 'strong' ? 'fuerte' : 'posible'}:{' '}
                              {c.signals.join(', ') || 'Revisión manual'}
                            </p>
                            <p>{c.differences.join('. ')}</p>
                            <button
                              className="secondary"
                              type="button"
                              disabled={action.busy || c.metadata?.testData}
                              onClick={() =>
                                action.run(async () => {
                                  const r = await api('/church-registrations/target/' + c._id, {
                                    token,
                                  });
                                  setTarget(r.data);
                                  setSelectedTarget(r.data._id);
                                })
                              }
                            >
                              {selectedTarget === c._id ? 'Seleccionada' : 'Seleccionar ficha'}
                            </button>
                          </div>
                        ))}
                      </div>
                      {target && (
                        <p>
                          Destino seleccionado: <strong>{target.name}</strong> · {target.address} ·{' '}
                          {target.active ? 'Activa' : 'Inactiva'} · {target.teamSize}{' '}
                          representantes. Versión {target.version}.
                        </p>
                      )}
                      {selectedTarget && target && !row.noContact && ['received', 'pending_email', 'pending_review', 'contacted'].includes(row.status) && (
                        <div className="registration-help">
                          <p><strong>Dirección de la inscripción</strong> · {row.church.address}, {row.church.commune}</p>
                          <p><strong>Dirección de la ficha</strong> · {target.address}, {target.commune}</p>
                          <p>Si corresponden a la misma iglesia, puedes asociarlas aunque la dirección esté escrita de otra forma. Para modificar la dirección de la ficha, selecciónala más adelante en Aprobación y confirma las coordenadas.</p>
                          <button type="button" className="secondary" disabled={action.busy}
                            onClick={() => action.run(() => mutate('', {
                              churchId: target._id,
                              status: row.status === 'contacted' ? 'contacted' : 'pending_review',
                              reason: 'Asociación manual tras comparar la inscripción con la ficha existente.',
                              publicMessage: row.publicMessage || '',
                            }))}>Asociar a esta iglesia</button>
                        </div>
                      )}
                      {target?.team?.length > 0 && (
                        <ul>
                          {target.team.map((p) => (
                            <li key={p._id}>
                              {p.name} · {p.email} · {functions[p.subrole]} ·{' '}
                              {p.active ? 'Cuenta activa' : 'Cuenta inactiva'}
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                    <form
                      key={'review' + row.version}
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget),
                          newChurch = f.has('newChurch'),
                          duplicateOf = f.get('duplicateOf');
                        action.run(() =>
                          mutate('', {
                            status: f.get('status'),
                            reason: f.get('reason'),
                            publicMessage: f.get('publicMessage'),
                            ...(newChurch
                              ? { newChurch: true }
                              : selectedTarget
                                ? { churchId: selectedTarget }
                                : target
                                  ? { churchId: target._id }
                                  : {}),
                            ...(duplicateOf ? { duplicateOf } : {}),
                          }),
                        );
                      }}
                    >
                      <fieldset disabled={action.busy}>
                        <legend>2. Guarda el resultado de la revisión</legend>
                        <p>Identificación: {identity[row.identityReview?.status] || 'Pendiente'}</p>
                        <label className="registration-check">
                          <input name="newChurch" type="checkbox" />
                          <span>
                            <strong>La iglesia necesita una ficha nueva.</strong>
                            <small>
                              Marca esta opción solo después de descartar las coincidencias.
                            </small>
                          </span>
                        </label>
                        <label>
                          Estado
                          <select
                            name="status"
                            onChange={(e) => setReviewState(e.target.value)}
                            defaultValue={initialState(row)}
                          >
                            {['pending_review', 'contacted', 'rejected', 'duplicate', 'closed'].map((s) => (
                              <option key={s} value={s}>
                                {statuses[s]}
                              </option>
                            ))}
                          </select>
                        </label>
                        {reviewState === 'duplicate' && (
                          <div className="registration-help">
                            <label>
                              Solicitud principal
                              <input
                                name="duplicateOf"
                                required
                                maxLength={24}
                                defaultValue={row.duplicateOf || ''}
                                placeholder="Identificador de la solicitud que continuará"
                              />
                            </label>
                            <p>
                              Selecciona la solicitud principal en la bandeja y copia su
                              identificador desde Historial.
                            </p>
                          </div>
                        )}
                        <label>
                          Fundamento interno (obligatorio)
                          <textarea name="reason" required maxLength={2000} />
                        </label>
                        <label>
                          Mensaje visible para el solicitante
                          <textarea
                            name="publicMessage"
                            maxLength={2000}
                            defaultValue={row.publicMessage || ''}
                          />
                        </label>
                        <button className="primary">Guardar revisión y continuar</button>
                      </fieldset>
                    </form>
                  </>
                )}
              </div>
              <div
                id="registration-panel-approval"
                role="tabpanel"
                aria-labelledby="registration-tab-approval"
                hidden={tab !== 'approval'}
              >
                {!approvable && (
                  <div className="registration-empty">
                    <h3>
                      {row.status === 'approved'
                        ? 'Inscripción aprobada'
                        : 'Completa la revisión primero'}
                    </h3>
                    <p>
                      {row.status === 'approved'
                        ? 'La ficha está vinculada y puedes preparar sus invitaciones.'
                        : 'Convalida una ficha o indica que es nueva, y guarda la revisión antes de aprobar.'}
                    </p>
                    <button
                      className="secondary"
                      onClick={() => setTab(row.status === 'approved' ? 'team' : 'review')}
                    >
                      {row.status === 'approved' ? 'Ver equipo' : 'Ir a revisión'}
                    </button>
                  </div>
                )}
                {approvable && (
                  <section>
                    <h3>Revisa los cambios antes de aprobar</h3>
                    <p>
                      La aprobación conserva los representantes existentes. Los nuevos deben aceptar
                      individualmente; no se publica ni restaura automáticamente.
                    </p>
                    <form
                      key={'approve' + row.version}
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget),
                          lat = f.get('lat'),
                          lng = f.get('lng'),
                          selectedFields = f.getAll('fields');
                        action.run(() =>
                          mutate('/approve', {
                            authorization: true,
                            reason: f.get('reason'),
                            fields: selectedFields,
                            acknowledgeInactive: f.has('inactive'),
                            ...(target
                              ? { targetVersion: target.version, targetId: target._id }
                              : {}),
                            ...(lat !== '' && lng !== ''
                              ? { coordinates: [Number(lng), Number(lat)] }
                              : {}),
                            team: team
                              .map((p, i) => ({
                                email: p.email,
                                subrole: i === 0 ? 'administrator' : f.get('role' + i),
                              }))
                              .filter((p) => p.subrole !== 'omit'),
                          }),
                        );
                      }}
                    >
                      <fieldset disabled={action.busy}>
                        <legend>Datos y permisos aprobados</legend>
                        <div className="registration-table">
                          <table>
                            <thead>
                              <tr>
                                <th>Campo</th>
                                <th>Ficha actual</th>
                                <th>Propuesta</th>
                                <th>Incorporar</th>
                              </tr>
                            </thead>
                            <tbody>
                              {Object.entries(fields).map(([k, label]) => (
                                <tr key={k}>
                                  <th>{label}</th>
                                  <td>{target?.[k] || 'Sin información'}</td>
                                  <td>{row.church[k] || 'Sin información'}</td>
                                  <td>
                                    {row.identityReview.status === 'new_church_confirmed' ? (
                                      'Sí'
                                    ) : (
                                      <label>
                                        <input
                                          name="fields"
                                          type="checkbox"
                                          value={k}
                                          aria-label={'Incorporar ' + label}
                                        />
                                        <span className="sr-only">Incorporar {label}</span>
                                      </label>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <p>
                          Las redes sociales propuestas se conservan en la solicitud para
                          incorporarlas desde el editor institucional, sin inferir el tipo de red.
                          Cambiar datos de una ficha existente la devuelve a borrador.
                        </p>
                        <div className="registration-columns">
                          <label>
                            Latitud confirmada
                            <input
                              name="lat"
                              type="number"
                              step="any"
                              min={-90}
                              max={90}
                              required={row.identityReview.status === 'new_church_confirmed'}
                            />
                          </label>
                          <label>
                            Longitud confirmada
                            <input
                              name="lng"
                              type="number"
                              step="any"
                              min={-180}
                              max={180}
                              required={row.identityReview.status === 'new_church_confirmed'}
                            />
                          </label>
                        </div>
                        <p>
                          Obligatorias para una iglesia nueva o al cambiar dirección, comuna o
                          ciudad. No introduzcas coordenadas aproximadas sin revisar.
                        </p>
                        {target && !target.active && (
                          <label className="registration-check">
                            <input type="checkbox" name="inactive" required />
                            <span>
                              Revisé el motivo de inactividad y autorizo la vinculación. La iglesia
                              continuará inactiva.
                            </span>
                          </label>
                        )}
                        <h4>Equipo autorizado</h4>
                        {team.map((p, i) => (
                          <label key={p.email}>
                            {p.email}
                            {i === 0 ? (
                              <strong>Administración de iglesia (solicitante)</strong>
                            ) : (
                              <select name={'role' + i} defaultValue={p.proposedSubrole}>
                                <option value="omit">No invitar</option>
                                {Object.entries(functions).map(([k, v]) => (
                                  <option value={k} key={k}>
                                    {v}
                                  </option>
                                ))}
                              </select>
                            )}
                          </label>
                        ))}
                        <label>
                          Evidencia y fundamento de autorización
                          <textarea name="reason" required maxLength={2000} />
                        </label>
                        <label className="registration-check">
                          <input type="checkbox" required />
                          <span>
                            Comprobé la autorización institucional y confirmo este destino y estas
                            funciones.
                          </span>
                        </label>
                        <button className="primary">Aprobar inscripción</button>
                      </fieldset>
                    </form>
                  </section>
                )}
              </div>
              <div
                id="registration-panel-team"
                role="tabpanel"
                aria-labelledby="registration-tab-team"
                hidden={tab !== 'team'}
              >
                {row.status !== 'approved' && (
                  <div className="registration-help">
                    <strong>Las invitaciones se habilitan al aprobar.</strong>
                    <p>
                      Antes puedes comunicarte con la persona solicitante para aclarar los
                      antecedentes.
                    </p>
                  </div>
                )}{' '}
                {row.status === 'approved' && !row.anonymizedAt && (
                  <section>
                    <h3>Equipo aprobado</h3>
                    <p>
                      Los correos de representantes pueden seguir pendientes hasta que cada persona
                      acepte o rechace su invitación. La aprobación no confirma esos correos ni
                      activa permisos. Puedes renovar o revocar una invitación pendiente.
                    </p>
                    <p>
                      Ficha vinculada: {row.approval?.churchId}. Abre Administración para continuar
                      su edición; conserva el proceso de publicación.
                    </p>
                    <a href="#/administracion">Abrir administración de iglesias</a>
                    {row.representatives.map((p) => (
                      <div className="registration-person" key={p._id}>
                        <strong>{p.email}</strong>
                        <p>
                          {functions[p.approvedSubrole] || 'Sin autorización'} ·{' '}
                          {invitationLabels[p.invitationStatus] || p.invitationStatus} · correo{' '}
                          {p.confirmationStatus === 'confirmed' ? 'confirmado' : 'pendiente'} ·
                          entrega {deliveries[p.delivery] || 'Sin envío'}
                        </p>
                        {p.approvedSubrole &&
                          !p.noContact &&
                          !row.noContact &&
                          ['ready', 'pending', 'not_sent'].includes(p.invitationStatus) && (
                            <button
                              className="secondary"
                              disabled={action.busy}
                              onClick={() =>
                                action.run(() => mutate('/invite', { participant: p._id }))
                              }
                            >
                              Enviar / renovar invitación
                            </button>
                          )}
                        {p.invitationStatus === 'pending' && (
                          <button
                            className="secondary"
                            disabled={action.busy}
                            onClick={() =>
                              action.run(() => mutate('/revoke', { participant: p._id }))
                            }
                          >
                            Revocar invitación pendiente
                          </button>
                        )}
                      </div>
                    ))}
                  </section>
                )}
                {!row.noContact && !row.anonymizedAt && (
                  <section>
                    <h3>Enviar el seguimiento</h3>
                    <p>
                      Envía un enlace privado para consultar el mensaje visible y responder. Entrega
                      anterior: {deliveries[row.confirmation?.delivery] || 'Sin envío'}.
                    </p>
                    <button
                      className="secondary"
                      disabled={action.busy}
                      onClick={() => action.run(() => mutate('/notify', {}))}
                    >
                      Enviar seguimiento al solicitante
                    </button>
                  </section>
                )}
              </div>
              <div
                id="registration-panel-history"
                role="tabpanel"
                aria-labelledby="registration-tab-history"
                hidden={tab !== 'history'}
              >
                <details className="registration-disclosure">
                  <summary>Datos de referencia</summary>
                  <dl>
                    <dt>Referencia pública</dt>
                    <dd>{row.reference}</dd>
                    <dt>Identificador interno</dt>
                    <dd>{row._id}</dd>
                    <dt>Fuente</dt>
                    <dd>{row.source}</dd>
                    <dt>Revisión de conservación</dt>
                    <dd>
                      {row.retention?.reviewAt
                        ? new Date(row.retention.reviewAt).toLocaleDateString()
                        : 'Por establecer'}
                    </dd>
                  </dl>
                </details>
                <section>
                  <h3>Privacidad</h3>
                  {row.privacyRequests.length === 0 ? (
                    <p>Sin peticiones.</p>
                  ) : (
                    row.privacyRequests.map((p) => (
                      <div key={p._id}>
                        <p>
                          {privacyLabels[p.kind] || p.kind} ·{' '}
                          {new Date(p.requestedAt).toLocaleString()} · {p.reason}
                        </p>
                        {p.resolvedAt ? (
                          <p>{p.resolution}</p>
                        ) : (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const f = new FormData(e.currentTarget);
                              action.run(() =>
                                mutate('/privacy', {
                                  privacyId: p._id,
                                  resolution: f.get('resolution'),
                                  anonymize: f.has('anonymize'),
                                }),
                              );
                            }}
                          >
                            <label>
                              Resolución comunicable
                              <textarea name="resolution" required maxLength={2000} />
                            </label>
                            {p.kind === 'delete' && (
                              <label className="registration-check">
                                <input name="anonymize" type="checkbox" />
                                <span>
                                  Anonimizar los datos personales de esta solicitud. Es
                                  irreversible; conserva la iglesia y las cuentas.
                                </span>
                              </label>
                            )}
                            <button className="secondary" disabled={action.busy}>
                              Registrar atención
                            </button>
                          </form>
                        )}
                      </div>
                    ))
                  )}
                </section>
                <details>
                  <summary>Procedencia y consentimiento</summary>
                  <ul>
                    {row.provenance.map((p, i) => (
                      <li key={i}>
                        {p.field} · {p.source} · {new Date(p.at).toLocaleString()}
                      </li>
                    ))}
                  </ul>
                  <ul>
                    {row.consents.map((c, i) => (
                      <li key={i}>
                        {c.purpose} · texto v{c.textVersion} ·{' '}
                        {new Date(c.acceptedAt).toLocaleString()}
                      </li>
                    ))}
                  </ul>
                </details>
                <details>
                  <summary>Historial (últimos 200 eventos)</summary>
                  <ul>
                    {[...events, ...row.history].map((h, i) => (
                      <li key={h._id || i}>
                        {new Date(h.at).toLocaleString()} · {h.action} ·{' '}
                        {h.from && statuses[h.from]} → {h.to && statuses[h.to]}
                        <p>{h.reason}</p>
                        <p>{h.publicMessage}</p>
                      </li>
                    ))}
                  </ul>
                </details>
              </div>
            </article>
          )}
        </div>
      </div>
    </main>
  );
}
