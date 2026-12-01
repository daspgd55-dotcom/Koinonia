import Loading from './Loading';
import { openNotification, notificationHref } from './notificationActions';
import React, { useEffect, useRef, useState } from 'react';
import { api } from './api';
export default function NotificationBell({ token, unread, route }) {
  const [open, setOpen] = useState(false),
    [data, setData] = useState(null),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0),
    root = useRef(null),
    button = useRef(null);
  useEffect(() => setOpen(false), [route, token]);
  useEffect(() => {
    const close = (e) => {
      if (!root.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    setData(null);
    setError('');
    api('/notifications?limit=5&unreadOnly=true', { token })
      .then((r) => {
        if (alive) setData(r.data);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [open, token, unread, retry]);
  return (
    <div
      className="notification-navigation"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setOpen(false);
          button.current?.focus();
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={button}
        className="notification-toggle"
        aria-label={'Notificaciones' + (unread ? ', ' + unread + ' sin leer' : '')}
        aria-expanded={open}
        aria-controls="notification-preview"
        onClick={() => setOpen((v) => !v)}
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M9 21h6" />
        </svg>
        {unread > 0 && <span className="notification-dot">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <section
          id="notification-preview"
          className="notification-preview"
          aria-label="Notificaciones pendientes"
        >
          <h2>Notificaciones</h2>
          {error ? (
            <>
              <p role="alert">{error}</p>
              <button onClick={() => setRetry((v) => v + 1)}>Reintentar</button>
            </>
          ) : !data ? (
            <Loading label="Cargando…" />
          ) : data.length ? (
            data.map((n) => (
              <a
                key={n._id}
                href={notificationHref(n)}
                onClick={(e) => openNotification(e, n, token, setError, () => setOpen(false))}
              >
                <strong>
                  {n.churchName}
                  {!n.read ? ' · Nueva' : ''}
                </strong>
                <span>{n.text}</span>
              </a>
            ))
          ) : (
            <p>No tienes notificaciones pendientes.</p>
          )}
          <a href="#/notificaciones" onClick={() => setOpen(false)}>
            Ver todas las notificaciones →
          </a>
        </section>
      )}
    </div>
  );
}
