import PersonalEmpty from './PersonalEmpty';
import Loading from './Loading';
import { contrast } from './comparison';
import React, { useEffect, useState } from 'react';
import { api, storage } from './api';
import ChurchDetail from './ChurchDetail';
import { catalog } from './catalog';

// Oculta para el lanzamiento; la lógica de comparación se conserva para la futura integración LLM.
const comparisonUiEnabled = false;
const missing = 'Sin información publicada',
  list = (v) => (v?.length ? v.join(' · ') : missing);
const comparison = [
  [
    'Ubicación',
    (c) => [c.location?.address, c.location?.commune].filter(Boolean).join(', ') || missing,
  ],
  ['Rama', (c) => c.christianIdentity?.branch || missing],
  ['Denominación', (c) => c.christianIdentity?.denomination || missing],
  ['Creencias y prácticas', (c) => list(c.doctrine?.characteristics)],
  [
    'Reuniones',
    (c) =>
      list([...new Set([...(c.meetingTypes || []), ...(c.meetings || []).map((m) => m.type)])]),
  ],
  [
    'Horarios',
    (c) =>
      list(
        (c.meetings || []).flatMap((m) =>
          (m.schedule || []).map((s) => [m.type, s.day, s.startTime].filter(Boolean).join(' · ')),
        ),
      ),
  ],
  ['Actividades', (c) => list(c.community?.activities)],
  ['Estilos musicales', (c) => list(c.community?.musicalStyles)],
  ['Estilo cultural', (c) => catalog.culturalStyles[c.community?.culturalStyle] || missing],
  [
    'Accesibilidad para personas con movilidad reducida',
    (c) =>
      ({ yes: 'Disponible', no: 'No disponible', partial: 'Parcial', unknown: missing })[
        c.location?.accessibilityLevel
      ] ||
      (c.location?.accessibility === true
        ? 'Disponible'
        : c.location?.accessibility === false
          ? 'No disponible'
          : missing),
  ],
  ['Primera visita', (c) => c.firstVisit?.instructions || missing],
];
const normalize = (v) =>
  v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
