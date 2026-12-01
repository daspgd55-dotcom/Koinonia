import { reportRecoverable } from './recoverableError';
import { pollingConfig } from './clientConfig';
import Loading from './Loading';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from './api';
import { startPolling } from './polling';
import Avatar from './Avatar';
import Conversation from './ChatConversation';
import './ChatWidget.css';
export default function ChatWidget({ token }) {
  const [mode, setMode] = useState('closed'),
    [closing, setClosing] = useState(false),
    [selected, setSelected] = useState(null),
    [pending, setPending] = useState(null),
    [count, setCount] = useState(0),
    [data, setData] = useState(null),
    [page, setPage] = useState(1),
    [view, setView] = useState('friends'),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0),
    drafts = useRef({}),
    timer = useRef(null),
    toggle = useRef(null),
    panel = useRef(null),
    lastFocus = useRef(null),
    opener = useRef(null);
  const saveDraft = useCallback(
    (value) => {
      if (selected) drafts.current[selected] = value;
    },
    [selected],
  );
  function show(id) {
    if (!panel.current?.contains(document.activeElement)) opener.current = document.activeElement;
    clearTimeout(timer.current);
    setClosing(false);
    if (id) setSelected(id);
    setMode('open');
  }
  function close() {
    setClosing(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setMode('closed');
      setClosing(false);
      (opener.current?.isConnected ? opener.current : toggle.current)?.focus();
    }, 180);
  }
  useEffect(() => {
    const open = (e) => show(e.detail?.id);
    const share = (e) => {
      setPending(e.detail);
      setSelected(null);
      setView('friends');
      setPage(1);
      show();
    };
    window.addEventListener('share-in-chat', share);
    window.addEventListener('open-chat', open);
    return () => {
      window.removeEventListener('share-in-chat', share);
      window.removeEventListener('open-chat', open);
      clearTimeout(timer.current);
    };
  }, []);
  useEffect(() => {
    if (mode === 'open' && !closing) {
      const target = lastFocus.current;
      lastFocus.current = null;
      (target?.isConnected && panel.current?.contains(target) ? target : panel.current)?.focus({
        preventScroll: true,
      });
    }
  }, [mode, closing]);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      panel.current?.style.setProperty('--chat-viewport-height', viewport.height + 'px');
      panel.current?.style.setProperty(
        '--chat-keyboard-inset',
        Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px',
      );
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);
  useEffect(() => {
    setCount(0);
    if (!token) return;
    return startPolling(
      async ({ signal, isActive }) => {
        try {
          const r = await api('/friends/summary', { token, background: true, signal });
          if (isActive()) setCount(r.data.unread);
        } catch {
          if (isActive()) reportRecoverable('chat.summary');
        }
      },
      { interval: pollingConfig.chatSummary, events: ['social-changed'] },
    );
  }, [token]);
  useEffect(() => {
    if (!token || mode !== 'open' || selected || closing) return;
    setData(null);
    setError('');
    return startPolling(
      async ({ signal, isActive }) => {
        try {
          const r = await api('/friends?view=' + view + '&page=' + page, {
            token,
            background: true,
            signal,
          });
          if (isActive()) {
            setData(r);
            setError('');
          }
        } catch (e) {
          if (isActive()) setError(e.message);
        }
      },
      { interval: pollingConfig.chatList, events: ['social-changed'] },
    );
  }, [mode, selected, closing, token, page, view, retry]);
  function choose(id) {
    if (pending) {
      const url = new URL(window.location.pathname, window.location.origin);
      url.hash = pending.path;
      const old = drafts.current[id]?.text || '';
      drafts.current[id] = {
        text: old + (old ? '\n' : '') + url.href,
        resource: { ...pending, url: url.href },
      };
      setPending(null);
    }
    setSelected(id);
  }
  const badge =
    count > 0 ? <span className="notification-dot">{count > 99 ? '99+' : count}</span> : null;
  return (
    <>
      <button
        ref={toggle}
        className="notification-toggle chat-toggle"
        aria-label={'Mensajes' + (count ? ', ' + count + ' sin leer' : '')}
        aria-expanded={mode === 'open' && !closing}
        aria-controls="chat-window"
        onClick={() => (mode === 'open' ? close() : show())}
      >
        <svg
          aria-hidden="true"
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        >
          <path d="m22 2-7 20-4-9-9-4 20-7ZM11 13 22 2" />
        </svg>
        {badge}
      </button>
      {createPortal(
        <aside
          id="chat-window"
          ref={panel}
          hidden={mode === 'closed'}
          tabIndex={-1}
          aria-label="Ventana de mensajes"
          className={
            'chat-window ' +
            (mode === 'minimized' ? 'is-minimized ' : '') +
            (closing ? 'is-closing' : '')
          }
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              close();
            }
          }}
        >
          <header className="chat-window-header">
            <button
              className="chat-window-title"
              onClick={() => show()}
              aria-label={mode === 'minimized' ? 'Restaurar mensajes' : 'Mensajes'}
            >
              Mensajes {badge}
            </button>
            <div>
              {mode === 'minimized' && (
                <button
                  aria-label="Maximizar mensajes"
                  title="Restaurar tamaño"
                  onClick={() => show()}
                >
                  □
                </button>
              )}
              {mode === 'open' && (
                <button
                  aria-label="Minimizar mensajes"
                  onClick={() => {
                    lastFocus.current = panel.current?.querySelector('textarea') || panel.current;
                    setMode('minimized');
                    toggle.current?.focus();
                  }}
                >
                  −
                </button>
              )}
              <button aria-label="Cerrar mensajes" onClick={close}>
                ×
              </button>
            </div>
          </header>
          <div className="chat-window-body" hidden={mode === 'minimized'}>
            {selected ? (
              <Conversation
                key={selected}
                id={selected}
                token={token}
                active={mode === 'open' && !closing}
                initialDraft={drafts.current[selected] || { text: '' }}
                onDraft={saveDraft}
                onBack={() => setSelected(null)}
              />
            ) : (
              <>
                {pending && (
                  <div className="chat-share-prompt">
                    <p>
                      Elige a quién enviar <strong>{pending.title}</strong>.
                    </p>
                    <small>Podrás revisar el mensaje antes de enviarlo.</small>
                    <button className="text-button" onClick={() => setPending(null)}>
                      Cancelar
                    </button>
                  </div>
                )}
                <div className="chat-list-tools">
                  <label>
                    Mostrar
                    <select
                      disabled={!!pending}
                      value={view}
                      onChange={(e) => {
                        setView(e.target.value);
                        setPage(1);
                      }}
                    >
                      <option value="friends">Amigos</option>
                      <option value="history">Conversaciones anteriores</option>
                    </select>
                  </label>
                  <a href="#/amigos">Administrar amigos</a>
                </div>
                {error ? (
                  <p role="alert">
                    {error}{' '}
                    <button className="text-button" onClick={() => setRetry((n) => n + 1)}>
                      Reintentar
                    </button>
                  </p>
                ) : !data ? (
                  <Loading label="Cargando chats…" />
                ) : data.data.length ? (
                  <ul className="chat-list">
                    {data.data.map((f) => (
                      <li key={f.id}>
                        <button onClick={() => choose(f.id)}>
                          <Avatar url={f.user.avatarUrl} />
                          <span>
                            <strong>{f.user.name}</strong>
                            {f.user.username && <small>@{f.user.username}</small>}
                          </span>
                          {f.unread > 0 && (
                            <span
                              className="notification-dot"
                              aria-label={f.unread + ' mensajes sin leer'}
                            >
                              {f.unread}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>
                    {view === 'history'
                      ? 'No hay conversaciones anteriores.'
                      : 'Aún no tienes chats.'}{' '}
                    <a href="#/amigos">{view === 'history' ? 'Ver amigos' : 'Buscar amigos'}</a>
                  </p>
                )}
                {data && (page > 1 || data.hasMore) && (
                  <div className="pagination">
                    <button
                      className="secondary"
                      disabled={page === 1}
                      onClick={() => setPage((p) => p - 1)}
                    >
                      Anterior
                    </button>
                    <span>{page}</span>
                    <button
                      className="secondary"
                      disabled={!data?.hasMore}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Siguiente
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </aside>,
        document.body,
      )}
    </>
  );
}
