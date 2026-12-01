import { pollingConfig } from './clientConfig';
import { imageUrl } from './imageDelivery';
import Loading from './Loading';
import React, { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { startPolling } from './polling';
import Avatar from './Avatar';
import './Friends.css';
const notify = () => window.dispatchEvent(new Event('social-changed'));
export default function Conversation({
  id,
  token,
  active,
  onBack,
  initialDraft = { text: '' },
  onDraft,
}) {
  const [data, setData] = useState(null),
    [rows, setRows] = useState([]),
    [text, setText] = useState(initialDraft.text || ''),
    [shared, setShared] = useState(initialDraft.resource || null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [retry, setRetry] = useState(0),
    attempt = useRef(null),
    draft = useRef(''),
    messages = useRef(null),
    follow = useRef(true),
    cursor = useRef(null),
    read = useRef(0),
    fullSync = useRef(0);
  draft.current = text;
  useEffect(() => {
    if (follow.current && messages.current)
      messages.current.scrollTop = messages.current.scrollHeight;
  }, [rows.length, active]);
  useEffect(() => {
    onDraft?.({ text, resource: shared });
  }, [text, shared, onDraft]);
  useEffect(() => {
    const warn = (e) => {
      if (draft.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  useEffect(() => {
    if (!token || !active) return;
    return startPolling(
      async ({ signal, isActive }) => {
        try {
          const full =
              cursor.current === null ||
              Date.now() - fullSync.current >= pollingConfig.conversationFullSync,
            r = await api(
              '/friends/' + id + '/messages' + (full ? '' : '?after=' + cursor.current),
              { token, background: true, signal },
            );
          if (isActive()) {
            if (full) fullSync.current = Date.now();
            setData((old) => ({ ...r, nextBefore: old ? old.nextBefore : r.nextBefore }));
            setRows((old) => {
              const map = new Map(old.map((m) => [m.id, m]));
              r.data.forEach((m) => map.set(m.id, m));
              for (const m of r.resourceUpdates || [])
                if (map.has(m.id))
                  map.set(m.id, {
                    ...map.get(m.id),
                    resource: m.resource,
                    resourceUnavailable: m.resourceUnavailable,
                  });
              return [...map.values()].sort((a, b) => a.sequence - b.sequence);
            });
            const last = r.data.at(-1);
            cursor.current = Math.max(last?.sequence || 0, cursor.current || 0);
            if (!document.hidden && cursor.current > read.current) {
              await api('/friends/' + id + '/read', {
                token,
                background: true,
                signal,
                method: 'POST',
                body: { sequence: cursor.current },
              });
              if (!isActive()) return;
              read.current = cursor.current;
              notify();
            }
            setError('');
          }
        } catch (e) {
          if (isActive()) setError(e.message);
        }
      },
      { interval: pollingConfig.conversation },
    );
  }, [id, token, retry, active]);
  async function older() {
    follow.current = false;
    setBusy(true);
    try {
      const r = await api('/friends/' + id + '/messages?before=' + data.nextBefore, { token });
      setRows((old) =>
        [...r.data, ...old].filter((m, i, a) => a.findIndex((x) => x.id === m.id) === i),
      );
      setData((d) => ({ ...d, nextBefore: r.nextBefore }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function send(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    if (attempt.current?.text !== text) attempt.current = { text, id: crypto.randomUUID() };
    try {
      await api('/friends/' + id + '/messages', {
        token,
        method: 'POST',
        body: {
          clientId: attempt.current.id,
          text: shared && text.includes(shared.url) ? text.replace(shared.url, '').trim() : text,
          ...(shared && text.includes(shared.url)
            ? { resource: { type: shared.type, id: shared.id } }
            : {}),
        },
      });
      follow.current = true;
      setText('');
      setShared(null);
      attempt.current = null;
      setRetry((n) => n + 1);
      notify();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="social-conversation" aria-label="Conversación">
      <button className="text-button chat-back" onClick={onBack}>
        ← Chats
      </button>
      {data && (
        <div className="chat-person">
          <Avatar url={data.user.avatarUrl} />
          <strong>{data.user.name}</strong>
        </div>
      )}
      {error && (
        <p role="alert">
          {error}{' '}
          <button className="text-button" onClick={() => setRetry((n) => n + 1)}>
            Reintentar
          </button>
        </p>
      )}
      {!data && !error && <Loading label="Cargando conversación…" />}
      {data?.nextBefore && (
        <button className="secondary" disabled={busy} onClick={older}>
          Ver mensajes anteriores
        </button>
      )}
      <ol
        ref={messages}
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 50;
        }}
        className="social-messages"
        tabIndex={0}
        aria-label="Mensajes"
      >
        {rows.map((m, i) => {
          const date = new Date(m.at),
            day = date.toLocaleDateString('es-CL', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            }),
            previous = i
              ? new Date(rows[i - 1].at).toLocaleDateString('es-CL', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })
              : null;
          return (
            <React.Fragment key={m.id}>
              {day !== previous && (
                <li className="chat-day">
                  <span>{day}</span>
                </li>
              )}
              <li className={m.mine ? 'is-mine' : ''}>
                {m.text && <p>{m.text}</p>}
                {m.resource && (
                  <a className="social-resource" href={'#' + m.resource.path}>
                    {m.resource.image && (
                      <img
                        className="chat-resource-image"
                        src={imageUrl(m.resource.image.url, 480)}
                        loading="lazy"
                        decoding="async"
                        alt=""
                        style={{
                          objectPosition: `${m.resource.image.focalX ?? 50}% ${m.resource.image.focalY ?? 50}%`,
                        }}
                        onError={(e) => {
                          e.currentTarget.hidden = true;
                        }}
                      />
                    )}
                    <span>
                      {m.resource.type === 'church' ? 'Iglesia' : 'Evento'}: {m.resource.title} →
                    </span>
                  </a>
                )}
                {m.resourceUnavailable && <p>Publicación no disponible</p>}
                <time className="chat-time" dateTime={m.at}>
                  {date.toLocaleTimeString('en-US', {
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true,
                  })}
                </time>
              </li>
            </React.Fragment>
          );
        })}
      </ol>
      {data && !rows.length && <p>Aún no hay mensajes. Saluda a tu amigo.</p>}
      {data?.canSend ? (
        <form onSubmit={send}>
          <label>
            Mensaje
            <textarea
              aria-label="Mensaje"
              disabled={busy}
              required
              maxLength={2000}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Escribe un mensaje…"
            />
          </label>
          <small>Para compartir una iglesia o evento, usa «Enviar a un amigo» en su ficha.</small>
          <button disabled={busy || !text.trim()}>
            {busy ? <Loading inline label="Enviando…" /> : 'Enviar mensaje'}
          </button>
        </form>
      ) : (
        data && <p>Esta conversación no admite nuevos mensajes. Puedes consultar el historial.</p>
      )}
    </section>
  );
}
