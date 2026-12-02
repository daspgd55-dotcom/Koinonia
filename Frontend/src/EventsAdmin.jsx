import LocationInput from './LocationInput';
import EventDateFields from './EventDateFields';
import AudienceTags, { focusPending } from './AudienceTags';
import Loading from './Loading';
import ActionFeedback from './ActionFeedback';
import { CollaborationManager } from './Collaborations';
import { EventCounts } from './EventParticipation';
import React, { useEffect, useRef, useState } from 'react';
import { api } from './api';
import ChurchAdminNav from './ChurchAdminNav';
import useUnsavedChanges from './useUnsavedChanges';
import ImageCropper from './ImageCropper';
import Photos, { imagePosition } from './Photos';
import { frames, frameStyle } from './mediaFrames';
import {
  categories,
  publications,
  states,
  modalities,
  participations,
  emptyEvent,
  editEvent,
  eventPayload,
  pendingEvent,
  dateLabel,
} from './eventForm';
const pendingTargets = {
  'Nombre del evento': 'title',
  Descripción: 'description',
  'Fecha y hora de inicio': 'startsAt',
  'Término posterior al inicio': 'endsAt',
  Dirección: 'address',
  Comuna: 'commune',
  'Enlace de acceso válido': 'onlineUrl',
  'Enlace o instrucciones de inscripción': 'registrationUrl',
  'Condiciones de la invitación': 'participationConditions',
  'Comunidad organizadora publicada': 'communityId',
};
const compact = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== ''));
export default function EventsAdmin({ token, church, onSelect }) {
  const [parent, setParent] = useState(church),
    [groups, setGroups] = useState([]),
    [rows, setRows] = useState(null),
    [loading, setLoading] = useState(true),
    [query, setQuery] = useState({
      q: '',
      category: '',
      publicationStatus: '',
      eventStatus: '',
      view: 'all',
      dateFrom: '',
      dateTo: '',
    }),
    [filter, setFilter] = useState(query),
    [page, setPage] = useState(1),
    [refresh, setRefresh] = useState(0),
    [selected, setSelected] = useState(null),
    [draft, setDraft] = useState(null),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [conflict, setConflict] = useState(false),
    [preview, setPreview] = useState(false),
    [cancel, setCancel] = useState(false),
    [reason, setReason] = useState(''),
    [file, setFile] = useState(null),
    [frame, setFrame] = useState('wide');
  const picker = useRef(null),
    title = useRef(null),
    unsaved = dirty || !!file || !!reason;
  useUnsavedChanges(unsaved);
  const [referenceRefresh, setReferenceRefresh] = useState(0),
    [referencesLoading, setReferencesLoading] = useState(true),
    [referenceError, setReferenceError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    api(
      '/events/manage?' +
        new URLSearchParams({ ...compact(filter), churchId: church._id, page, limit: 12 }),
      { token, signal: controller.signal },
    )
      .then((list) => {
        if (!controller.signal.aborted) setRows(list);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setRows(null);
          setError(e.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [token, church._id, page, filter, refresh]);
  useEffect(() => {
    const controller = new AbortController(),
      options = { token, signal: controller.signal };
    setReferencesLoading(true);
    setReferenceError('');
    async function communities() {
      const all = [];
      let n = 1,
        result;
      do {
        if (controller.signal.aborted) return [];
        result = await api(
          '/communities/manage?' +
            new URLSearchParams({ churchId: church._id, page: n++, limit: 100 }),
          options,
        );
        all.push(...result.data);
      } while (n <= result.pagination.pages);
      return all;
    }
    Promise.all([api('/churches/manage/' + church._id, options), communities()])
      .then(([c, all]) => {
        if (!controller.signal.aborted) {
          setParent(c.data);
          setGroups(all);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setReferenceError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setReferencesLoading(false);
      });
    return () => controller.abort();
  }, [token, church._id, referenceRefresh]);

  useEffect(() => {
    if (draft) title.current?.focus();
  }, [!!draft]);
  function report(e) {
    if (e.details?.length)
      console.error('Detalles técnicos de validación:', e.code || e.status, e.details);
    setError(e.message);
    if (e.code === 'STALE_VERSION') setConflict(true);
  }
  function adopt(e) {
    setSelected(e);
    setDraft(editEvent(e));
    setDirty(false);
    setConflict(false);
    setFile(null);
    setReason('');
    setCancel(false);
  }
  function change(key, value) {
    setDraft((d) => ({ ...d, [key]: value }));
    setDirty(true);
    setMessage('');
  }
  function leave(fn) {
    if (busy) return;
    if (unsaved && !window.confirm('Hay cambios sin guardar. ¿Descartarlos?')) return;
    setDirty(false);
    setFile(null);
    setReason('');
    setError('');
    setMessage('');
    setPreview(false);
    fn();
  }
  async function open(e) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      adopt((await api('/events/manage/' + e._id, { token })).data);
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  async function save(e) {
    e.preventDefault();
    if (
      [draft.startsAt, draft.endsAt].some((v) => v && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v))
    ) {
      setError('Completa fecha y hora para cada momento indicado.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const body = eventPayload(draft, selected),
        r = await api(selected?._id ? '/events/' + selected._id : '/events', {
          token,
          method: selected?._id ? 'PATCH' : 'POST',
          body: selected?._id ? body : { ...body, churchId: church._id },
          headers: selected?._id ? { 'If-Match': '"' + selected.version + '"' } : {},
        });
      const pending = file;
      adopt(r.data);
      setFile(pending);
      setMessage('Evento guardado.');
      setRefresh((n) => n + 1);
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  async function action(kind, value) {
    const cancelling = kind === 'status' && value === 'cancelled';
    if (
      cancelling &&
      !window.confirm(
        '¿Cancelar este evento? El motivo será público y el evento conservará su estado de publicación.',
      )
    )
      return;
    if (
      value === 'archived' &&
      !window.confirm('¿Archivar este evento y retirarlo de la presentación pública?')
    )
      return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const body =
        kind === 'publication'
          ? { publicationStatus: value }
          : { eventStatus: value, ...(cancelling ? { cancellationReason: reason.trim() } : {}) };
      adopt(
        (
          await api('/events/' + selected._id + '/' + kind, {
            token,
            method: 'PATCH',
            headers: { 'If-Match': '"' + selected.version + '"' },
            body,
          })
        ).data,
      );
      setMessage(
        cancelling
          ? 'Evento cancelado. El motivo queda visible si el evento está publicado.'
          : 'Estado del evento actualizado.',
      );
      setRefresh((n) => n + 1);
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  function pick(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 5 * 1024 * 1024) {
      setError('Elige una foto JPEG, PNG o WebP de hasta 5 MB.');
      return;
    }
    setFile(f);
    setError('');
  }
  async function upload(blob) {
    setBusy(true);
    setError('');
    try {
      const r = await api('/events/' + selected._id + '/cover?frame=' + frame, {
        token,
        method: 'POST',
        raw: true,
        body: blob,
        headers: { 'Content-Type': blob.type, 'If-Match': '"' + selected.version + '"' },
      });
      setSelected(r.data);
      setDraft((d) => ({ ...d, cover: r.data.cover }));
      setFile(null);
      setMessage('Portada guardada. Conservamos los otros cambios del formulario.');
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  const missing = draft ? pendingEvent(draft, parent, groups, selected) : [];
  const field = (key, label, props = {}) => (
    <label>
      {label}
      <input
        id={'event-' + key}
        {...props}
        value={draft[key] || ''}
        onChange={(e) => change(key, e.target.value)}
      />
    </label>
  );
  const area = (key, label) => (
    <label>
      {label}
      <textarea
        id={'event-' + key}
        aria-label={label}
        rows={3}
        maxLength={10000}
        value={draft[key]}
        onChange={(e) => change(key, e.target.value)}
      />
    </label>
  );
  const select = (key, label, options) => (
    <label>
      {label}
      <select
        id={'event-' + key}
        aria-label={label}
        value={draft[key]}
        onChange={(e) => change(key, e.target.value)}
      >
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <>
      <ChurchAdminNav
        permissions={parent.permissions}
        title={parent.identification.name}
        meta={
          (parent.metadata.dataStatus === 'verified'
            ? 'Verificada'
            : parent.metadata.dataStatus === 'published'
              ? 'Publicada'
              : 'Borrador') +
          ' · ' +
          (parent.active ? 'Activa' : 'Inactiva')
        }
        active="events"
        busy={busy}
        onSelect={(a) =>
          leave(() => (a === 'events' ? (setDraft(null), setRefresh((n) => n + 1)) : onSelect(a)))
        }
      />
      <a className="church-collaboration-link" href="#/colaboraciones">
        Invitaciones de colaboración
      </a>
      {error && (
        <div role="alert" className="notice error">
          {error}
        </div>
      )}
      {message && (
        <p role="status" className="notice">
          {message}
        </p>
      )}
      <div className="manage-buttons">
        <button
          type="button"
          className="text-button"
          disabled={referencesLoading || busy}
          onClick={() => setReferenceRefresh((n) => n + 1)}
        >
          {referencesLoading ? 'Actualizando organizadores…' : 'Actualizar iglesia y organizadores'}
        </button>
      </div>
      {referenceError && (
        <p role="alert" className="notice error">
          No pudimos actualizar la iglesia y sus organizadores: {referenceError}. Usa el botón de
          actualizar para reintentar; tus cambios se conservan.
        </p>
      )}
      {!draft ? (
        <>
          <div className="manage-buttons">
            <button
              className="primary"
              disabled={busy || loading || !rows || referencesLoading || !!referenceError}
              onClick={() => {
                setSelected(null);
                setDraft(emptyEvent());
                setError('');
                setMessage('');
                setConflict(false);
              }}
            >
              Crear evento
            </button>
          </div>
          <form
            className="linked-filters"
            onSubmit={(e) => {
              e.preventDefault();
              setError('');
              setPage(1);
              setFilter({ ...query });
            }}
          >
            <label>
              Buscar evento
              <input
                maxLength={200}
                value={query.q}
                onChange={(e) => setQuery({ ...query, q: e.target.value })}
              />
            </label>
            {[
              ['category', 'Categoría', categories],
              ['publicationStatus', 'Publicación', publications],
              ['eventStatus', 'Situación', { scheduled: 'Programado', cancelled: 'Cancelado' }],
              ['view', 'Fechas', { all: 'Todas', upcoming: 'Próximos', past: 'Pasados' }],
            ].map(([key, label, options]) => (
              <label key={key}>
                {label}
                <select
                  aria-label={label}
                  value={query[key]}
                  onChange={(e) => setQuery({ ...query, [key]: e.target.value })}
                >
                  {key !== 'view' && <option value="">Todos</option>}
                  {Object.entries(options).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            {[
              ['dateFrom', 'Desde'],
              ['dateTo', 'Hasta'],
            ].map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  type="date"
                  value={query[key]}
                  onChange={(e) => setQuery({ ...query, [key]: e.target.value })}
                />
              </label>
            ))}
            <button className="secondary">Aplicar filtros</button>
          </form>
          {loading ? (
            <Loading label="Cargando eventos…" />
          ) : !rows ? (
            <button onClick={() => setRefresh((n) => n + 1)}>Reintentar eventos</button>
          ) : (
            <>
              <div className="linked-grid">
                {rows.data.map((e) => (
                  <article className="question-card" key={e._id}>
                    <p>
                      {publications[e.publicationStatus]} ·{' '}
                      {states[e.displayStatus || e.eventStatus]}
                    </p>
                    <h3>{e.title}</h3>
                    <p>{dateLabel(e.startsAt)}</p>
                    <p>
                      {e.communityId
                        ? groups.find((g) => g._id === e.communityId)?.name ||
                          'Comunidad no disponible'
                        : parent.identification.name}
                    </p>
                    <button
                      className="secondary"
                      disabled={busy}
                      aria-label={'Administrar ' + e.title}
                      onClick={() => open(e)}
                    >
                      Administrar
                    </button>
                  </article>
                ))}
              </div>
              {!rows.data.length && (
                <p>No hay eventos que coincidan. Crea uno o ajusta los filtros.</p>
              )}
              <div className="pagination">
                <button disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
                  Anterior
                </button>
                <span>
                  Página {page} de {Math.max(1, rows.pagination.pages)}
                </span>
                <button
                  disabled={page >= rows.pagination.pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Siguiente
                </button>
              </div>
            </>
          )}
        </>
      ) : (
        <>
          <button
            className="text-button"
            disabled={busy}
            onClick={() =>
              leave(() => {
                setDraft(null);
                setRefresh((n) => n + 1);
              })
            }
          >
            ← Volver a eventos
          </button>
          <h2 className="admin-element-heading" ref={title} tabIndex={-1}>
            {selected?.title || 'Nuevo evento'}
          </h2>
          <p>
            Publicación: <strong>{publications[selected?.publicationStatus || 'draft']}</strong> ·
            Situación:{' '}
            <strong>
              {states[selected?.displayStatus || selected?.eventStatus || 'scheduled']}
            </strong>
          </p>
          {selected?.eventStatus === 'cancelled' && (
            <p className="notice">Motivo público: {selected.cancellationReason}</p>
          )}
          {conflict && (
            <p className="notice">
              El evento cambió en otra sesión. Tus respuestas siguen aquí; copia lo que quieras
              conservar antes de{' '}
              <button disabled={busy} onClick={() => leave(() => open(selected))}>
                Recargar versión actual
              </button>
              .
            </p>
          )}
          <button className="secondary" onClick={() => setPreview((p) => !p)}>
            {preview ? 'Cerrar vista previa' : 'Vista previa del evento'}
          </button>
          {preview && (
            <EventPreview draft={draft} selected={selected} church={parent} groups={groups} />
          )}
          <div hidden={preview} className="preview-editor-content">
            <form className="linked-form event-form" onSubmit={save}>
              <fieldset className="manage-editor question-card" disabled={busy}>
                <h3>Información principal</h3>
                {field('title', 'Nombre del evento', { required: true, maxLength: 200 })}
                {select('category', 'Categoría del evento', categories)}
                <label>
                  Organizador del evento
                  <select
                    id="event-communityId"
                    aria-label="Organizador"
                    value={draft.communityId || ''}
                    onChange={(e) => change('communityId', e.target.value)}
                  >
                    <option value="">Iglesia · {parent.identification.name}</option>
                    {draft.communityId && !groups.some((g) => g._id === draft.communityId) && (
                      <option value={draft.communityId}>Organizador no disponible</option>
                    )}
                    {groups
                      .filter((g) => g.status !== 'archived' || g._id === draft.communityId)
                      .map((g) => (
                        <option key={g._id} value={g._id}>
                          {g.name} · Comunidad vinculada ·{' '}
                          {
                            { draft: 'Borrador', published: 'Publicada', archived: 'Archivada' }[
                              g.status
                            ]
                          }
                        </option>
                      ))}
                  </select>
                </label>
                <small>
                  Elige si este evento lo organiza directamente la iglesia o una de sus comunidades
                  vinculadas.
                </small>
                {area('description', 'Descripción del evento')}
                <AudienceTags value={draft.audience} onChange={(v) => change('audience', v)} />
                <details open>
                  <summary>Fecha y lugar</summary>
                  <EventDateFields key={selected?._id || 'new'} draft={draft} onChange={change} />
                  {select('modality', 'Modalidad', modalities)}
                  {draft.modality !== 'online' && (
                    <>
                      {field('venue', 'Nombre del lugar', { maxLength: 200 })}
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => {
                          const l = parent.location || {};
                          change(
                            'location',
                            Object.fromEntries(
                              ['address', 'commune', 'city', 'region', 'countryCode', 'coordinates']
                                .filter((k) => l[k] !== undefined)
                                .map((k) => [k, structuredClone(l[k])]),
                            ),
                          );
                        }}
                      >
                        Usar dirección de la iglesia
                      </button>
                      <p>
                        Se copia al evento; los cambios posteriores de la iglesia no modificarán
                        este lugar.
                      </p>
                      {[
                        ['address', 'Dirección del evento'],
                        ['commune', 'Comuna del evento'],
                        ['city', 'Ciudad'],
                        ['region', 'Región'],
                      ].map(([key, label]) => (
                        <label key={key}>
                          {label}
                          <LocationInput field={key} aria-label={label}
                            id={'event-' + key}
                            maxLength={200}
                            value={draft.location?.[key] || ''}
                            onValue={value => {
                              const l = { ...draft.location, [key]: value };
                              delete l.coordinates;
                              change('location', l);
                            }}
                          />
                        </label>
                      ))}
                    </>
                  )}
                  {draft.modality !== 'in_person' &&
                    field('onlineUrl', 'Enlace de acceso', { type: 'url', maxLength: 2000 })}
                </details>
                <details>
                  <summary>Participación y contacto</summary>
                  <label className="check-option">
                    <input
                      type="checkbox"
                      checked={draft.openCollaboration}
                      onChange={(e) => change('openCollaboration', e.target.checked)}
                    />
                    Invitación abierta a otras iglesias
                  </label>
                  <p>
                    Expresa que aceptas propuestas; no confirma la participación de ninguna iglesia.
                  </p>
                  {select('participation', 'Tipo de participación', participations)}
                  {area('participationConditions', 'Condiciones de participación')}
                  {draft.participation === 'registration' && (
                    <>
                      {field('registrationUrl', 'Enlace de inscripción', {
                        type: 'url',
                        maxLength: 2000,
                      })}
                      {area('registrationInstructions', 'Instrucciones de inscripción')}
                    </>
                  )}
                  {[
                    ['website', 'Sitio web'],
                    ['instagram', 'Instagram'],
                    ['facebook', 'Facebook'],
                    ['youtube', 'YouTube'],
                    ['email', 'Correo oficial'],
                    ['phone', 'Teléfono oficial'],
                  ].map(([key, label]) => (
                    <React.Fragment key={key}>
                      <label>
                        {label}
                        <input
                          type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'url'}
                          maxLength={key === 'phone' ? 40 : 2000}
                          value={draft.contact[key] || ''}
                          onChange={(e) =>
                            change('contact', { ...draft.contact, [key]: e.target.value })
                          }
                        />
                      </label>
                      {['email', 'phone'].includes(key) && (
                        <label className="check-option">
                          <input
                            type="checkbox"
                            checked={!!draft.privateFields[key]}
                            onChange={(e) =>
                              change('privateFields', {
                                ...draft.privateFields,
                                [key]: e.target.checked,
                              })
                            }
                          />
                          Ocultar {label.toLowerCase()} del perfil público
                        </label>
                      )}
                    </React.Fragment>
                  ))}
                </details>
                <details>
                  <summary>Imagen de portada</summary>
                  <label>
                    Marco de la nueva portada
                    <select value={frame} onChange={(e) => setFrame(e.target.value)}>
                      {Object.entries(frames).map(([k, f]) => (
                        <option key={k} value={k}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <input
                    hidden
                    ref={picker}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={pick}
                  />
                  <button
                    type="button"
                    className="secondary"
                    disabled={!selected?._id || conflict}
                    onClick={() => picker.current.click()}
                  >
                    Subir portada
                  </button>
                  {!selected?._id && (
                    <p>Guarda el borrador para subir una imagen. No hace falta publicar.</p>
                  )}
                  {file && (
                    <ImageCropper
                      key={frame}
                      file={file}
                      frame={frame}
                      busy={busy}
                      onApply={upload}
                      onCancel={() => setFile(null)}
                    />
                  )}
                  <ActionFeedback error={error} />
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => change('cover', { url: '', source: '', frame })}
                  >
                    Añadir portada por enlace
                  </button>
                  {draft.cover && (
                    <>
                      {/^https?:\/\//i.test(draft.cover.url) && (
                        <img
                          className="media-frame"
                          src={draft.cover.url}
                          alt="Encuadre de portada"
                          style={{ ...frameStyle(draft.cover), ...imagePosition(draft.cover) }}
                        />
                      )}
                      {[
                        ['url', 'URL de portada'],
                        ['title', 'Título de portada'],
                        ['source', 'Fuente o autorización de portada'],
                      ].map(([key, label]) => (
                        <label key={key}>
                          {label}
                          <input
                            type={key === 'url' ? 'url' : 'text'}
                            maxLength={key === 'url' ? 2000 : 200}
                            value={draft.cover[key] || ''}
                            onChange={(e) =>
                              change('cover', { ...draft.cover, [key]: e.target.value })
                            }
                          />
                        </label>
                      ))}
                      <label>
                        Marco de portada
                        <select
                          value={draft.cover.frame || 'wide'}
                          onChange={(e) =>
                            change('cover', { ...draft.cover, frame: e.target.value })
                          }
                        >
                          {Object.entries(frames).map(([k, f]) => (
                            <option key={k} value={k}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      {[
                        ['focalX', 'Posición horizontal'],
                        ['focalY', 'Posición vertical'],
                      ].map(([key, label]) => (
                        <label key={key}>
                          {label}
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={draft.cover[key] ?? 50}
                            onChange={(e) =>
                              change('cover', { ...draft.cover, [key]: Number(e.target.value) })
                            }
                          />
                        </label>
                      ))}
                      <button
                        type="button"
                        className="danger"
                        onClick={() => change('cover', null)}
                      >
                        Quitar portada
                      </button>
                      <p>Se retira al guardar. El archivo remoto se conserva.</p>
                    </>
                  )}
                </details>
                <div className="admin-form-save">
                  <button className="primary" disabled={busy || conflict}>
                    {busy ? <Loading inline label="Guardando…" /> : 'Guardar evento'}
                  </button>
                  <a
                    href="#event-publication"
                    onClick={(e) => {
                      e.preventDefault();
                      document
                        .getElementById('event-publication')
                        ?.scrollIntoView({ block: 'center' });
                    }}
                  >
                    Revisar publicación
                  </a>
                </div>
                <ActionFeedback error={error} />
              </fieldset>
            </form>
            <section
              id="event-publication"
              className="question-card admin-publish-panel"
              aria-label="Publicación del evento"
            >
              <h3>Publicación</h3>
              {missing.length > 0 ? (
                <>
                  <p>Antes de publicar, completa:</p>
                  <ul>
                    {missing.map((m) => (
                      <li key={m}>
                        {pendingTargets[m] ? (
                          <button
                            type="button"
                            className="text-button"
                            onClick={() => focusPending('event-' + pendingTargets[m])}
                          >
                            {m} →
                          </button>
                        ) : (
                          m
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>Datos esenciales completos.</p>
              )}
              {dirty || file ? (
                <p>
                  Guarda los cambios y termina de preparar la portada antes de cambiar el estado.
                </p>
              ) : null}
              {!selected?._id ? (
                <p>Guarda primero el borrador.</p>
              ) : (
                <div className="manage-buttons">
                  {Object.keys(publications)
                    .filter((k) => k !== selected.publicationStatus)
                    .map((k) => (
                      <button
                        key={k}
                        className={k === 'published' ? 'primary' : 'secondary'}
                        disabled={
                          busy ||
                          dirty ||
                          !!file ||
                          conflict ||
                          loading ||
                          !rows ||
                          (k === 'published' && missing.length > 0)
                        }
                        onClick={() => action('publication', k)}
                      >
                        {k === 'published'
                          ? 'Publicar evento'
                          : k === 'archived'
                            ? 'Archivar evento'
                            : 'Volver a borrador'}
                      </button>
                    ))}
                </div>
              )}
              <ActionFeedback error={error} />
            </section>
            {selected?._id && (
              <CollaborationManager
                event={selected}
                token={token}
                disabled={busy || dirty || !!file || conflict}
                onVersion={(version) => setSelected((e) => ({ ...e, version }))}
                onConflict={report}
              />
            )}
            {selected?._id && <EventCounts key={selected._id} id={selected._id} token={token} />}
            {selected?._id && (
              <section className="question-card">
                <h3>Situación del evento</h3>
                {selected.eventStatus === 'cancelled' ? (
                  <button
                    className="secondary"
                    disabled={busy || dirty || !!file || conflict}
                    onClick={() => action('status', 'scheduled')}
                  >
                    Volver a programado
                  </button>
                ) : (
                  <>
                    <button
                      className="danger"
                      disabled={busy || dirty || !!file || conflict}
                      onClick={() => setCancel((v) => !v)}
                    >
                      Cancelar evento
                    </button>
                    {cancel && (
                      <div className="notice">
                        <label>
                          Motivo público de cancelación
                          <textarea
                            aria-label="Motivo público de cancelación"
                            minLength={5}
                            maxLength={1000}
                            value={reason}
                            disabled={busy}
                            onChange={(e) => setReason(e.target.value)}
                          />
                        </label>
                        <button
                          className="danger"
                          disabled={busy || dirty || !!file || conflict || reason.trim().length < 5}
                          onClick={() => action('status', 'cancelled')}
                        >
                          Confirmar cancelación
                        </button>
                        <button
                          className="text-button"
                          disabled={busy}
                          onClick={() => {
                            setCancel(false);
                            setReason('');
                          }}
                        >
                          Volver sin cancelar
                        </button>
                      </div>
                    )}
                  </>
                )}
                <ActionFeedback error={error} />
              </section>
            )}
          </div>
        </>
      )}
    </>
  );
}
function EventPreview({ draft: d, selected, church, groups }) {
  const date = (value) => (value ? dateLabel(value + '-03:00') : '');
  return (
    <section className="preview-panel" aria-label="Vista previa del evento">
      <p className="notice">Vista previa privada de los cambios actuales; no publica el evento.</p>
      <h2>{d.title || 'Nombre del evento'}</h2>
      <p>
        {categories[d.category]} · {modalities[d.modality]}
      </p>
      <p>
        Organiza:{' '}
        {d.communityId
          ? groups.find((g) => g._id === d.communityId)?.name || 'Comunidad no disponible'
          : church.identification.name}
      </p>
      {selected?.eventStatus === 'cancelled' && (
        <p className="notice">Cancelado: {selected.cancellationReason}</p>
      )}
      {d.startsAt && (
        <p>
          {date(d.startsAt)}
          {d.endsAt ? ' — ' + date(d.endsAt) : ''}
        </p>
      )}
      {d.cover && /^https?:\/\//i.test(d.cover.url) && (
        <Photos media={[{ ...d.cover, type: 'image' }]} />
      )}
      <p className="preserve-lines">{d.description}</p>
      {d.modality !== 'online' && (
        <p>{[d.venue, d.location?.address, d.location?.commune].filter(Boolean).join(' · ')}</p>
      )}
      {d.modality !== 'in_person' && /^https?:\/\//i.test(d.onlineUrl) && (
        <p>Acceso en línea: {d.onlineUrl}</p>
      )}
      <p>{d.audience.filter(Boolean).join(' · ')}</p>
      <p>{participations[d.participation]}</p>
      {d.participationConditions && <p>{d.participationConditions}</p>}
      {d.participation === 'registration' && (
        <>
          <p>{d.registrationInstructions}</p>
          <p>{d.registrationUrl}</p>
        </>
      )}
      {Object.entries(d.contact)
        .filter(([k, v]) => v && !d.privateFields[k])
        .map(([k, v]) => (
          <p key={k}>{v}</p>
        ))}
    </section>
  );
}
