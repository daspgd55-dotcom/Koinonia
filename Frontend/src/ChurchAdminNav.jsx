import React from 'react';
import './ChurchAdminNav.css';
export default function ChurchAdminNav({ active, busy, onSelect, title, meta, permissions }) {
  return (
    <>
      <div className="church-admin-heading">
        <span className="eyebrow">ADMINISTRACIÓN DE COMUNIDAD</span>
        <h1>{title}</h1>
        {meta && <p>{meta}</p>}
      </div>
      <nav className="admin-area-nav linked-subnav" aria-label="Administración de esta iglesia">
        {[
          ['church', 'Ficha de la iglesia'],
          ['communities', 'Comunidades vinculadas'],
          ['events', 'Eventos'],
        ]
          .filter(
            ([key]) =>
              !permissions || permissions.includes(key === 'church' ? 'church' : 'content'),
          )
          .map(([key, label]) => (
            <button
              key={key}
              type="button"
              disabled={busy}
              aria-current={active === key ? 'page' : undefined}
              onClick={() => onSelect(key)}
            >
              {label}
            </button>
          ))}
      </nav>
    </>
  );
}
