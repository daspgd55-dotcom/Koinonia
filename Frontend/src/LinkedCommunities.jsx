import LocationInput from './LocationInput';
import ResourceVideo from './ResourceVideo';
import CommunityContact from './CommunityContact';
import { linkedSections, sectionOf } from './mediaPlacement';
import Meetings from './MeetingsEditor';
import MeetingSummary from './MeetingSummary';
import AudienceTags, { focusPending } from './AudienceTags';
import Loading from './Loading';
import ActionFeedback from './ActionFeedback';
import useUnsavedChanges from './useUnsavedChanges';
import ChurchAdminNav from './ChurchAdminNav';
import React, { useEffect, useRef, useState } from 'react';
import { api } from './api';
import MediaEditor from './MediaEditor';
import ImageCropper from './ImageCropper';
import Photos from './Photos';
import { frames } from './mediaFrames';
import { communityTypes as types } from './linkedCommunityCatalog';
const statuses = { draft: 'Borrador', published: 'Publicada', archived: 'Archivada' };
const blank = () => ({
  displayOrder: 1000,
  name: '',
  type: 'youth',
  description: '',
  audience: [],
  leaders: [],
  contact: {},
  privateFields: { email: false, phone: false },
  location: { mode: 'none' },
  schedules: { mode: 'none' },
  media: [],
});
const editable = (c) =>
  Object.fromEntries(Object.keys(blank()).map((k) => [k, structuredClone(c[k] ?? blank()[k])]));
const nonempty = (obj) =>
  Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== '' && v !== undefined));