export default function Saved({ token, user, route }) {
  useEffect(() => {
    if (!comparisonUiEnabled && route.startsWith('/guardadas/comparar'))
      location.replace('#/guardadas');
  }, [route]);
  const key = 'koinonia-saved-view-' + user.id,
    initial = storage.get(key) || {},
    [rows, setRows] = useState([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(''),
    [retry, setRetry] = useState(0),
    [query, setQuery] = useState(initial.query || ''),
    [sort, setSort] = useState(initial.sort || 'recent'),
    [selected, setSelected] = useState(
      Array.isArray(initial.selected) ? initial.selected.slice(0, 3) : [],
    );
  useEffect(() => {
    storage.set(key, { query, sort, selected });
  }, [key, query, sort, selected]);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    (async () => {
      try {
        const all = [];
        let page = 1,
          total = Infinity;
        while (all.length < total) {
          const r = await api('/users/me/interactions?type=saved&limit=100&page=' + page++, {
            token,
          });
          if (!alive) return;
          all.push(...r.data);
          total = r.pagination.total;
          if (!r.data.length) break;
        }
        setRows(all);
        setSelected((old) => old.filter((id) => all.some((r) => r.church?._id === id)));
      } catch (e) {
        if (alive) setError(e.message);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [token, retry, route]);
  async function remove(row) {
    const id = row.churchId || row.church?._id;
    setBusy(id);
    setError('');
    setMessage('');
    try {
      await api('/interactions/' + id, { token, method: 'DELETE' });
      setRows((old) => old.filter((r) => r._id !== row._id));
      setSelected((old) => old.filter((x) => x !== id));
      setMessage('Comunidad retirada de tus guardadas.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }
  function toggle(id) {
    setSelected((old) =>
      old.includes(id) ? old.filter((x) => x !== id) : old.length < 3 ? [...old, id] : old,
    );
  }
  const selectedChurches = selected
      .map((id) => rows.find((r) => r.church?._id === id)?.church)
      .filter(Boolean),
    comparing = comparisonUiEnabled && route === '/guardadas/comparar';
  const filtered = rows
    .filter(
      (r) =>
        !query ||
        normalize(
          [
            r.church?.identification?.name,
            r.church?.location?.commune,
            r.church?.christianIdentity?.denomination,
            !r.church ? 'Comunidad no disponible' : '',
          ].join(' '),
        ).includes(normalize(query)),
    )
    .sort((a, b) =>
      sort === 'name'
        ? (a.church?.identification?.name || '').localeCompare(
            b.church?.identification?.name || '',
            'es',
          )
        : new Date(b.updatedAt) - new Date(a.updatedAt),
    );
  if (route.startsWith('/guardadas/iglesia/'))
    return (
      <main className="saved-page personal-page">
        <ChurchDetail key={route} id={route.split('/')[3]} saved />
      </main>
    );
  return (
    <main className="saved-page personal-page">
      <a href="#/perfil">← Mi perfil</a>
      <span className="eyebrow">TU SELECCIÓN PERSONAL</span>
      <h1>{comparing ? 'Comparar comunidades' : 'Iglesias guardadas'}</h1>
      <p>
        {comparing
          ? 'Revisa sus características publicadas para preparar tu visita.'
          : 'Reencuentra las comunidades que te interesan y consulta sus fichas.'}
      </p>
      {error && (
        <div className="notice error" role="alert">
          {error}
          <button className="text-button" onClick={() => setRetry((n) => n + 1)}>
            Reintentar guardadas
          </button>
        </div>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      {loading ? (
        <Loading label="Cargando tus comunidades…" />
      ) : comparing ? (
        <>
          <a className="secondary" href="#/guardadas">
            Volver a mi selección
          </a>
          {selectedChurches.length < 2 ? (
            <p>Selecciona al menos dos comunidades disponibles para comparar.</p>
          ) : (
            <>
              <p className="map-note">
                Se contrastan datos declarados, sin clasificar comunidades ni valorar su calidad
                espiritual. Sin información publicada no significa que la característica esté
                ausente.
              </p>
              <p className="map-note">
                Desplázate horizontalmente en la tabla para ver todas las comunidades.
              </p>
              <div
                className="saved-comparison"
                role="region"
                aria-label="Comparación de comunidades"
                tabIndex={0}
              >
                <table>
                  <caption>Características de las comunidades seleccionadas</caption>
                  <thead>
                    <tr>
                      <th scope="col">Característica</th>
                      {selectedChurches.map((c) => (
                        <th scope="col" key={c._id}>
                          <a href={'#/guardadas/iglesia/' + c._id}>{c.identification.name}</a>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {comparison.map(([label, value]) => {
                      const values = selectedChurches.map(value),
                        result = contrast(
                          values,
                          [
                            'Creencias y prácticas',
                            'Reuniones',
                            'Actividades',
                            'Estilos musicales',
                          ].includes(label),
                        );
                      return (
                        <tr key={label}>
                          <th scope="row">
                            {label}
                            <div className="comparison-signals">
                              {result.labels.map((t) => (
                                <span key={t}>{t}</span>
                              ))}
                            </div>
                            {result.shared.length > 0 && (
                              <small>En común: {result.shared.join(' · ')}</small>
                            )}
                          </th>
                          {selectedChurches.map((c, i) => (
                            <td key={c._id}>{values[i]}</td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      ) : !rows.length && !error ? (
        <PersonalEmpty
          title="Aún no tienes iglesias guardadas"
          href="#/descubrir"
          action="Ir a Para ti"
        >
          Pulsa Guardar en las comunidades que quieras volver a consultar.
        </PersonalEmpty>
      ) : (
        <>
          <div className="saved-tools">
            <label>
              Buscar en guardadas
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Nombre, comuna o denominación"
              />
            </label>
            <label>
              Ordenar
              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="recent">Guardadas recientemente</option>
                <option value="name">Nombre de comunidad</option>
              </select>
            </label>
          </div>
          {comparisonUiEnabled && (
            <div className="saved-selection">
              <p role="status">
                {selected.length} de 3 {selected.length === 1 ? 'seleccionada' : 'seleccionadas'}{' '}
                para comparar
              </p>
              <button
                className="primary"
                disabled={selected.length < 2 || !!busy}
                onClick={() => {
                  location.hash = '/guardadas/comparar';
                }}
              >
                Comparar seleccionadas
              </button>
              <button
                className="text-button"
                disabled={!selected.length}
                onClick={() => setSelected([])}
              >
                Limpiar selección
              </button>
            </div>
          )}
          <p>
            {filtered.length} de {rows.length} {rows.length === 1 ? 'comunidad' : 'comunidades'}
          </p>
          {!filtered.length && (
            <p>
              No hay coincidencias.{' '}
              <button className="text-button" onClick={() => setQuery('')}>
                Limpiar búsqueda
              </button>
            </p>
          )}
          <div className="saved-grid">
            {filtered.map((row) => {
              const c = row.church,
                id = row.churchId || c?._id,
                photo =
                  c?.media?.find((m) => m.type === 'image' && m.category === 'banner') ||
                  c?.media?.find((m) => m.type === 'image');
              return (
                <article className="saved-card" key={row._id}>
                  {photo && /^https?:\/\//i.test(photo.url) && (
                    <img
                      src={photo.url}
                      alt=""
                      loading="lazy"
                      style={{
                        objectPosition: (photo.focalX ?? 50) + '% ' + (photo.focalY ?? 50) + '%',
                      }}
                    />
                  )}
                  <div>
                    <h2>{c?.identification?.name || 'Comunidad no disponible'}</h2>
                    {c ? (
                      <>
                        <p>
                          {[c.location?.commune, c.christianIdentity?.denomination]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        <a href={'#/guardadas/iglesia/' + id}>Ver ficha completa</a>
                        {comparisonUiEnabled && (
                          <label className="check-option">
                            <input
                              type="checkbox"
                              aria-label={'Comparar ' + c.identification.name}
                              checked={selected.includes(id)}
                              disabled={(!selected.includes(id) && selected.length >= 3) || !!busy}
                              onChange={() => toggle(id)}
                            />
                            Seleccionar para comparar
                          </label>
                        )}
                      </>
                    ) : (
                      <p>Esta ficha ya no está publicada. Puedes retirarla de tu selección.</p>
                    )}
                    <button
                      className="text-button"
                      disabled={!!busy}
                      onClick={() => remove(row)}
                      aria-label={
                        'Retirar ' + (c?.identification?.name || 'comunidad no disponible')
                      }
                    >
                      {busy === id ? 'Retirando…' : 'Retirar de guardadas'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </main>
  );
}
