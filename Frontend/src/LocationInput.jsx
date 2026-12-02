import React, { useEffect, useId, useRef, useState } from 'react';
import { catalog } from './catalog';

const fold = text => text.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function LocationInput({ field = 'commune', onValue, ...props }) {
  return field === 'commune'
    ? <CommuneInput {...props} onValue={onValue} />
    : <input {...props} onChange={event => onValue(event.target.value)} />;
}

function CommuneInput({ value = '', onValue, ...props }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const list = useRef(null);
  const matches = catalog.communes.filter(name => fold(name).includes(fold(value)));
  const expanded = open && matches.length > 0;
  useEffect(() => {
    if (expanded && active >= 0) list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [expanded, active]);
  function close() { setOpen(false); setActive(-1); }
  function select(name) { onValue(name); close(); }
  function keys(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' && open) { event.preventDefault(); close(); }
    if (event.key === 'Enter' && expanded && matches[active]) {
      event.preventDefault(); select(matches[active]);
    }
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && matches.length) {
      event.preventDefault(); setOpen(true);
      setActive(event.key === 'ArrowDown' ? Math.min(active + 1, matches.length - 1) : active <= 0 ? matches.length - 1 : active - 1);
    }
  }
  return <span className="commune-picker">
    <input {...props} autoComplete="off" role="combobox" aria-autocomplete="list"
      aria-expanded={expanded} aria-controls={expanded ? id : undefined}
      aria-activedescendant={expanded && matches[active] ? id+'-'+active : undefined}
      value={value} onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
      onBlur={close} onKeyDown={keys} onChange={event => {
        onValue(event.target.value); setActive(-1); setOpen(true);
      }} />
    {expanded && <span ref={list} id={id} role="listbox" aria-label="Comunas" className="commune-options">
      {matches.map((name,index) => <span role="option" key={name} id={id+'-'+index} aria-selected={index === active}
        onMouseDown={event => event.preventDefault()} onClick={event => { event.preventDefault(); select(name); }}>{name}</span>)}
    </span>}
  </span>;
}
