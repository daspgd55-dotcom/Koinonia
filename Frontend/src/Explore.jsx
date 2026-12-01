import { cardPhoto } from './mediaPlacement';
import './DiscoveryLayout.css';
import { imageProps } from './imageDelivery';
import Loading from './Loading';
import { imagePosition } from './Photos';
import ChurchDetail from './ChurchDetail';
import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { api } from './api';
import { catalog, denominationOptions } from './catalog';

const tagGroups = {
  activities: { label: 'Actividades', options: catalog.activities.map((v) => [v, v]) },
  ministries: { label: 'Ministerios', options: catalog.ministries.map((v) => [v, v]) },
  supports: {
    label: 'Accesibilidad y apoyos',
    options: [
      ['ramp', 'Rampa'],
      ['accessibleRestroom', 'Baño accesible'],
      ['elevator', 'Ascensor'],
      ['signLanguage', 'Lengua de señas'],
      ['airConditioning', 'Aire acondicionado'],
      ['kitchen', 'Cocina'],
    ],
  },
};
const filterValue = (k, v) =>
  tagGroups[k]
    ? v.map((id) => tagGroups[k].options.find(([key]) => key === id)?.[1]).join(', ')
    : k === 'images'
      ? 'Sí'
      : k === 'keywords'
        ? v.join(', ')
        : v;

