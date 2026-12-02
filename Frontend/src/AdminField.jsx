import LocationInput from './LocationInput';
import React, { useState } from 'react';
export default function Field({ spec, value, onChange, emptyLabel = 'Sin información' }) {
  const [path, label, type = 'text', options] = spec,
    [custom, setCustom] = useState(''),
    listId = 'options-' + path.replaceAll('.', '-');
  if (type === 'multi' || type === 'multi-fixed') {
    const selected = value || [];
    return (
      <fieldset className="manage-multi">
        <legend>{label}</legend>
        <div className="manage-checks">
          {[...new Set([...(options || []), ...selected])].map((v) => (
            <label key={v}>
              <input
                type="checkbox"
                checked={selected.includes(v)}
                onChange={(e) =>
                  onChange(e.target.checked ? [...selected, v] : selected.filter((x) => x !== v))
                }
              />
              {v}
            </label>
          ))}
        </div>
        {type === 'multi' && (
          <div className="custom-option">
            <input
              aria-label={'Otra opción: ' + label}
              value={custom}
              maxLength={200}
              onChange={(e) => setCustom(e.target.value)}
            />
            <button
              type="button"
              className="secondary"
              disabled={!custom.trim() || selected.includes(custom.trim()) || selected.length >= 50}
              onClick={() => {
                onChange([...selected, custom.trim()]);
                setCustom('');
              }}
            >
              Añadir opción
            </button>
          </div>
        )}
      </fieldset>
    );
  }
  if (type === 'boolean')
    return (
      <label className="check-option">
        <input
          type="checkbox"
          checked={value === true}
          onChange={(e) => onChange(e.target.checked)}
        />
        {label}
      </label>
    );
  return (
    <label className="manage-field">
      {label}
      {type === 'required' ? ' *' : ''}
      {['commune','location.commune'].includes(path) ? (
        <LocationInput name={path} aria-label={label} required={type === 'required'} maxLength={200}
          value={value || ''} onValue={onChange} />
      ) : type === 'long' ? (
        <textarea
          name={path}
          aria-label={label}
          rows={4}
          maxLength={10000}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : type === 'enum' ? (
        <select
          name={path}
          aria-label={label}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">{emptyLabel}</option>
          {Object.entries(options).map(([k, v]) => (
            <option value={k} key={k}>
              {v}
            </option>
          ))}
        </select>
      ) : (
        <>
          <input
            name={path}
            aria-label={label + (type === 'required' ? ' *' : '')}
            type={
              type === 'year'
                ? 'number'
                : ['email', 'url', 'time', 'number'].includes(type)
                  ? type
                  : 'text'
            }
            required={type === 'required'}
            maxLength={type === 'url' ? 2000 : 200}
            min={type === 'year' ? 1 : undefined}
            max={type === 'year' ? new Date().getFullYear() : undefined}
            list={options ? listId : undefined}
            value={value ?? ''}
            onChange={(e) =>
              onChange(
                ['year', 'number'].includes(type) && e.target.value !== ''
                  ? Number(e.target.value)
                  : e.target.value,
              )
            }
          />
          {options && (
            <datalist id={listId}>
              {options.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </datalist>
          )}
        </>
      )}
    </label>
  );
}
