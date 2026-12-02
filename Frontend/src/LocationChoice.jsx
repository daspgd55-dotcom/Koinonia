import Loading from './Loading';
import React from 'react';
import './LocationChoice.css';
export default function LocationChoice({ draft, locating, error, onToggle, onPrefer, onRetry }) {
  const source = draft.values.locationSource || 'none',
    active = source !== 'none',
    reference = source === 'device' ? 'la ubicación de tu dispositivo' : 'tu dirección',
    radius = draft.states.radiusKm === 'answered' && draft.values.radiusKm;
  return (
    <>
      <label className="check-option">
        <input type="checkbox" checked={active || locating} onChange={(e) => onToggle(e.target.checked)} />
        <span>Activar ubicación</span>
      </label>
      {(active || locating || error) && (
        <div className="address-reference">
          <label className="check-option">
            <input
              type="checkbox"
              checked={source === 'address'}
              onChange={(e) => onPrefer(e.target.checked)}
            />
            <span>Preferir mi dirección en lugar de mi ubicación actual</span>
          </label>
          {locating && <Loading inline label="Obteniendo tu ubicación actual…" />}
          {error && <p className="notice error" role="alert">{error}</p>}
          {error && <button type="button" className="text-button" onClick={() => onToggle(false)}>Continuar solo con mi comuna</button>}
          {!locating && source !== 'address' && <button type="button" className="text-button" onClick={onRetry}>
            {error ? 'Reintentar' : 'Actualizar ubicación actual'}
          </button>}
        </div>
      )}
      {!locating && <p className="help" aria-live="polite">
        {active ? (radius ? `Buscaremos hasta ${radius} km desde ${reference}.` : `Usaremos ${reference} como referencia.`)
          : draft.values.commune ? `Comuna de búsqueda: ${draft.values.commune}.` : 'Puedes buscar por comuna sin activar la ubicación.'}
        {source === 'address' && ' Comprobaremos la dirección al guardar.'}
      </p>}
    </>
  );
}