const empty = {
  keywords: [],
  conceptMode: 'all',
  q: '',
  commune: '',
  branch: '',
  denomination: '',
  day: '',
  activities: [],
  ministries: [],
  supports: [],
  images: '',
  doctrine: '',
  language: '',
  radius: 10,
};
const days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const coords = (c) => {
  const p = c.location?.coordinates?.coordinates;
  return p?.length === 2 && p.every(Number.isFinite) ? [p[1], p[0]] : null;
};
const name = (c) => c.identification?.name || 'Comunidad';
const safeUrl = (value) => {
  try {
    const u = new URL(value);
    return ['https:', 'http:'].includes(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
};
function Alert({ children }) {
  return children ? (
    <div className="notice error" role="alert">
      {children}
    </div>
  ) : null;
}
function Art() {
  return (
    <div className="church-art" aria-hidden="true">
      <span>✝</span>
      <i />
      <small>KOINONÍA · COMUNIDADES</small>
    </div>
  );
}
function MapView({ churches }) {
  const node = useRef(null),
    [error, setError] = useState(false);
  useEffect(() => {
    const map = L.map(node.current, {
        scrollWheelZoom: false,
        zoomAnimation: false,
        fadeAnimation: false,
        markerZoomAnimation: false,
      }).setView([-33.45, -70.65], 11),
      points = [];
    L.tileLayer(
      import.meta.env.VITE_MAP_TILES || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      },
    )
      .on('tileerror', () => setError(true))
      .addTo(map);
    churches.forEach((c) => {
      const p = coords(c);
      if (!p) return;
      points.push(p);
      const link = document.createElement('a');
      link.href = '#/iglesia/' + c._id;
      link.textContent = name(c);
      L.marker(p, {
        icon: L.divIcon({
          className: 'church-pin',
          html: '✝',
          iconSize: [32, 38],
          iconAnchor: [16, 38],
        }),
      })
        .addTo(map)
        .bindPopup(link);
    });
    if (points.length) map.fitBounds(points, { padding: [35, 35], maxZoom: 14, animate: false });
    return () => map.remove();
  }, [churches]);
  return (
    <>
      <div className="church-map" ref={node} aria-label="Mapa de las comunidades de esta página" />
      {error && (
        <Alert>
          El fondo del mapa no está disponible. Puedes consultar las comunidades en la lista.
        </Alert>
      )}
      <p className="map-note">
        Mapa de esta página: {churches.filter(coords).length} de {churches.length} comunidades con
        coordenadas. Cartografía externa de OpenStreetMap.
      </p>
    </>
  );
}
function Select({ label, value, options, onChange }) {
  return (
    <label>
      {label}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Sin filtro</option>
        {options.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
}
function Card({ church: c }) {
  const photos = (c.media || []).filter((x) => x.type === 'image' && safeUrl(x.url)),
    photo = cardPhoto(photos),
    [failed, setFailed] = useState(false);
  const meeting = (c.meetings || [])
      .flatMap((m) => (m.schedule || []).map((t) => ({ ...t, type: m.type })))
      .find((t) => t.day && t.startTime),
    activities = (c.community?.activities || []).slice(0, 2);
  return (
    <article className="church-card">
      {photo && !failed ? (
        <img
          className="search-card-photo"
          {...imageProps(photo.url, 640, '(max-width:700px) 100vw, 40vw')}
          decoding="async"
          alt={photo.title || 'Presentación de ' + name(c)}
          style={imagePosition(photo)}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <Art />
      )}
      <div className="church-card-body">
        <span className="church-tag">
          {c.christianIdentity?.denomination || 'Denominación sin informar'}
        </span>
        <h3>{name(c)}</h3>
        <p>
          {[c.location?.address, c.location?.commune].filter(Boolean).join(', ') ||
            'Ubicación sin informar'}
        </p>
        {Number.isFinite(c.distanceMeters) && (
          <p className="distance">A {(c.distanceMeters / 1000).toFixed(1)} km en línea recta</p>
        )}
        <p className="search-card-meeting">
          {meeting
            ? `${meeting.type} · ${meeting.day} ${meeting.startTime}`
            : 'Horario sin informar'}
        </p>
        {activities.length > 0 && (
          <div className="search-card-activities">
            {activities.map((x) => (
              <span key={x}>{x}</span>
            ))}
          </div>
        )}
        <small>
          {c.metadata?.testData
            ? 'Datos de prueba'
            : c.metadata?.dataStatus === 'verified'
              ? 'Ficha verificada'
              : 'Ficha publicada'}
        </small>
        <a className="secondary full" href={'#/iglesia/' + c._id}>
          Ver comunidad<span className="sr-only"> {name(c)}</span> →
        </a>
      </div>
    </article>
  );
}
export default function Explore({ route, user }) {
  const [form, setForm] = useState({ ...empty }),
    [query, setQuery] = useState({ ...empty }),
    [page, setPage] = useState(1),
    [location, setLocation] = useState(null);
  const [result, setResult] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(true),
    [geoBusy, setGeoBusy] = useState(false),
    [geoError, setGeoError] = useState(''),
    [view, setView] = useState('list'),
    [retry, setRetry] = useState(0);
  const [keyword, setKeyword] = useState('');
  function addKeyword() {
    const value = keyword.trim();
    if (!value || form.keywords.length >= 30) return;
    if (
      !form.keywords.some((item) => item.localeCompare(value, 'es', { sensitivity: 'base' }) === 0)
    )
      change('keywords', [...form.keywords, value]);
    setKeyword('');
  }
  const [filtersOpen, setFiltersOpen] = useState(false);
  const searchScroll = useRef(0),
    seenSearch = useRef(false);
  const request = useRef(0),
    gps = useRef(0),
    active = route === '/explorar',
    id = route.startsWith('/iglesia/') ? route.slice(9).split('?')[0] : null;
  useEffect(() => {
    if (!active) return;
    const restore = seenSearch.current;
    seenSearch.current = true;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (restore) window.scrollTo({ top: searchScroll.current, behavior: 'instant' });
      });
    });
    const remember = () => {
      searchScroll.current = window.scrollY;
    };
    const leaving = (e) => {
      if (e.target.closest('a[href^="#/"]')) remember();
    };
    window.addEventListener('scroll', remember, { passive: true });
    document.addEventListener('click', leaving, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', remember);
      document.removeEventListener('click', leaving, true);
    };
  }, [active]);
  useEffect(
    () => () => {
      gps.current++;
    },
    [],
  );
  useEffect(() => {
    reset();
  }, [user?.id]);
  useEffect(() => {
    const controller = new AbortController(),
      sequence = ++request.current;
    setBusy(true);
    setError('');
    const params = new URLSearchParams({ page, limit: 12, view: 'card' });
    Object.entries(query).forEach(([k, v]) => {
      if (k === 'conceptMode' && query.keywords.length < 2) return;
      if (Array.isArray(v)) v.forEach((tag) => params.append(k, tag));
      else if (k !== 'radius' && v) params.set(k, v);
    });
    if (query.location) {
      params.delete('location');
      params.set('lat', query.location.lat);
      params.set('lng', query.location.lng);
      params.set('radius', query.radius);
    }
    api('/churches/search?' + params, { signal: controller.signal })
      .then((data) => {
        if (request.current === sequence) setResult(data);
      })
      .catch((e) => {
        if (request.current === sequence) setError(e.message);
      })
      .finally(() => {
        if (request.current === sequence) setBusy(false);
      });
    return () => {
      request.current++;
      controller.abort();
    };
  }, [query, page, retry]);
  function change(k, v) {
    setForm((f) => ({ ...f, [k]: v, ...(k === 'branch' ? { denomination: '' } : {}) }));
  }
  function search(e) {
    e?.preventDefault();
    setPage(1);
    setQuery({ ...form, location, sort: query.sort });
    setFiltersOpen(false);
  }
  function locate() {
    const current = ++gps.current;
    setGeoError('');
    setGeoBusy(true);
    if (!navigator.geolocation) {
      setGeoError('Este navegador no ofrece ubicación. Puedes buscar por comuna.');
      setGeoBusy(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (current !== gps.current) return;
        setLocation({
          lat: Number(p.coords.latitude.toFixed(3)),
          lng: Number(p.coords.longitude.toFixed(3)),
        });
        setGeoBusy(false);
      },
      () => {
        if (current !== gps.current) return;
        setGeoError('No pudimos obtener tu ubicación. Revisa el permiso o busca por comuna.');
        setGeoBusy(false);
      },
      { timeout: 10000, maximumAge: 60000, enableHighAccuracy: false },
    );
  }
  function reset() {
    setKeyword('');
    gps.current++;
    setGeoBusy(false);
    setGeoError('');
    setLocation(null);
    setForm({ ...empty });
    setQuery({ ...empty });
    setPage(1);
  }
  if (id) return <ChurchDetail key={id} id={id} discovery={route.includes('origen=descubrir')} />;
  if (!active) return null;
  const dirty =
    Object.keys(empty).some(
      (k) => (k !== 'radius' || location) && JSON.stringify(form[k]) !== JSON.stringify(query[k]),
    ) || JSON.stringify(location) !== JSON.stringify(query.location || null);
  function removeFilter(k) {
    if (k === 'location') {
      gps.current++;
      setGeoBusy(false);
      setGeoError('');
      setLocation(null);
      setQuery((q) => ({ ...q, location: null, sort: 'name' }));
    } else {
      const clear = { [k]: empty[k], ...(k === 'branch' ? { denomination: '' } : {}) };
      setForm((f) => ({ ...f, ...clear }));
      setQuery((q) => ({ ...q, ...clear }));
    }
    setPage(1);
  }
  const filterLabels = {
    q: 'Nombre',
    keywords: 'Palabras clave',
    activities: 'Actividades',
    ministries: 'Ministerios',
    supports: 'Apoyos',
    images: 'Con imágenes',
    commune: 'Comuna',
    branch: 'Rama',
    denomination: 'Denominación',
    day: 'Día',
    activity: 'Actividad',
    doctrine: 'Doctrina',
    language: 'Idioma',
  };

  const applied = Object.entries(query).filter(
      ([k, v]) => !['radius', 'location', 'sort', 'conceptMode'].includes(k) && v?.length,
    ),
    filterCount = applied.length + Number(!!query.location);
  return (
    <main className="explore">
      <section className="explore-hero">
        <h1>Buscar iglesias</h1>
        <p>Encuentra comunidades por nombre, ubicación y lo que te interesa.</p>
        <form className="search-bar" onSubmit={search}>
          <label>
            <span className="sr-only">Nombre de iglesia o comunidad</span>
            <input
              maxLength={200}
              placeholder="Nombre de iglesia o comunidad"
              value={form.q}
              onChange={(e) => change('q', e.target.value)}
            />
          </label>
          <button className="primary" disabled={geoBusy}>
            Buscar comunidades →
          </button>
        </form>
      </section>
      <div className="explore-body">
        {user && user.onboarding?.status !== 'completed' && (
          <div className="explore-resume">
            Tu búsqueda puede empezar ahora. <a href="#/encuesta">Continuar encuesta →</a>
          </div>
        )}
        <div className="explore-layout">
          <aside className="search-filter-tools">
            <details
              className="filter-panel"
              open={filtersOpen}
              onToggle={(e) => setFiltersOpen(e.currentTarget.open)}
            >
              <summary>
                Filtros
                {filterCount > 0
                  ? ` · ${filterCount} ${filterCount === 1 ? 'activo' : 'activos'}`
                  : ''}
              </summary>
              <form onSubmit={search}>
                <div className="keyword-filter">
                  <label>
                    Palabras clave
                    <input
                      maxLength={200}
                      value={keyword}
                      onChange={(e) => setKeyword(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addKeyword();
                        }
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="secondary"
                    disabled={!keyword.trim() || form.keywords.length >= 30}
                    onClick={addKeyword}
                  >
                    Añadir
                  </button>
                  <div className="search-chips">
                    {form.keywords.map((word) => (
                      <button
                        key={word}
                        type="button"
                        aria-label={'Quitar ' + word}
                        onClick={() =>
                          change(
                            'keywords',
                            form.keywords.filter((k) => k !== word),
                          )
                        }
                      >
                        {word} ×
                      </button>
                    ))}
                  </div>
                  {form.keywords.length > 1 && (
                    <label className="concept-mode">
                      <input
                        type="checkbox"
                        checked={form.conceptMode === 'all'}
                        onChange={(e) => change('conceptMode', e.target.checked ? 'all' : 'any')}
                      />
                      Exigir todos los conceptos
                    </label>
                  )}
                </div>
                <label>
                  Comuna
                  <input
                    list="search-communes"
                    maxLength={200}
                    placeholder="Cualquier comuna"
                    value={form.commune}
                    onChange={(e) => change('commune', e.target.value)}
                  />
                </label>
                <datalist id="search-communes">
                  {catalog.communes.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </datalist>
                <button
                  type="button"
                  className="secondary full"
                  onClick={locate}
                  disabled={geoBusy}
                >
                  {geoBusy ? (
                    <Loading inline label="Buscando ubicación…" />
                  ) : location ? (
                    'Actualizar mi ubicación'
                  ) : (
                    'Usar mi ubicación'
                  )}
                </button>
                {location && (
                  <>
                    <p className="map-note">Ubicación aproximada activada para esta búsqueda.</p>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => {
                        gps.current++;
                        setLocation(null);
                        setQuery((q) => ({ ...q, location: null, sort: 'name' }));
                        setPage(1);
                      }}
                    >
                      Desactivar ubicación
                    </button>
                  </>
                )}
                <Alert>{geoError}</Alert>
                <div className="distance-filter">
                  <label>
                    Distancia máxima: {form.radius} km
                    <input
                      type="range"
                      min="1"
                      max="50"
                      value={form.radius}
                      disabled={!location}
                      onChange={(e) => change('radius', Number(e.target.value))}
                    />
                  </label>
                  {!location && <small>Activa tu ubicación para filtrar por distancia.</small>}
                </div>
                <Select
                  label="Rama"
                  value={form.branch}
                  options={catalog.branches}
                  onChange={(v) => change('branch', v)}
                />
                <Select
                  label="Denominación"
                  value={form.denomination}
                  options={denominationOptions(form.branch ? [form.branch] : [])}
                  onChange={(v) => change('denomination', v)}
                />
                <Select
                  label="Día de reunión"
                  value={form.day}
                  options={days}
                  onChange={(v) => change('day', v)}
                />
                {Object.entries(tagGroups).map(([key, { label, options }]) => (
                  <details className="facet-group" key={key}>
                    <summary>
                      {label}
                      {form[key].length ? ' · ' + form[key].length : ''}
                    </summary>
                    <div className="facet-options">
                      {options.map(([id, title]) => (
                        <label key={id}>
                          <input
                            type="checkbox"
                            checked={form[key].includes(id)}
                            onChange={(e) =>
                              change(
                                key,
                                e.target.checked
                                  ? [...form[key], id]
                                  : form[key].filter((x) => x !== id),
                              )
                            }
                          />
                          {title}
                        </label>
                      ))}
                    </div>
                  </details>
                ))}
                <div className="facet-options">
                  <label>
                    <input
                      type="checkbox"
                      checked={!!form.images}
                      onChange={(e) => change('images', e.target.checked ? 'yes' : '')}
                    />
                    Con imágenes
                  </label>
                </div>
                <details>
                  <summary>Más filtros</summary>
                  <Select
                    label="Doctrina o práctica"
                    value={form.doctrine}
                    options={catalog.doctrinalTags}
                    onChange={(v) => change('doctrine', v)}
                  />
                  <Select
                    label="Idioma"
                    value={form.language}
                    options={catalog.languages}
                    onChange={(v) => change('language', v)}
                  />
                </details>
                <p className="map-note">
                  Aquí eliges los filtros. Para recibir sugerencias según tu perfil, visita{' '}
                  <a href="#/descubrir">Para ti</a>.
                </p>
                {dirty && (
                  <p className="search-pending" role="status">
                    Tienes cambios sin aplicar
                  </p>
                )}
                <div className="filter-actions">
                  <button className="primary" disabled={geoBusy}>
                    Aplicar filtros
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    onClick={reset}
                    aria-label="Limpiar búsqueda y filtros"
                  >
                    <span aria-hidden="true">↺</span> Limpiar
                  </button>
                </div>
              </form>
            </details>
          </aside>
          <section className="search-results" aria-label="Resultados" aria-busy={busy}>
            <div className="results-heading">
              <div>
                <h2>Resultados</h2>
                <p role="status">
                  {busy ? (
                    <Loading inline label="Buscando comunidades…" />
                  ) : error ? (
                    'Búsqueda no disponible'
                  ) : (
                    `${result?.pagination.total || 0} ${result?.pagination.total === 1 ? 'comunidad encontrada' : 'comunidades encontradas'}`
                  )}
                </p>
              </div>
              <div className="view-switch">
                <button aria-pressed={view === 'list'} onClick={() => setView('list')}>
                  Lista
                </button>
                <button aria-pressed={view === 'map'} onClick={() => setView('map')}>
                  Mapa
                </button>
              </div>
            </div>
            <div className="search-toolbar">
              <label className="search-sort">
                Ordenar por
                <select
                  aria-label="Ordenar por"
                  value={query.sort || (query.location ? 'distance' : 'name')}
                  onChange={(e) => {
                    setQuery((q) => ({ ...q, sort: e.target.value }));
                    setPage(1);
                  }}
                >
                  <option value="name">Nombre</option>
                  <option value="distance" disabled={!query.location}>
                    Cercanía
                  </option>
                </select>
              </label>
              {query.location ? (
                <small>Distancias aproximadas en línea recta.</small>
              ) : (
                <small>Activa y aplica tu ubicación para ordenar por cercanía.</small>
              )}
            </div>
            <div className="applied-filters search-chips" aria-label="Filtros aplicados">
              {applied.map(([k, v]) => (
                <button
                  key={k}
                  onClick={() => removeFilter(k)}
                  aria-label={`Quitar filtro ${filterLabels[k]}: ${filterValue(k, v)}`}
                >
                  {filterLabels[k]}: {filterValue(k, v)} <span aria-hidden="true">×</span>
                </button>
              ))}
              {query.location && (
                <button
                  onClick={() => removeFilter('location')}
                  aria-label="Quitar filtro de distancia"
                >
                  Hasta {query.radius} km <span aria-hidden="true">×</span>
                </button>
              )}
            </div>
            {busy && result && (
              <p className="map-note" role="status">
                Actualizando resultados; se conserva la selección anterior mientras carga.
              </p>
            )}
            {dirty && (
              <p className="search-pending">
                Hay cambios pendientes. Pulsa Buscar comunidades o Aplicar filtros.
              </p>
            )}
            {view === 'map' && (
              <p className="search-map-scope" role="note">
                El mapa muestra solo esta página: {result?.data.filter(coords).length || 0}{' '}
                comunidades con ubicación de {result?.data.length || 0} en la página, de un total de{' '}
                {result?.pagination.total || 0} resultados. Cambia de página para ver otras
                ubicaciones.
              </p>
            )}
            <Alert>{error}</Alert>
            {error ? (
              <button className="secondary" onClick={() => setRetry((v) => v + 1)}>
                Reintentar búsqueda
              </button>
            ) : busy && !result ? (
              <div className="search-loading">
                <Loading label="Consultando comunidades…" />
              </div>
            ) : !result?.data.length ? (
              <div className="empty-results">
                <h3>No encontramos coincidencias</h3>
                <p>
                  Prueba ampliar la distancia o quitar algún filtro. Un dato sin informar no permite
                  confirmar una coincidencia.
                </p>
                <button className="secondary" onClick={reset}>
                  Ver todas las comunidades
                </button>
              </div>
            ) : (
              <>
                {view === 'map' && <MapView churches={result.data} />}
                <div className={'church-grid ' + (view === 'map' ? 'map-list' : '')}>
                  {result.data.map((c) => (
                    <Card key={c._id} church={c} />
                  ))}
                </div>
                <div className="pagination" hidden={result.pagination.pages <= 1}>
                  <button
                    className="secondary"
                    disabled={page === 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Anterior
                  </button>
                  <span>
                    Página {page} de {result.pagination.pages}
                  </span>
                  <button
                    className="secondary"
                    disabled={page >= result.pagination.pages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Siguiente
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
