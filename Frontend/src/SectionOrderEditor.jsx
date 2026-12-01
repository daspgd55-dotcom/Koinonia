import React from 'react';
import { churchSections, orderedSections } from './churchSectionOrder';
export default function SectionOrderEditor({ value, onChange }) {
  const order = orderedSections(value);
  function move(i, delta) {
    const next = [...order];
    [next[i], next[i + delta]] = [next[i + delta], next[i]];
    onChange(next);
  }
  return (
    <details className="section-order-editor">
      <summary>Orden del perfil público</summary>
      <p>
        Ordena los apartados de Sobre la iglesia. Los que no tengan información no se mostrarán.
      </p>
      <ol>
        {order.map((key, i) => (
          <li key={key}>
            <span>{churchSections[key]}</span>
            <button
              type="button"
              className="secondary"
              aria-label={'Subir ' + churchSections[key]}
              disabled={i === 0}
              onClick={() => move(i, -1)}
            >
              ↑
            </button>
            <button
              type="button"
              className="secondary"
              aria-label={'Bajar ' + churchSections[key]}
              disabled={i === order.length - 1}
              onClick={() => move(i, 1)}
            >
              ↓
            </button>
          </li>
        ))}
      </ol>
      <button
        type="button"
        className="text-button"
        onClick={() => onChange(Object.keys(churchSections))}
      >
        Restablecer orden
      </button>
    </details>
  );
}