export default function LinkedCommunities({ token, church, onBack, onEvents, initialCommunityId }) {
  const [parent, setParent] = useState(church),
    [rows, setRows] = useState(null),
    [query, setQuery] = useState({ q: '', type: '', status: '' }),
    [filter, setFilter] = useState(query),
    [page, setPage] = useState(1),
    [revision, setRevision] = useState(0),
    [selected, setSelected] = useState(null),
    [draft, setDraft] = useState(null),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [preview, setPreview] = useState(false),
    [file, setFile] = useState(null),
    [frame, setFrame] = useState('landscape'),
    [category, setCategory] = useState('facilities'),
    [conflict, setConflict] = useState(false);
  const input = useRef(null),
    heading = useRef(null),
    initialOpened = useRef(false),
    unsaved = dirty || !!file;
  const reason = !parent.active
    ? 'La iglesia está inactiva. Un administrador debe restaurarla.'
    : !parent.metadata?.firstPublishedByAdminAt
      ? 'La iglesia necesita su primera publicación autorizada por un administrador.'
      : !['published', 'verified'].includes(parent.metadata?.dataStatus)
        ? 'Publica primero la ficha de la iglesia para publicar esta comunidad.'
        : '';
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({
      ...nonempty(filter),
      churchId: church._id,
      page,
      limit: 12,
    });
    Promise.all([
      api('/communities/manage?' + params, { token }),
      api('/churches/manage/' + church._id, { token }),
    ])
      .then(async ([r, c]) => {
        if (c.data.meetings?.some((m) => !m.id))
          c = await api('/churches/' + church._id + '/meeting-identifiers', {
            token,
            method: 'POST',
            headers: { 'If-Match': '"' + c.data.metadata.version + '"' },
          });
        if (alive) {
          setRows(r);
          setParent(c.data);
        }
      })
      .catch((e) => {
        if (alive) {
          setRows(null);
          setError(e.message);
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [token, church._id, filter, page, revision]);
  useEffect(() => {
    if (!initialCommunityId || initialOpened.current) return;
    initialOpened.current = true;
    open({ _id: initialCommunityId });
  }, [initialCommunityId]);
  useUnsavedChanges(unsaved);
  useEffect(() => {
    if (draft) heading.current?.focus();
  }, [!!draft]);
  function report(e) {
    if (e.details?.length)
      console.error('Detalles técnicos de validación:', e.code || e.status, e.details);
    setError(e.message);
    if (e.code === 'STALE_VERSION') setConflict(true);
  }
  function adopt(c) {
    setSelected(c);
    setDraft(editable(c));
    setDirty(false);
    setFile(null);
    setConflict(false);
  }
  function change(k, v) {
    setDraft((d) => ({ ...d, [k]: v }));
    setDirty(true);
    setMessage('');
  }
  function leave(fn) {
    if (busy) return;
    if (unsaved && !window.confirm('Hay cambios sin guardar. ¿Descartarlos?')) return;
    setDirty(false);
    setFile(null);
    setError('');
    setMessage('');
    setPreview(false);
    fn();
  }
  async function open(c) {
    setBusy(true);
    setError('');
    try {
      adopt((await api('/communities/manage/' + c._id, { token })).data);
      setPreview(false);
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = {
        ...draft,
        schedules:
          draft.schedules.mode === 'custom'
            ? {
                mode: 'custom',
                meetings: draft.schedules.meetings.map((m) => ({
                  ...nonempty(m),
                  schedule: (m.schedule || []).map(nonempty),
                })),
              }
            : draft.schedules.mode === 'church'
              ? {
                  mode: 'church',
                  ...(draft.schedules.meetingIds !== undefined
                    ? { meetingIds: draft.schedules.meetingIds }
                    : {}),
                }
              : { mode: draft.schedules.mode },
        media: draft.media.map(nonempty),
        audience: draft.audience.map((s) => s.trim()).filter(Boolean),
        contact: nonempty(draft.contact),
        location:
          draft.location.mode === 'custom'
            ? { mode: 'custom', custom: nonempty(draft.location.custom || {}) }
            : draft.location,
      };
      const r = await api(selected?._id ? '/communities/' + selected._id : '/communities', {
        token,
        method: selected?._id ? 'PATCH' : 'POST',
        headers: selected?._id ? { 'If-Match': '"' + selected.version + '"' } : {},
        body: selected?._id ? body : { ...body, churchId: church._id },
      });
      const pending = file;
      adopt(r.data);
      setFile(pending);
      setMessage('Comunidad guardada.');
      setRevision((n) => n + 1);
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  async function status(value) {
    if (
      value === 'archived' &&
      !window.confirm('¿Archivar esta comunidad? Dejará de mostrarse públicamente.')
    )
      return;
    setBusy(true);
    setError('');
    try {
      adopt(
        (
          await api('/communities/' + selected._id + '/status', {
            token,
            method: 'PATCH',
            headers: { 'If-Match': '"' + selected.version + '"' },
            body: { status: value },
          })
        ).data,
      );
      setMessage('Estado actualizado.');
      setRevision((n) => n + 1);
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (
      !window.confirm(
        '¿Eliminar definitivamente «' +
          selected.name +
          '»? No se puede deshacer. Los archivos alojados fuera de Koinonía no se borran.',
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      const r = await api('/communities/' + selected._id, {
        token,
        method: 'DELETE',
        headers: { 'If-Match': '"' + selected.version + '"' },
      });
      setDraft(null);
      setSelected(null);
      setDirty(false);
      setFile(null);
      setPage(1);
      setMessage(r.message);
      setRevision((n) => n + 1);
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  async function order(c, direction) {
    setBusy(true);
    setError('');
    try {
      const r = await api('/communities/' + c._id + '/move', {
        token,
        method: 'POST',
        headers: { 'If-Match': '"' + c.version + '"' },
        body: { direction },
      });
      setMessage('Orden guardado.');
      setPage(Math.floor(r.position / 12) + 1);
      setRevision((n) => n + 1);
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
      setError('Elige una imagen JPEG, PNG o WebP de hasta 5 MB.');
      return;
    }
    setFile(f);
    setError('');
  }
  async function upload(blob) {
    setBusy(true);
    setError('');
    try {
      let target = selected;
      if (!target?._id) {
        target = (
          await api('/communities', {
            token,
            method: 'POST',
            body: {
              churchId: church._id,
              name: draft.name.trim() || 'Comunidad sin nombre',
              type: draft.type,
            },
          })
        ).data;
        setSelected(target);
        setRevision((n) => n + 1);
      }
      const r = await api(
        '/communities/' + target._id + '/media?category=' + category + '&frame=' + frame,
        {
          token,
          method: 'POST',
          raw: true,
          body: blob,
          headers: { 'Content-Type': blob.type, 'If-Match': '"' + target.version + '"' },
        },
      );
      setSelected(r.data);
      setDraft((d) => ({ ...d, media: [...d.media, r.data.media.at(-1)] }));
      setFile(null);
      setDirty(true);
      setMessage('Foto subida. Guarda la ficha para conservar los demás cambios.');
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  const field = (key, label, opts = {}) => (
    <label className="manage-field">
      {label}
      <input
        id={'linked-' + key}
        {...opts}
        value={draft[key] || ''}
        onChange={(e) => change(key, e.target.value)}
      />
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
        active="communities"
        busy={busy}
        onSelect={(area) =>
          leave(() => {
            if (area === 'church') onBack();
            else if (area === 'events') onEvents();
            else {
              setDraft(null);
              setRevision((n) => n + 1);
            }
          })
        }
      />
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
      {!draft ? (
        <>
          <div className="manage-buttons">
            <button
              className="primary"
              disabled={busy || loading || !rows}
              onClick={() => {
                setSelected(null);
                setDraft(blank());
                setDirty(false);
                setMessage('');
                setError('');
              }}
            >
              Crear comunidad vinculada
            </button>
          </div>
          <form
            className="linked-filters"
            onSubmit={(e) => {
              e.preventDefault();
              setFilter({ ...query });
              setPage(1);
            }}
          >
            <label>
              Buscar por nombre
              <input
                value={query.q}
                maxLength={200}
                onChange={(e) => setQuery({ ...query, q: e.target.value })}
              />
            </label>
            {[
              ['type', 'Tipo', types],
              ['status', 'Estado', statuses],
            ].map(([key, label, options]) => (
              <label key={key}>
                {label}
                <select
                  value={query[key]}
                  onChange={(e) => setQuery({ ...query, [key]: e.target.value })}
                >
                  <option value="">Todos</option>
                  {Object.entries(options).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <button className="secondary">Aplicar filtros</button>
          </form>
          {loading ? (
            <Loading label="Cargando comunidades…" />
          ) : !rows ? (
            <button onClick={() => setRevision((n) => n + 1)}>Reintentar</button>
          ) : (
            <>
              <p>
                Usa las flechas para ordenar las comunidades. Cada movimiento se guarda y se refleja
                en la ficha pública. Quita los filtros para ordenar la lista completa.
              </p>
              <div className="linked-grid">
                {rows.data.map((c, i) => (
                  <article className="question-card" key={c._id}>
                    <div className="linked-card-heading">
                      <h3>{c.name}</h3>
                      <span className="status-pill">{statuses[c.status]}</span>
                    </div>
                    <p>{types[c.type]}</p>
                    <div className="manage-buttons" role="group" aria-label={'Orden de ' + c.name}>
                      <button
                        type="button"
                        className="secondary"
                        aria-label={'Subir ' + c.name}
                        disabled={
                          busy ||
                          loading ||
                          Object.values(filter).some(Boolean) ||
                          (page === 1 && i === 0)
                        }
                        onClick={() => order(c, 'up')}
                      >
                        ↑ Subir
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        aria-label={'Bajar ' + c.name}
                        disabled={
                          busy ||
                          loading ||
                          Object.values(filter).some(Boolean) ||
                          (page - 1) * 12 + i >= rows.pagination.total - 1
                        }
                        onClick={() => order(c, 'down')}
                      >
                        ↓ Bajar
                      </button>
                    </div>
                    {c.status === 'published' && reason && (
                      <p>No visible mientras la iglesia no esté publicada.</p>
                    )}
                    <button className="secondary" disabled={busy} onClick={() => open(c)}>
                      Administrar {c.name}
                    </button>
                  </article>
                ))}
              </div>
              {!rows.data.length && (
                <p>No hay comunidades que coincidan. Puedes crear una o cambiar los filtros.</p>
              )}
              <div className="pagination">
                <button disabled={page <= 1 || busy} onClick={() => setPage((n) => n - 1)}>
                  Anterior
                </button>
                <span>
                  Página {page} de {Math.max(1, rows.pagination.pages)}
                </span>
                <button
                  disabled={page >= rows.pagination.pages || busy}
                  onClick={() => setPage((n) => n + 1)}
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
                setRevision((n) => n + 1);
              })
            }
          >
            ← Volver a comunidades vinculadas
          </button>
          <h2 className="admin-element-heading" ref={heading} tabIndex={-1}>
            {selected?.name || 'Nueva comunidad vinculada'}
          </h2>
          <p>
            <span className="status-pill">{statuses[selected?.status || 'draft']}</span> ·{' '}
            {dirty ? 'Cambios sin guardar' : 'Sin cambios pendientes'}
          </p>
          {conflict && (
            <p className="notice">
              Tus respuestas siguen aquí. Copia lo que quieras conservar antes de{' '}
              <button onClick={() => leave(() => open(selected))}>Recargar versión actual</button>.
            </p>
          )}
          <button className="secondary" onClick={() => setPreview((v) => !v)}>
            {preview ? 'Cerrar vista previa' : 'Vista previa pública'}
          </button>
          {preview && <LinkedPreview draft={draft} church={parent} />}
          <div hidden={preview} className="preview-editor-content">
            <form onSubmit={save} className="linked-form">
              <fieldset disabled={busy} className="manage-editor question-card">
                {field('name', 'Nombre de la comunidad', { required: true, maxLength: 200 })}
                <label>
                  Tipo de comunidad
                  <select value={draft.type} onChange={(e) => change('type', e.target.value)}>
                    {Object.entries(types).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Descripción
                  <textarea
                    aria-label="Descripción"
                    rows={4}
                    maxLength={10000}
                    value={draft.description}
                    onChange={(e) => change('description', e.target.value)}
                  />
                </label>
                <AudienceTags value={draft.audience} onChange={(v) => change('audience', v)} />
                <details>
                  <summary>Responsables y contacto oficial</summary>
                  {draft.leaders.map((l, i) => (
                    <fieldset className="repeat-card" key={i}>
                      <legend>Responsable {i + 1}</legend>
                      {[
                        ['name', 'Nombre'],
                        ['role', 'Cargo'],
                      ].map(([k, label]) => (
                        <label key={k}>
                          {label}
                          <input
                            maxLength={200}
                            value={l[k]}
                            onChange={(e) =>
                              change(
                                'leaders',
                                draft.leaders.map((x, n) =>
                                  n === i ? { ...x, [k]: e.target.value } : x,
                                ),
                              )
                            }
                          />
                        </label>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          change(
                            'leaders',
                            draft.leaders.filter((_, n) => n !== i),
                          )
                        }
                      >
                        Quitar responsable {i + 1}
                      </button>
                    </fieldset>
                  ))}
                  <button
                    type="button"
                    className="secondary"
                    disabled={draft.leaders.length >= 50}
                    onClick={() => change('leaders', [...draft.leaders, { name: '', role: '' }])}
                  >
                    Añadir responsable
                  </button>
                  <p>
                    Los responsables se muestran en la ficha; no reciben acceso de administración.
                  </p>
                  <h3>Sitio web y redes sociales</h3>
                  <p>Añade enlaces completos, por ejemplo https://www.instagram.com/tucomunidad.</p>
                  {[
                    ['website', 'Sitio web'],
                    ['instagram', 'Instagram'],
                    ['facebook', 'Facebook'],
                    ['youtube', 'YouTube'],
                    ['email', 'Correo oficial'],
                    ['phone', 'Teléfono oficial'],
                  ].map(([k, label]) => (
                    <React.Fragment key={k}>
                      {k === 'email' && <h3>Contacto directo</h3>}
                      <label>
                        {label}
                        <input
                          type={k === 'email' ? 'email' : k === 'phone' ? 'tel' : 'url'}
                          maxLength={k === 'phone' ? 40 : 2000}
                          value={draft.contact[k] || ''}
                          onChange={(e) =>
                            change('contact', { ...draft.contact, [k]: e.target.value })
                          }
                        />
                      </label>
                      {['email', 'phone'].includes(k) && (
                        <label className="check-option">
                          <input
                            type="checkbox"
                            checked={draft.privateFields[k]}
                            onChange={(e) =>
                              change('privateFields', {
                                ...draft.privateFields,
                                [k]: e.target.checked,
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
                  <summary>Ubicación habitual</summary>
                  <label>
                    Ubicación de la comunidad
                    <select
                      value={draft.location.mode}
                      onChange={(e) =>
                        change(
                          'location',
                          e.target.value === 'custom'
                            ? { mode: 'custom', custom: { commune: '', address: '' } }
                            : { mode: e.target.value },
                        )
                      }
                    >
                      <option value="none">Sin ubicación indicada</option>
                      <option value="church">Usar la ubicación pública de la iglesia</option>
                      <option value="custom">Una ubicación diferente</option>
                    </select>
                  </label>
                  {draft.location.mode === 'church' && (
                    <p>
                      {parent.location?.address} · {parent.location?.commune}
                    </p>
                  )}
                  {draft.location.mode === 'custom' &&
                    [
                      ['commune', 'Comuna'],
                      ['address', 'Dirección'],
                      ['city', 'Ciudad'],
                      ['region', 'Región'],
                    ].map(([k, label]) => (
                      <label key={k}>
                        {label}
                        <LocationInput field={k} aria-label={label}
                          maxLength={200}
                          value={draft.location.custom[k] || ''}
                          onValue={value =>
                            change('location', {
                              mode: 'custom',
                              custom: { ...draft.location.custom, [k]: value },
                            })
                          }
                        />
                      </label>
                    ))}
                </details>
                <details>
                  <summary>Reuniones y horarios</summary>
                  <label>
                    Horarios de la comunidad
                    <select
                      aria-label="Horarios de la comunidad"
                      value={draft.schedules.mode}
                      onChange={(e) =>
                        change(
                          'schedules',
                          e.target.value === 'custom'
                            ? { mode: 'custom', meetings: draft.schedules.meetings || [] }
                            : e.target.value === 'church'
                              ? { mode: 'church', meetingIds: [] }
                              : { mode: e.target.value },
                        )
                      }
                    >
                      <option value="none">Sin horarios indicados</option>
                      <option value="church">Usar los horarios de la iglesia</option>
                      <option value="custom">Definir horarios propios</option>
                    </select>
                  </label>
                  {draft.schedules.mode === 'church' && (
                    <>
                      <p>
                        Selecciona las reuniones que corresponden a esta comunidad. Sus horarios se
                        actualizarán con la ficha de la iglesia.
                      </p>
                      {parent.meetings?.length ? (
                        <fieldset>
                          <legend>Reuniones de la iglesia</legend>
                          {parent.meetings.map((m) => (
                            <label className="check-option" key={m.id}>
                              <input
                                type="checkbox"
                                checked={
                                  draft.schedules.meetingIds === undefined ||
                                  draft.schedules.meetingIds.includes(m.id)
                                }
                                onChange={(e) => {
                                  const ids =
                                    draft.schedules.meetingIds ?? parent.meetings.map((x) => x.id);
                                  change('schedules', {
                                    mode: 'church',
                                    meetingIds: e.target.checked
                                      ? [...ids, m.id]
                                      : ids.filter((id) => id !== m.id),
                                  });
                                }}
                              />
                              {m.type}
                              {m.audience ? ' · ' + m.audience : ''} ·{' '}
                              {(m.schedule || []).map((t) => t.day + ' ' + t.startTime).join(', ')}
                            </label>
                          ))}
                          {draft.schedules.meetingIds?.some(
                            (id) => !parent.meetings.some((m) => m.id === id),
                          ) && (
                            <p>
                              Una reunión seleccionada fue eliminada.{' '}
                              <button
                                type="button"
                                onClick={() =>
                                  change('schedules', {
                                    mode: 'church',
                                    meetingIds: draft.schedules.meetingIds.filter((id) =>
                                      parent.meetings.some((m) => m.id === id),
                                    ),
                                  })
                                }
                              >
                                Quitar referencias no disponibles
                              </button>
                            </p>
                          )}
                        </fieldset>
                      ) : (
                        <p>La iglesia aún no tiene reuniones registradas.</p>
                      )}
                    </>
                  )}
                  {draft.schedules.mode === 'custom' && (
                    <Meetings
                      linked
                      value={draft.schedules.meetings}
                      onChange={(v) => change('schedules', { mode: 'custom', meetings: v })}
                    />
                  )}
                </details>
                <details>
                  <summary>Fotos y videos ({draft.media.length}/7)</summary>
                  <p>Sube fotografías propias o añade enlaces de recursos autorizados.</p>
                  <label>
                    Presentación de la nueva foto
                    <select
                      aria-label="Presentación de la nueva foto"
                      value={category}
                      onChange={(e) => {
                        setCategory(e.target.value);
                        setFrame(e.target.value === 'logo' ? 'square' : 'landscape');
                      }}
                    >
                      <option value="facilities">Fotos de la comunidad</option>
                      <option value="logo">Logo</option>
                    </select>
                  </label>
                  <label>
                    Marco para la nueva foto
                    <select
                      value={frame}
                      onChange={(e) => {
                        setFrame(e.target.value);
                      }}
                    >
                      {Object.entries(frames).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <input
                    hidden
                    ref={input}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={pick}
                  />
                  <button
                    type="button"
                    className="secondary"
                    disabled={
                      busy || draft.media.length >= 7 || selected?.media?.length >= 7 || conflict
                    }
                    onClick={() => input.current.click()}
                  >
                    Subir foto
                  </button>
                  {!selected?._id && (
                    <p>
                      Puedes subir fotos ahora. Al confirmar el recorte se crea un borrador privado;
                      después completa y guarda los datos de la comunidad.
                    </p>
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
                  <MediaEditor
                    linked
                    maxResources={7}
                    value={draft.media}
                    onChange={(v) => change('media', v)}
                    onRemove={(i) =>
                      change(
                        'media',
                        draft.media.filter((_, n) => i !== n),
                      )
                    }
                  />
                </details>
                <div className="admin-form-save">
                  <button className="primary" disabled={busy || conflict}>
                    {busy ? <Loading inline label="Guardando…" /> : 'Guardar comunidad'}
                  </button>
                  <a
                    href="#linked-publication"
                    onClick={(e) => {
                      e.preventDefault();
                      document
                        .getElementById('linked-publication')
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
              id="linked-publication"
              className="question-card admin-publish-panel"
              aria-label="Publicación de la comunidad"
            >
              <h3>Publicación</h3>
              {!draft.name.trim() && (
                <p>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => focusPending('linked-name')}
                  >
                    Completa el nombre de la comunidad →
                  </button>
                </p>
              )}
              {reason && <p id="linked-publish-reason">{reason}</p>}
              {unsaved && (
                <p>
                  Guarda o descarta los cambios y termina de preparar la foto antes de cambiar el
                  estado.
                </p>
              )}
              <div className="manage-buttons">
                {selected?._id ? (
                  Object.entries(statuses)
                    .filter(([k]) => k !== selected.status)
                    .map(([k, v]) => (
                      <button
                        key={k}
                        className={k === 'published' ? 'primary' : 'secondary'}
                        disabled={busy || unsaved || conflict || (k === 'published' && !!reason)}
                        aria-describedby={
                          k === 'published' && reason ? 'linked-publish-reason' : undefined
                        }
                        onClick={() => status(k)}
                      >
                        {k === 'published'
                          ? 'Publicar'
                          : k === 'archived'
                            ? 'Archivar'
                            : 'Volver a borrador'}
                      </button>
                    ))
                ) : (
                  <p>Guarda la comunidad como borrador antes de publicarla.</p>
                )}
                {selected?._id && (
                  <button
                    type="button"
                    className="danger"
                    disabled={busy || unsaved || conflict}
                    onClick={remove}
                  >
                    Eliminar definitivamente
                  </button>
                )}
              </div>
              <ActionFeedback error={error} />
            </section>
          </div>
        </>
      )}
    </>
  );
}
function LinkedPreview({ draft, church }) {
  const location =
    draft.location.mode === 'church'
      ? church.location
      : draft.location.mode === 'custom'
        ? draft.location.custom
        : null;
  return (
    <section className="preview-panel linked-preview" aria-label="Vista previa de comunidad">
      <p className="notice">
        Vista previa privada de los cambios actuales. No publica la comunidad.
      </p>
      <h2>{draft.name || 'Nombre de la comunidad'}</h2>
      <p>
        {types[draft.type]} · Comunidad de {church.identification.name}
      </p>
      {draft.description && <p className="preserve-lines">{draft.description}</p>}
      {draft.audience.length > 0 && <p>{draft.audience.filter(Boolean).join(' · ')}</p>}
      {Object.entries(linkedSections)
        .filter(([key]) => draft.media.some((m) => sectionOf(m, true) === key))
        .map(([key, label]) => (
          <section key={key}>
            <h3>{label}</h3>
            <Photos media={draft.media.filter((m) => sectionOf(m, true) === key)} />
          </section>
        ))}
      {draft.media
        .filter((m) => m.type === 'video' && /^https?:\/\//i.test(m.url))
        .map((m, i) => (
          <ResourceVideo key={i} media={m} />
        ))}
      {!!draft.leaders.length && (
        <>
          <h3>Responsables</h3>
          {draft.leaders.map((l, i) => (
            <p key={i}>
              {l.name} · {l.role}
            </p>
          ))}
        </>
      )}
      {location && (
        <>
          <h3>Ubicación habitual</h3>
          <p>{[location.address, location.commune, location.city].filter(Boolean).join(' · ')}</p>
        </>
      )}
      {(draft.schedules.mode === 'church'
        ? (church.meetings || []).filter(
            (m) =>
              draft.schedules.meetingIds === undefined || draft.schedules.meetingIds.includes(m.id),
          )
        : draft.schedules.meetings
      )?.length > 0 && (
        <>
          <h3>Reuniones y horarios</h3>
          <MeetingSummary
            meetings={
              draft.schedules.mode === 'church'
                ? (church.meetings || []).filter(
                    (m) =>
                      draft.schedules.meetingIds === undefined ||
                      draft.schedules.meetingIds.includes(m.id),
                  )
                : draft.schedules.meetings
            }
          />
        </>
      )}
      <CommunityContact contact={draft.contact} privateFields={draft.privateFields} />
    </section>
  );
}
