import React, { useState } from 'react';
import { api } from './api';
import Loading from './Loading';
import { statuses } from './churchEditorConfig';
import { representativeRole } from './representativeRoles';
export function RoleScope({ permissions = [] }) {
  return (
    <p>
      {permissions.includes('church')
        ? 'Puedes editar la ficha y gestionar contenido, experiencias, visitas y equipo. Solo el administrador global designa administradores de iglesia.'
        : permissions.includes('content')
          ? 'Puedes editar comunidades vinculadas y eventos. Tu función no permite editar la ficha principal, gestionar el equipo ni atender visitas.'
          : permissions.includes('moderation')
            ? 'Puedes moderar experiencias y atender visitas autorizadas. No puedes editar la ficha, comunidades, eventos ni equipo.'
            : 'Puedes atender las visitas autorizadas. No puedes editar contenido ni gestionar el equipo.'}
    </p>
  );
}
const permissionLabels = {
  church: 'Ficha y equipo',
  content: 'Comunidades y eventos',
  moderation: 'Experiencias',
  visits: 'Visitas',
  team: 'Equipo',
};

function RepresentativeContents({ church, token, onOpenArea }) {
  const [data, setData] = useState(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(''),
    [loaded, setLoaded] = useState(false);
  async function load() {
    if (loaded || loading) return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ churchId: church._id, page: 1, limit: 5 });
      const [communities, events] = await Promise.all([
        api('/communities/manage?' + params, { token }),
        api('/events/manage?' + params, { token }),
      ]);
      setData({ communities: communities.data, events: events.data });
      setLoaded(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <details
      className="representative-content-preview"
      onToggle={(e) => {
        if (e.currentTarget.open) load();
      }}
    >
      <summary>Ver comunidades vinculadas y eventos</summary>
      {loading ? (
        <Loading label="Cargando contenido…" />
      ) : error ? (
        <p role="alert">
          {error}{' '}
          <button className="text-button" onClick={load}>
            Reintentar
          </button>
        </p>
      ) : (
        data && (
          <div className="representative-content-grid">
            <section>
              <h3>Comunidades vinculadas</h3>
              {data.communities.length ? (
                data.communities.map((c) => (
                  <p key={c._id}>
                    <strong>{c.name}</strong>
                    <span className="status-pill">
                      {c.status === 'published'
                        ? 'Publicada'
                        : c.status === 'archived'
                          ? 'Archivada'
                          : 'Borrador'}
                    </span>
                  </p>
                ))
              ) : (
                <p>Aún no hay comunidades vinculadas.</p>
              )}
              <button className="text-button" onClick={() => onOpenArea(church, 'communities')}>
                Administrar comunidades →
              </button>
            </section>
            <section>
              <h3>Eventos</h3>
              {data.events.length ? (
                data.events.map((e) => (
                  <p key={e._id}>
                    <strong>{e.title}</strong>
                    <span className="status-pill">
                      {e.publicationStatus === 'published'
                        ? 'Publicado'
                        : e.publicationStatus === 'archived'
                          ? 'Archivado'
                          : 'Borrador'}
                    </span>
                  </p>
                ))
              ) : (
                <p>Aún no hay eventos.</p>
              )}
              <button className="text-button" onClick={() => onOpenArea(church, 'events')}>
                Administrar eventos →
              </button>
            </section>
          </div>
        )
      )}
    </details>
  );
}
export default function RepresentativeAssignment({ church, token, onOpen, onOpenArea }) {
  const permissions = church.permissions || [],
    place = [church.location?.commune, church.location?.city].filter(Boolean).join(' · '),
    actions = [];
  if (permissions.includes('church'))
    actions.push(
      <button key="church" className="secondary" onClick={() => onOpen(church)}>
        Ficha y equipo
      </button>,
    );
  if (permissions.includes('content')) {
    actions.push(
      <button
        key="communities"
        className="secondary"
        onClick={() => onOpenArea(church, 'communities')}
      >
        Comunidades vinculadas
      </button>,
      <button key="events" className="secondary" onClick={() => onOpenArea(church, 'events')}>
        Eventos
      </button>,
    );
  }
  if (permissions.includes('moderation'))
    actions.push(
      <a key="experiences" className="secondary" href="#/administracion/experiencias">
        Experiencias
      </a>,
    );
  if (permissions.includes('visits'))
    actions.push(
      <a key="visits" className="secondary" href="#/administracion/visitas">
        Visitas
      </a>,
    );
  return (
    <article className="representative-assignment-card">
      <div className="representative-assignment-heading">
        <div>
          <span className="eyebrow">IGLESIA ASIGNADA</span>
          <h2>{church.identification.name}</h2>
          {place && <p>{place}</p>}
        </div>
        <span className="status-pill">
          {statuses[church.metadata.dataStatus]} · {church.active ? 'Activa' : 'Inactiva'}
        </span>
      </div>
      <div className="representative-assignment-role">
        <strong>{representativeRole(permissions)}</strong>
        <RoleScope permissions={permissions} />
        <div>
          {permissions.map((p) => (
            <span key={p}>{permissionLabels[p]}</span>
          ))}
        </div>
      </div>
      {church.publicationRequest?.status === 'pending' && (
        <p className="notice">
          {church.publicationRequest.verificationRequested ? 'Verificación' : 'Publicación'}{' '}
          pendiente de revisión.
        </p>
      )}
      <nav
        className="representative-assignment-actions"
        aria-label={'Áreas autorizadas para ' + church.identification.name}
      >
        {actions}
      </nav>
      {permissions.includes('content') && (
        <RepresentativeContents church={church} token={token} onOpenArea={onOpenArea} />
      )}
    </article>
  );
}
