import BibleVerse from './BibleVerse';
import PersonalEmpty from './PersonalEmpty';
import './AdminPanels.css';
import Loading from './Loading';
const reportsEnabled = false;
import Avatar from './Avatar';
import React, { useContext, useEffect, useState } from 'react';
import { api, storage } from './api';
import { SessionContext } from './Membership';
export const categories = {
  long_term: 'Miembros antiguos',
  new_member: 'Miembros Nuevos',
  youth: 'Jóvenes',
  testimony: 'Testimonios',
};
const descriptions = {
  long_term: 'Comparte tu experiencia a largo plazo.',
  new_member: 'Cuenta cómo fue tu bienvenida.',
  youth: 'Comparte tu experiencia en la comunidad de jóvenes.',
  testimony:
    'Cuenta cómo la vida de un miembro fue impactada en esta iglesia, respetando su privacidad.',
};
const statuses = {
  pending: 'Pendiente de revisión',
  approved: 'Publicada',
  rejected: 'Rechazada',
  withdrawn: 'Retirada',
};
function Entry({ item, children }) {
  return (
    <article className="experience-card">
      <span className="status-pill">{categories[item.category] || 'Sin categoría'}</span>
      <h3>{item.title}</h3>
      <p className="experience-by">
        <Avatar url={item.avatarUrl} />
        <span className="experience-author-name">{item.displayName}</span>
        <span>· {new Date(item.createdAt).toLocaleDateString('es-CL')}</span>
      </p>
      <p className="experience-body">{item.body}</p>
      {children}
    </article>
  );
}
function Pages({ page, total, onPage }) {
  return (
    total > 20 && (
      <div className="manage-buttons">
        <button className="secondary" disabled={page === 1} onClick={() => onPage(page - 1)}>
          Anterior
        </button>
        <span>
          Página {page} de {Math.ceil(total / 20)}
        </span>
        <button
          className="secondary"
          disabled={page * 20 >= total}
          onClick={() => onPage(page + 1)}
        >
          Siguiente
        </button>
      </div>
    )
  );
}
export default function Experiences({ id, inline = false, onAvailability, initialChurch }) {
  const { user, token } = useContext(SessionContext),
    key = 'experience-draft-' + user?.id + '-' + id;
  const [draft, setDraft] = useState(
      () =>
        storage.get(key) || { title: '', body: '', displayName: user?.name || '', category: '' },
    ),
    [church, setChurch] = useState(null),
    [rows, setRows] = useState([]),
    [mine, setMine] = useState([]),
    [total, setTotal] = useState(0),
    [ownTotal, setOwnTotal] = useState(0),
    [page, setPage] = useState(1),
    [ownPage, setOwnPage] = useState(1),
    [category, setCategory] = useState(''),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [formError, setFormError] = useState(''),
    [message, setMessage] = useState(''),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    setDraft(
      storage.get(key) || { title: '', body: '', displayName: user?.name || '', category: '' },
    );
  }, [key]);
  function edit(values) {
    setDraft((d) => {
      const next = { ...d, ...values };
      if (user) storage.set(key, next);
      return next;
    });
  }
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    Promise.all([
      initialChurch?Promise.resolve({data:initialChurch}):api('/churches/' + id),
      api(
        '/churches/' + id + '/experiences?page=' + page + (category ? '&category=' + category : ''),
      ),
      user
        ? api('/churches/' + id + '/experiences/mine?page=' + ownPage, { token })
        : Promise.resolve(null),
    ])
      .then(([c, r, m]) => {
        if (alive) {
          setChurch(c.data);
          setRows(r.data);
          setTotal(r.pagination.total);
          setMine(m?.data || []);
          setOwnTotal(m?.pagination.total || 0);
        }
      })
      .catch((e) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [
    id,
    initialChurch,
    token,
    user?.id,
    user?.membershipChurch,
    user?.avatarVersion,
    page,
    ownPage,
    category,
    retry,
  ]);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setFormError('');
    setMessage('');
    try {
      await api('/churches/' + id + '/experiences', { token, method: 'POST', body: draft });
      edit({ title: '', body: '', category: '' });
      setOwnPage(1);
      setRetry((n) => n + 1);
      setMessage(
        'Experiencia enviada. Un representante de la iglesia o administrador la revisará antes de publicarla.',
      );
    } catch (e) {
      setFormError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const belongs = String(user?.membershipChurch || '') === id,
    Wrapper = inline ? 'div' : 'main';
  useEffect(() => {
    if (!category) onAvailability?.(loading || !!error || total > 0 || ownTotal > 0 || belongs);
  }, [loading, error, total, ownTotal, belongs, category, onAvailability]);
  return (
    <Wrapper className={inline ? 'experiences-inline' : 'experiences-page'}>
      {!inline && (
        <>
          <a href={'#/iglesia/' + id}>← Volver a la comunidad</a>
          <h1>Experiencias y Testimonios</h1>
          {church && <h2>{church.identification.name}</h2>}
        </>
      )}
      <p>Relatos de pertenencia y participación compartidos por miembros de la comunidad.</p>
      <div className="experience-categories" role="group" aria-label="Categorías de experiencias">
        {[['', 'Todas'], ...Object.entries(categories)].map(([value, label]) => (
          <button
            type="button"
            className="secondary"
            aria-pressed={category === value}
            key={value}
            onClick={() => {
              setCategory(value);
              setPage(1);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {error && (
        <div className="notice error" role="alert">
          {error}
          <button className="text-button" onClick={() => setRetry((n) => n + 1)}>
            Reintentar experiencias
          </button>
        </div>
      )}
      {loading ? (
        <Loading label="Cargando experiencias…" />
      ) : (
        !error && (
          <>
            <section aria-label="Experiencias publicadas">
              {rows.length ? (
                rows.map((item) => (
                  <Entry key={item._id} item={item}>
                    {reportsEnabled && user && <ReportExperience item={item} token={token} />}
                  </Entry>
                ))
              ) : (
                <p>
                  Aún no hay experiencias publicadas
                  {category ? ' en esta categoría' : ' de esta comunidad'}.
                </p>
              )}
              <Pages page={page} total={total} onPage={setPage} />
            </section>
            {user && (belongs || mine.length > 0) ? (
              <>
                {belongs && (
                  <section className="experience-form">
<BibleVerse place="testimony" />
                    <h3>Comparte tu experiencia</h3>
                    <>
                      <p>
                        Cuenta una vivencia propia con respeto. Evita datos personales de otras
                        personas, insultos y publicidad. El relato requiere revisión previa.
                      </p>
                      {message && (
                        <p className="notice" role="status">
                          {message}
                        </p>
                      )}
                      {formError && (
                        <p className="notice error" role="alert">
                          {formError}
                        </p>
                      )}
                      <form onSubmit={submit}>
                        <fieldset disabled={busy}>
                          <label>
                            Categoría de experiencia
                            <select
                              aria-label="Categoría de experiencia"
                              required
                              value={draft.category || ''}
                              onChange={(e) => edit({ category: e.target.value })}
                            >
                              <option value="">Selecciona una categoría</option>
                              {Object.entries(categories).map(([v, l]) => (
                                <option key={v} value={v}>
                                  {l}
                                </option>
                              ))}
                            </select>
                          </label>
                          {draft.category && <p>{descriptions[draft.category]}</p>}
                          <label>
                            Nombre público
                            <input
                              required
                              minLength={2}
                              maxLength={60}
                              value={draft.displayName}
                              onChange={(e) => edit({ displayName: e.target.value })}
                            />
                            <small>
                              Este nombre aparecerá junto al relato. Tu correo no se publica.
                            </small>
                          </label>
                          <label>
                            Título
                            <input
                              required
                              minLength={5}
                              maxLength={120}
                              value={draft.title}
                              onChange={(e) => edit({ title: e.target.value })}
                            />
                          </label>
                          <label>
                            Tu experiencia
                            <textarea
                              required
                              minLength={40}
                              maxLength={3000}
                              rows={5}
                              value={draft.body}
                              onChange={(e) => edit({ body: e.target.value })}
                            />
                            <small>{draft.body.length}/3000 caracteres; mínimo 40.</small>
                          </label>
                          <button className="primary">
                            {busy ? <Loading inline label="Enviando…" /> : 'Enviar a revisión'}
                          </button>
                        </fieldset>
                      </form>
                    </>
                  </section>
                )}
                <section aria-label="Mis experiencias">
                  <h3>Mis experiencias</h3>
                  {mine.map((item) => (
                    <Entry item={item} key={item._id}>
                      <strong>{statuses[item.status]}</strong>
                      {item.status === 'rejected' && <p>Motivo: {item.reason}</p>}
                      <EditExperience
                        item={item}
                        token={token}
                        belongs={belongs}
                        refresh={() => setRetry((n) => n + 1)}
                      />
                    </Entry>
                  ))}
                  <Pages page={ownPage} total={ownTotal} onPage={setOwnPage} />
                </section>
              </>
            ) : !user ? (
              <p>
                <a href={'#/login?experiencias=' + id}>Inicia sesión</a> y asocia tu iglesia para
                compartir tu experiencia.
              </p>
            ) : null}
          </>
        )
      )}
    </Wrapper>
  );
}
export function ExperienceModeration({ token }) {
  const [reported, setReported] = useState(false),
    [status, setStatus] = useState('pending'),
    [rows, setRows] = useState([]),
    [reasons, setReasons] = useState({}),
    [page, setPage] = useState(1),
    [total, setTotal] = useState(0),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    api(
      '/experiences/manage?status=' + status + '&page=' + page + (reported ? '&reported=true' : ''),
      { token },
    )
      .then((r) => {
        if (alive) {
          setRows(r.data);
          setTotal(r.pagination.total);
        }
      })
      .catch((e) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [status, page, token, retry, reported]);
  async function moderate(item, next) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api('/experiences/' + item._id + '/moderation', {
        token,
        method: 'PATCH',
        body: { status: next, reason: reasons[item._id] || '', version: item.__v },
      });
      setMessage(
        next === 'approved'
          ? 'Experiencia aprobada.'
          : next === 'resolve'
            ? 'Reporte resuelto.'
            : 'Experiencia rechazada.',
      );
      setRetry((n) => n + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="experiences-page admin-panel">
      <h1>Moderar experiencias</h1>
      <details className="admin-guidance">
        <summary>Cómo revisar una experiencia</summary>
        <p>
          Revisa que el relato sea pertinente y respetuoso, sin datos personales de terceros,
          insultos ni publicidad. Una opinión crítica no es por sí sola un motivo de rechazo.
        </p>
      </details>
      {reportsEnabled && (
        <label className="check-option">
          <input
            type="checkbox"
            checked={reported}
            onChange={(e) => {
              setReported(e.target.checked);
              setPage(1);
            }}
          />
          Solo experiencias reportadas
        </label>
      )}
      <label>
        Estado de revisión
        <select
          aria-label="Estado de revisión"
          value={status}
          disabled={busy}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
            setMessage('');
          }}
        >
          {Object.entries(statuses).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <div role="alert" className="notice error">
          {error}
          <button className="text-button" onClick={() => setRetry((n) => n + 1)}>
            Recargar experiencias
          </button>
        </div>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      {loading ? (
        <Loading label="Cargando revisión…" />
      ) : (
        <>
          <p className="admin-summary" role="status">
            {total} {status === 'pending' ? 'por revisar' : 'en este estado'}
          </p>
          {!error && !rows.length && (
            <PersonalEmpty
              title={
                status === 'pending'
                  ? 'No hay experiencias pendientes'
                  : 'No hay experiencias en este estado'
              }
            >
              {status === 'pending'
                ? 'Las nuevas experiencias que requieran revisión aparecerán aquí.'
                : 'Elige otro estado para consultar los relatos disponibles.'}
            </PersonalEmpty>
          )}
          {rows.map((item) => (
            <Entry key={item._id} item={item}>
              <p>
                <strong>{item.church?.identification?.name || 'Comunidad eliminada'}</strong>
              </p>
              {item.reason && <p>Motivo anterior: {item.reason}</p>}
              {reportsEnabled &&
                item.reports
                  ?.filter((r) => r.status === 'pending')
                  .map((r, i) => <blockquote key={i}>Reporte: {r.reason}</blockquote>)}
              <label>
                Motivo de moderación
                <textarea
                  aria-label={'Motivo para ' + item.title}
                  maxLength={1000}
                  value={reasons[item._id] || ''}
                  onChange={(e) => setReasons({ ...reasons, [item._id]: e.target.value })}
                />
                <small>Obligatorio para rechazar. El autor podrá leerlo.</small>
              </label>
              <div className="manage-buttons">
                <button
                  className="primary"
                  disabled={busy || item.status === 'approved' || item.status === 'withdrawn'}
                  onClick={() => moderate(item, 'approved')}
                >
                  Aprobar
                </button>
                <button
                  className="secondary"
                  disabled={
                    busy ||
                    item.status === 'withdrawn' ||
                    (reasons[item._id] || '').trim().length < 5
                  }
                  onClick={() => moderate(item, 'rejected')}
                >
                  {item.status === 'approved' ? 'Retirar publicación' : 'Rechazar'}
                </button>
                {reportsEnabled && item.reports?.some((r) => r.status === 'pending') && (
                  <button
                    className="secondary"
                    disabled={busy || (reasons[item._id] || '').trim().length < 5}
                    onClick={() => moderate(item, 'resolve')}
                  >
                    Resolver reporte sin cambiar publicación
                  </button>
                )}
              </div>
            </Entry>
          ))}
          <Pages page={page} total={total} onPage={setPage} />
        </>
      )}
    </main>
  );
}

function ReportExperience({ item, token }) {
  const [open, setOpen] = useState(false),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [sent, setSent] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/experiences/' + item._id + '/reports', {
        token,
        method: 'POST',
        body: { reason },
      });
      setSent(true);
      setOpen(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return sent ? (
    <p role="status">Reporte enviado a revisión.</p>
  ) : (
    <>
      {error && <p role="alert">{error}</p>}
      <button className="text-button" onClick={() => setOpen((v) => !v)}>
        Reportar contenido
      </button>
      {open && (
        <form onSubmit={submit}>
          <label>
            Motivo del reporte
            <textarea
              aria-label="Motivo del reporte"
              required
              minLength={5}
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <button className="secondary" disabled={busy}>
            Enviar reporte
          </button>
        </form>
      )}
    </>
  );
}
function EditExperience({ item, token, belongs, refresh }) {
  const key = 'experience-edit-' + item._id,
    [editing, setEditing] = useState(false),
    [draft, setDraft] = useState(
      () =>
        storage.get(key) || {
          title: item.title,
          body: item.body,
          category: item.category,
          displayName: item.displayName,
          version: item.__v,
        },
    ),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  function edit(k, value) {
    const next = { ...draft, [k]: value };
    setDraft(next);
    storage.set(key, next);
  }
  async function act(withdraw = false) {
    setBusy(true);
    setError('');
    try {
      await api('/experiences/' + item._id + (withdraw ? '/withdraw' : ''), {
        token,
        method: withdraw ? 'POST' : 'PATCH',
        body: withdraw ? { version: item.__v } : draft,
      });
      storage.remove(key);
      setEditing(false);
      refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      {error && <p role="alert">{error}</p>}
      {belongs && (
        <button className="text-button" disabled={busy} onClick={() => setEditing((v) => !v)}>
          {editing ? 'Cerrar edición' : 'Corregir experiencia'}
        </button>
      )}
      {item.status !== 'withdrawn' && (
        <button
          className="text-button"
          disabled={busy}
          onClick={() => {
            if (confirm('¿Retirar tu experiencia de la vista pública?')) act(true);
          }}
        >
          Retirar experiencia
        </button>
      )}
      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            act();
          }}
        >
          <p>Los cambios volverán a revisión antes de publicarse.</p>
          <label>
            Categoría
            <select value={draft.category} onChange={(e) => edit('category', e.target.value)}>
              {Object.entries(categories).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          {[
            ['displayName', 'Nombre público', 2, 60],
            ['title', 'Título', 5, 120],
          ].map(([k, l, min, max]) => (
            <label key={k}>
              {l}
              <input
                required
                minLength={min}
                maxLength={max}
                value={draft[k]}
                onChange={(e) => edit(k, e.target.value)}
              />
            </label>
          ))}
          <label>
            Experiencia corregida
            <textarea
              aria-label="Experiencia corregida"
              required
              minLength={40}
              maxLength={3000}
              value={draft.body}
              onChange={(e) => edit('body', e.target.value)}
            />
          </label>
          <button className="primary" disabled={busy}>
            Enviar corrección a revisión
          </button>
          <button
            type="button"
            className="text-button"
            disabled={busy}
            onClick={() => {
              storage.remove(key);
              setDraft({
                title: item.title,
                body: item.body,
                category: item.category,
                displayName: item.displayName,
                version: item.__v,
              });
              setError('');
            }}
          >
            Descartar cambios y cargar versión actual
          </button>
        </form>
      )}
    </div>
  );
}
