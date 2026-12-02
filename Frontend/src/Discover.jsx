import { publicMatchExplanation } from './publicMatchExplanation';
import { createDescriptionClient } from './localDescriptionClient';
import { cardPhoto } from './mediaPlacement';
import { frames } from './mediaFrames';
import { imageProps } from './imageDelivery';
import Loading from './Loading';
import { discoveryTags } from './discoveryTags';
import './Discover.css';
import './DiscoveryLayout.css';
import Discarded from './Discarded';
import { imagePosition } from './Photos';
import React, { useEffect, useRef, useState } from 'react';
import { api } from './api';
const labels = {
  commune: 'Comuna',
  denominations: 'Denominación',
  branches: 'Rama',
  doctrinalTags: 'Doctrina',
  activities: 'Actividades',
  ministries: 'Ministerios',
  targetGroups: 'Participación',
  languages: 'Idioma',
  meetingDays: 'Días',
  radiusKm: 'Distancia',
};
const status = {
  matched: 'Coincide',
  partial: 'Coincide parcialmente',
  not_matched: 'No coincide',
  unknown: 'Sin información',
};
function Photo({ church, descriptive = false }) {
  const [failed, setFailed] = useState(false),
    [wide, setWide] = useState(false),
    [ratio, setRatio] = useState(1.5),
    item = cardPhoto(church.media, descriptive),
    url = item?.url;
  return (
    <div className={'discovery-photo' + (wide && !failed ? ' discovery-photo-wide' : '')}>
      {url && !failed ? (
        <img
          {...imageProps(url, 960, '(max-width:700px) 100vw, 50vw')}
          decoding="async"
          onLoad={(e) => {
            const r = e.currentTarget.naturalWidth / e.currentTarget.naturalHeight;
            setWide(r >= 1.4);
            setRatio(r);
          }}
          style={{
            ...imagePosition(item),
            ...(item.category === 'logo' ? { objectFit: 'contain' } : {}),
            '--photo-ratio': frames[item.frame]?.ratio || ratio,
            aspectRatio: frames[item.frame]?.ratio || ratio,
            borderRadius: item.frame === 'circle' ? '50%' : undefined,
          }}
          alt={'Imagen institucional de ' + church.identification.name}
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="discovery-illustration" aria-hidden="true">
          <span>✝</span>
          <i />
          <small>UN LUGAR PARA ENCONTRARNOS</small>
        </div>
      )}
    </div>
  );
}
export default function Discover({ route, user, token }) {
  const [visited, setVisited] = useState(route.startsWith('/descubrir'));
  useEffect(() => {
    if (route.startsWith('/descubrir')) setVisited(true);
  }, [route]);
  const [rows, setRows] = useState([]),
    [index, setIndex] = useState(0),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [meta, setMeta] = useState(null),
    [retry, setRetry] = useState(0),
    [saved, setSaved] = useState(new Set());
  const [description, setDescription] = useState(null);
  const [lastAction, setLastAction] = useState(null),
    request = useRef(0);
  useEffect(() => {
    setBusy(false);
  }, [user?.id]);
  useEffect(() => {
    if (!visited) return;
    const n = ++request.current;
    setDescription(null);
    setLoading(true);
    setError('');
    setMessage('');
    setLastAction(null);
    setIndex(0);
    setRows([]);
    setSaved(new Set());
    const task = user
      ? api('/recommendations', {
          token,
          method: 'POST',
          body: { mode: 'traditional', limit: 20 },
        }).then((r) => [r, null])
      : api('/churches/search?limit=20&view=card').then((r) => [
          {
            data: r.data.map((c) => ({ church: c, churchId: c._id, criteria: {} })),
            meta: { guest: true },
          },
          null,
        ]);
    task
      .then(([r, s]) => {
        if (request.current !== n) return;
        setRows(r.data);
        setMeta(r.meta);
        setSaved(new Set(r.data.filter((x) => x.saved).map((x) => x.churchId)));
      })
      .catch((e) => {
        if (request.current === n) setError(e.message);
      })
      .finally(() => {
        if (request.current === n) setLoading(false);
      });
    return () => {
      request.current++;
    };
  }, [user?.id, user?.profileRevision, token, retry, visited]);
  function startDescription(query) {
    const sequence = ++request.current;
    setDescription(query);
    setLoading(true);
    setIndex(0);
    setRows([]);
    setError('');
    setMessage('');
    setLastAction(null);
    setMeta(null);
    return sequence;
  }
  function finishDescription(sequence, results) {
    if (sequence !== request.current) return;
    setRows(results);
    setIndex(0);
    setLoading(false);
  }
  function restoreSuggestions() {
    request.current++;
    setDescription(null);
    setRetry((v) => v + 1);
  }
  const row = rows[index],
    c = row?.church,
    tags = c && !description ? discoveryTags(c, user) : [];
  async function decide(type) {
    if (!user || !c) return;
    setBusy(true);
    setError('');
    setMessage('');
    const sequence = request.current,
      churchId = c._id;
    try {
      const prior = description
        ? (await api('/users/me/interactions?churchId=' + churchId + '&limit=1', { token })).data[0]
        : null;
      const previous = description ? prior?.type : saved.has(churchId) ? 'saved' : null;
      if (sequence !== request.current) return;
      await api('/interactions', { token, method: 'POST', body: { churchId, type } });
      if (request.current !== sequence) return;
      setSaved((old) => {
        const next = new Set(old);
        if (type === 'saved') next.add(churchId);
        else next.delete(churchId);
        return next;
      });
      setLastAction({ churchId, index, previous, reason: prior?.reason });
      setIndex((i) => i + 1);
      setMessage(
        type === 'saved'
          ? 'Comunidad guardada.'
          : 'Comunidad descartada de tus próximas recomendaciones.',
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function undo() {
    setBusy(true);
    setError('');
    try {
      if (lastAction.previous)
        await api('/interactions', {
          token,
          method: 'POST',
          body: {
            churchId: lastAction.churchId,
            type: lastAction.previous,
            ...(lastAction.reason ? { reason: lastAction.reason } : {}),
          },
        });
      else await api('/interactions/' + lastAction.churchId, { token, method: 'DELETE' });
      setSaved((old) => {
        const next = new Set(old);
        if (lastAction.previous === 'saved') next.add(lastAction.churchId);
        else next.delete(lastAction.churchId);
        return next;
      });
      setIndex(lastAction.index);
      setLastAction(null);
      setMessage('Acción deshecha.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const active = user
    ? Object.entries(user.preferences || {}).filter(
        ([k, v]) =>
          labels[k] &&
          v !== undefined &&
          v !== null &&
          (!Array.isArray(v) || v.length) &&
          user.criterionModes?.[k] !== 'disabled',
      )
    : [];
  return (
    <main className="discover-page">
      <div className="discover-heading">
        <h1>Comunidades para conocer</h1>
        <p>
          {description
            ? 'Resultados para «' + description + '».'
            : user && active.length
              ? 'Estas sugerencias toman en cuenta tus preferencias. Conoce una comunidad a la vez.'
              : user
                ? 'Añade preferencias a tu perfil para orientar tus sugerencias.'
                : 'Explora comunidades por nombre. Inicia sesión para recibir sugerencias según tus preferencias.'}
        </p>
      </div>
      <DescriptionSearch
        key={[user?.id, retry, user?.profileRevision].join(':')}
        busy={busy}
        description={description}
        onStart={startDescription}
        onFinish={finishDescription}
        onRestore={restoreSuggestions}
      />
      {user && user.onboarding?.status !== 'completed' && (
        <div className="explore-resume">
          Puedes completar tus preferencias cuando quieras.{' '}
          <a href="#/encuesta">Continuar encuesta →</a>
        </div>
      )}
      <div className="discovery-layout">
        <aside className="discovery-context">
          <details className="discovery-preferences">
            <summary>
              {user ? 'Tus preferencias' : 'Personaliza tus sugerencias'}
              <span>
                {active.length
                  ? `${active.length} ${active.length === 1 ? 'preferencia' : 'preferencias'} de búsqueda · Revisar`
                  : 'Ver opciones'}
              </span>
            </summary>
            <div className="discovery-context-body">
              <p>
                {user
                  ? 'Priorizamos tus preferencias y respetamos tus restricciones.'
                  : 'Inicia sesión para usar tus preferencias, guardar comunidades y descartar las que no te interesan.'}
              </p>
              {active.length ? (
                <ul>
                  {active.map(([k, v]) => (
                    <li key={k}>
                      <strong>{labels[k]}</strong>
                      <span>
                        {Array.isArray(v) ? v.join(' · ') : k === 'radiusKm' ? v + ' km' : v}
                      </span>
                      <small>
                        {user.criterionModes?.[k] === 'required'
                          ? 'Requisito indispensable'
                          : 'Preferencia'}
                      </small>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  {user
                    ? 'Añade tus preferencias para recibir sugerencias más relevantes.'
                    : 'Por ahora, las comunidades se muestran por nombre.'}
                </p>
              )}
              <a
                className="secondary full"
                href={user ? '#/configuracion?volver=descubrir' : '#/login'}
              >
                {user ? 'Editar preferencias' : 'Iniciar sesión'}
              </a>
              <a className="text-button" href="#/explorar">
                Buscar mediante filtros
              </a>
              <p className="map-note">
                Usamos los datos publicados por las comunidades. No evaluamos su calidad espiritual.
              </p>
            </div>
          </details>
          {user && (
            <Discarded
              token={token}
              onRecovered={() => {
                setLastAction(null);
                setRetry((v) => v + 1);
              }}
            />
          )}
        </aside>
        <section className="discovery-deck" aria-label="Comunidades recomendadas">
          {message && (
            <div className="notice" role="status">
              {message}
            </div>
          )}
          {error && (
            <div className="notice error" role="alert">
              {error}
            </div>
          )}
          {lastAction && (
            <button className="text-button" disabled={busy} onClick={undo}>
              Deshacer última acción
            </button>
          )}
          {loading ? (
            <div className="search-loading">
              <Loading label="Preparando comunidades…" />
            </div>
          ) : error && !rows.length ? (
            <div className="empty-results">
              <p>No pudimos cargar las comunidades. Tus preferencias se conservan.</p>
              <button className="primary" onClick={() => setRetry((v) => v + 1)}>
                Reintentar recomendaciones
              </button>
            </div>
          ) : !c && description ? (
            <div className="empty-results">
              <p>
                {rows.length
                  ? 'Has recorrido las comunidades de esta búsqueda.'
                  : 'No hay comunidades para mostrar con esta búsqueda.'}
              </p>
              {rows.length > 0 && (
                <button className="secondary" onClick={() => setIndex(0)}>
                  Volver a recorrer
                </button>
              )}
            </div>
          ) : !c ? (
            <div className="empty-results">
              <h2>
                {rows.length
                  ? 'Has recorrido esta selección'
                  : 'No encontramos comunidades con estas preferencias'}
              </h2>
              <p>
                {rows.length
                  ? 'Puedes volver a recorrerla o buscar nuevas sugerencias.'
                  : 'Revisa tus restricciones o explora otras opciones mediante filtros.'}
              </p>
              {rows.length > 0 && (
                <button
                  className="secondary"
                  onClick={() => {
                    setIndex(0);
                    setMessage('');
                  }}
                >
                  Revisar selección
                </button>
              )}
              <button className="primary" onClick={() => setRetry((v) => v + 1)}>
                Actualizar recomendaciones
              </button>
              {user && (
                <a className="text-button" href="#/configuracion?volver=descubrir">
                  Editar preferencias
                </a>
              )}
              <a className="text-button" href="#/explorar">
                Buscar iglesias
              </a>
            </div>
          ) : (
            <>
              <p className="deck-position" role="status">
                Comunidad {index + 1} de {rows.length}
                {saved.has(c._id) ? ' · Guardada' : ''}
              </p>
              <article className="discovery-card">
                <Photo key={c._id + String(!!description)} church={c} descriptive={!!description} />
                <div className="discovery-card-content">
                  <div className="discovery-card-heading">
                    <span className="eyebrow">
                      {[c.christianIdentity?.branch, c.christianIdentity?.denomination]
                        .filter(Boolean)
                        .join(' · ') || 'Identidad por informar'}
                    </span>
                    {(c.metadata?.testData || c.metadata?.dataStatus === 'verified') && (
                      <span className="discovery-badge">
                        {c.metadata?.testData
                          ? 'Comunidad de prueba'
                          : c.metadata?.dataStatus === 'verified'
                            ? 'Ficha verificada'
                            : ''}
                      </span>
                    )}
                  </div>
                  <h2>{c.identification.name}</h2>
                  <p className="discovery-location">
                    {[c.location?.commune, c.location?.city].filter(Boolean).join(' · ')}
                    {Number.isFinite(c.distanceMeters)
                      ? ' · ' + (c.distanceMeters / 1000).toFixed(1) + ' km en línea recta'
                      : ''}
                  </p>
                  {c.identification.description && (
                    <p className="discovery-description">{c.identification.description}</p>
                  )}
                  {tags.length > 0 && (
                    <section
                      className="discovery-interest-tags"
                      aria-label="Actividades y ministerios de la comunidad"
                    >
                      <h3>
                        {tags[0].field === 'meetings' ? 'Reuniones' : 'Actividades y ministerios'}
                      </h3>
                      <div>
                        {tags.map((t) => (
                          <span key={t.text} className={t.matched ? 'interest-match' : ''}>
                            {t.matched && <span aria-hidden="true">✓ </span>}
                            {t.text}
                          </span>
                        ))}
                      </div>
                      {tags.some((t) => t.matched) && (
                        <small>✓ Coincide con tus preferencias</small>
                      )}
                    </section>
                  )}
                </div>
                <div className="discovery-card-footer">
                  {description ? (
                    <section className="discovery-reasons">
                      <h3>Por qué coincide con tu búsqueda</h3>
                      <p>{row.explanation}</p>
                    </section>
                  ) : (
                    <MatchReasons key={c._id} criteria={row.criteria || {}} user={user} />
                  )}
                  <a className="secondary full" href={'#/iglesia/' + c._id + '?origen=descubrir'}>
                    Ver perfil completo →
                  </a>
                </div>
              </article>
              <div className="discovery-actions">
                <button
                  className="secondary"
                  disabled={busy || !user}
                  onClick={() => decide('discarded')}
                >
                  Descartar
                </button>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    setIndex((i) => i + 1);
                    setMessage('');
                  }}
                >
                  Ver otra →
                </button>
                <button
                  className="primary"
                  disabled={busy || !user}
                  onClick={() => decide('saved')}
                >
                  {busy ? (
                    <Loading inline label="Guardando…" />
                  ) : saved.has(c._id) ? (
                    'Guardada'
                  ) : (
                    'Guardar'
                  )}
                </button>
              </div>
              {!user && (
                <p className="discovery-signin">
                  <a href="#/login">Inicia sesión</a> para guardar o descartar comunidades.
                </p>
              )}
              <details className="discovery-action-help">
                <summary>¿Qué hace cada acción?</summary>
                <p>
                  Ver otra cambia de tarjeta sin guardar una decisión. Guardar añade la comunidad a
                  tus guardadas. Descartar la retira de tus próximas recomendaciones. Puedes
                  deshacer la última acción.
                </p>
              </details>
            </>
          )}
          {meta?.truncated && (
            <p className="map-note">
              Hay más comunidades por explorar. Ajusta tus preferencias para acotar las sugerencias.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
function MatchReasons({ criteria, user }) {
  const entries = Object.entries(criteria),
    matches = entries.filter(([, v]) => v.status === 'matched'),
    missing = entries.filter(([, v]) => v.status === 'unknown').length,
    partial = entries.filter(([, v]) => v.status === 'partial').length,
    different = entries.filter(([, v]) => v.status === 'not_matched').length;
  function reason(k, v) {
    const raw =
        user?.preferences?.[k] ?? (k === 'meetingDays' ? user?.preferences?.meetingDay : undefined),
      value = Array.isArray(raw) ? raw.join(' / ') : k === 'radiusKm' && raw ? raw + ' km' : raw,
      criterion = (labels[k] || k).toLocaleLowerCase('es'),
      wanted = value ? ` (${value})` : '';
    return v.status === 'matched'
      ? `Coincide con ${v.mode === 'required' ? 'tu requisito' : 'tu preferencia'} de ${criterion}${wanted}.`
      : v.status === 'unknown'
        ? `Falta información para confirmar ${criterion}${wanted}.`
        : v.status === 'partial'
          ? `Coincide parcialmente con ${criterion}${wanted}.`
          : `No coincide con ${criterion}${wanted}.`;
  }
  return (
    <section className="discovery-reasons" aria-label="Por qué aparece">
      <h3>Por qué aparece</h3>
      {entries.length ? (
        <>
          <ul className="reason-highlights">
            {matches.slice(0, 2).map(([k, v]) => (
              <li key={k}>{reason(k, v)}</li>
            ))}
          </ul>
          {!matches.length && <p>No hay coincidencias confirmadas con tus preferencias.</p>}
          {(missing > 0 || partial > 0 || different > 0) && (
            <p className="reason-caveat">
              {[
                missing > 0
                  ? `${missing} ${missing === 1 ? 'dato por confirmar' : 'datos por confirmar'}`
                  : '',
                partial > 0
                  ? `${partial} ${partial === 1 ? 'coincidencia parcial' : 'coincidencias parciales'}`
                  : '',
                different > 0
                  ? `${different} ${different === 1 ? 'diferencia' : 'diferencias'} con lo que buscas`
                  : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
          <details className="match-details">
            <summary>Ver detalle de coincidencias ({entries.length})</summary>
            <ul>
              {entries.map(([k, v]) => (
                <li key={k} className={'criterion-' + v.status}>
                  <span>
                    {reason(k, v)}
                    <small>{v.mode === 'required' ? 'Restricción' : 'Preferencia'}</small>
                  </span>
                  <strong>{status[v.status] || 'Sin confirmar'}</strong>
                </li>
              ))}
            </ul>
          </details>
        </>
      ) : (
        <p>
          {user
            ? 'Completa tus preferencias para conocer por qué una comunidad puede interesarte.'
            : 'Estás explorando las comunidades por nombre. Inicia sesión para recibir sugerencias según tus preferencias.'}
        </p>
      )}
    </section>
  );
}

function DescriptionSearch(props) {
  const enabled =
    __LOCAL_DESCRIPTION_SEARCH__ &&
    import.meta.env.DEV &&
    ['http:', 'https:'].includes(window.location.protocol) &&
    /^(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])$/.test(window.location.hostname);
  if (enabled) return <LocalDescriptionSearch {...props} />;
  return (
    <details className="discovery-description-search">
      <summary>
        <span>Búsqueda por descripción</span>
        <span className="description-coming-badge">Próximamente</span>
      </summary>
      <div className="description-search-content">
        <p>Esta búsqueda todavía no está disponible.</p>
        <details className="description-search-examples">
          <summary>Ver preguntas de ejemplo</summary>
          <ul>
            <li>¿Qué iglesias tienen campamentos y un ministerio de jóvenes?</li>
            <li>¿Dónde puedo participar en evangelismo cerca de Providencia?</li>
            <li>¿Qué comunidades ofrecen formación bíblica los fines de semana?</li>
          </ul>
        </details>
      </div>
    </details>
  );
}

const descriptionMessages = {
  loading: 'Buscando iglesias…',
  empty: 'No encontramos iglesias con información suficiente para esta búsqueda.',
  reformulate:
    '¿Puedes precisar lo que buscas? Prueba con una comuna, actividad o creencia concreta.',
  unavailable: 'No pudimos completar la búsqueda. Puedes reintentar con la misma descripción.',
};

function LocalDescriptionSearch({ busy, description, onStart, onFinish, onRestore }) {
  const [client] = useState(() => createDescriptionClient());
  const [phrase, setPhrase] = useState('');
  const [view, setView] = useState({ status: 'idle', data: [] });
  const revision = useRef(0),
    pendingSequence = useRef(0);
  useEffect(
    () => () => {
      revision.current++;
      client.cancel();
    },
    [client],
  );

  function edit(event) {
    revision.current++;
    client.cancel();
    if (view.status === 'loading') onFinish(pendingSequence.current, []);
    setPhrase(event.target.value);
    setView({ status: 'idle', data: [] });
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || !phrase.trim() || view.status === 'loading') return;
    const sequence = onStart(phrase);
    pendingSequence.current = sequence;
    const id = ++revision.current,
      started = performance.now();
    setView({ status: 'loading', data: [] });
    const { status, data, diagnostic, message, suggestion } = await client.search(phrase);
    if (import.meta.env.DEV) {
      console.groupCollapsed('Búsqueda descriptiva · consulta ' + id);
      console.debug({
        consulta: phrase,
        estado: status,
        criterios: diagnostic?.criteria,
        intereses: diagnostic?.interests,
        pendientes: diagnostic?.pending,
        evidencia: diagnostic?.evidence,
        exploratorias: diagnostic?.exploratory,
        retenidas: diagnostic?.held,
        motivo: diagnostic?.reason || diagnostic?.code,
        tiemposMs: {
          interpretación: diagnostic?.interpretationMs,
          recuperación: diagnostic?.retrievalMs,
          total: Math.round(performance.now() - started),
        },
      });
      console.groupEnd();
    }
    if (id === revision.current && status !== 'superseded') {
      const evidence = new Map((diagnostic?.evidence || []).map((item) => [item.churchId, item]));
      const results = data.map((row) => {
        if (row.explanation?.trim()) return row;
        const match = evidence.get(row.churchId);
        return {
          ...row,
          explanation:
            publicMatchExplanation(match?.requirements, match?.topics) ||
            'El detalle de esta coincidencia no está disponible.',
        };
      });
      setView({ status, data: results, message, suggestion });
      onFinish(sequence, results);
    }
  }

  return (
    <details className="discovery-description-search">
      <summary>
        <span>Describe lo que buscas</span>
        <span className="description-coming-badge">Desarrollo local</span>
      </summary>
      <div className="description-search-content local-description">
        <form onSubmit={submit}>
          <label htmlFor="local-description-query">¿Qué buscas en una iglesia?</label>
          <input
            id="local-description-query"
            type="text"
            maxLength={1000}
            value={phrase}
            onChange={edit}
            required
          />
          <button
            className="primary"
            type="submit"
            disabled={busy}
            aria-disabled={busy || !phrase.trim() || view.status === 'loading'}
          >
            {view.status === 'unavailable' ? 'Reintentar' : 'Buscar'}
          </button>
        </form>
        <p className="local-description-status" role="status" aria-live="polite" aria-atomic="true">
          {view.status === 'results'
            ? view.data.length === 1
              ? '1 iglesia encontrada.'
              : view.data.length + ' iglesias encontradas.'
            : view.message || descriptionMessages[view.status] || ''}
        </p>
        {view.suggestion && (
          <button type="button" className="secondary" onClick={() => {
            setPhrase(view.suggestion);
            setView({status:'idle',data:[]});
            document.getElementById('local-description-query')?.focus();
          }}>Usar esta interpretación</button>
        )}
        {description && (
          <button
            type="button"
            className="secondary description-restore"
            disabled={busy}
            onClick={onRestore}
          >
            Volver a las sugerencias habituales
          </button>
        )}
      </div>
    </details>
  );
}
