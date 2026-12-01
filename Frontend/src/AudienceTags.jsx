import React, { useState } from 'react';
import { catalog } from './catalog';
import './AdminFormRefinement.css';
export default function AudienceTags({ value, onChange }) {
  const [custom, setCustom] = useState(''),
    [error, setError] = useState(''),
    options = [...new Set([...catalog.targetGroups, ...value])];
  function add() {
    const label = custom.trim();
    if (!label) return;
    if (value.some((v) => v.toLocaleLowerCase() === label.toLocaleLowerCase())) {
      setError('Ese público ya está seleccionado.');
      return;
    }
    if (value.length >= 50) {
      setError('Puedes seleccionar hasta 50 públicos.');
      return;
    }
    onChange([...value, label]);
    setCustom('');
    setError('');
  }
  return (
    <fieldset className="audience-tags">
      <legend>Público destinatario</legend>
      <p>Selecciona los grupos a los que se dirige. Puedes añadir otros.</p>
      <div className="choices">
        {options.map((label) => (
          <button
            type="button"
            key={label}
            aria-pressed={value.includes(label)}
            disabled={!value.includes(label) && value.length >= 50}
            onClick={() => {
              onChange(
                value.includes(label) ? value.filter((v) => v !== label) : [...value, label],
              );
              setError('');
            }}
          >
            {label}
            <span aria-hidden="true">{value.includes(label) ? '✓' : '+'}</span>
          </button>
        ))}
      </div>
      <div className="audience-custom">
        <label>
          Otro público
          <input
            maxLength={200}
            value={custom}
            onChange={(e) => {
              setCustom(e.target.value);
              setError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
          />
        </label>
        <button
          type="button"
          className="secondary"
          disabled={!custom.trim() || value.length >= 50}
          onClick={add}
        >
          Añadir público
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
export function focusPending(id) {
  const field = document.getElementById(id);
  if (!field) return;
  let parent = field.parentElement;
  while (parent) {
    if (parent.tagName === 'DETAILS') parent.open = true;
    parent = parent.parentElement;
  }
  requestAnimationFrame(() => {
    field.focus({ preventScroll: true });
    field.scrollIntoView({ block: 'center', behavior: 'instant' });
  });
}
