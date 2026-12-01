import { outreachLimits } from './churchOutreachAdminConfig';
import Preparation from './ChurchOutreachPreparation';
import Detail from './ChurchOutreachDetail';
import { root, stages, label, date, empty } from './churchOutreachAdminConfig';
import ChurchMakeQueue from './ChurchMakeQueue';
import ChurchContactImport from './ChurchContactImport';
import ChurchOutreachMailAdmin from './ChurchOutreachMailAdmin';
import React, { useEffect, useState } from 'react';
import { api } from './api';
import './ChurchOutreachAdmin.css';
export default function ChurchOutreachAdmin({ token, user }) {
  const [trash, setTrash] = useState(false),
    [trashBusy, setTrashBusy] = useState(false);
  async function moveTrash(row, restore) {
    setTrashBusy(true);
    setError('');
    try {
      await api(root + '/' + row._id + '/trash', {
        token,
        method: 'POST',
        headers: { 'If-Match': '"' + row.version + '"' },
        body: { restore },
      });
      setMailSelections((items) => items.filter((x) => x.invitation !== row._id));
      setRefresh((n) => n + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setTrashBusy(false);
    }
  }
  const [query, setQuery] = useState(''),
    [filter, setFilter] = useState({ q: '', stage: 'all', delivery: '', page: 1 }),
    [inbox, setInbox] = useState(null),
    [error, setError] = useState(''),
    [refresh, setRefresh] = useState(0),
    [selected, setSelected] = useState(null),
    [preparing, setPreparing] = useState(false),
    [preparation, setPreparation] = useState(empty),
    [drafts, setDrafts] = useState({}),
    [mailing, setMailing] = useState(false),
    [mailSelections, setMailSelections] = useState([]),
    [importing, setImporting] = useState(false);
  function selectMail(item) {
    setMailSelections((rows) =>
      rows.some(
        (s) => s.invitation === item.invitation && s.kind === item.kind && s.email === item.email,
      ) || rows.length >= outreachLimits.mailSelections
        ? rows
        : [...rows, item],
    );
  }
  useEffect(() => {
    if (user?.role !== 'admin') return;
    let live = true;
    setError('');
    const params = new URLSearchParams({ ...filter, trash: String(trash) });
    if (!filter.delivery) params.delete('delivery');
    api(root + '/inbox?' + params, { token })
      .then((r) => {
        if (live) setInbox(r);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [filter, refresh, token, user?.role, trash]);
  if (user?.role !== 'admin')
    return (
      <main className="oa-page">
        <h1>Acceso exclusivo del administrador global</h1>
        <a href="#/administracion">Volver</a>
      </main>
    );
  const groups = new Map();
  for (const row of inbox?.data || []) {
    const key = String(row.church);
    if (!groups.has(key))
      groups.set(key, {
        name: row.institution?.identification?.name || 'Ficha no disponible',
        contacts: new Map(),
      });
    const contacts = groups.get(key).contacts;
    if (!contacts.has(row.recipient.email)) contacts.set(row.recipient.email, []);
    contacts.get(row.recipient.email).push(row);
  }
  return (
    <main className="oa-page">
      <header>
        <a href="#/administracion">← Administración</a>
        <h1>Invitaciones a iglesias</h1>
        <p>
          Gestiona contactos, invitaciones y representantes. Las{' '}
          <a href="#/administracion/inscripciones">solicitudes de inscripción</a> se gestionan por
          separado.
        </p>
      </header>
      <nav className="oa-tabs" aria-label="Gestión institucional">
        <button
          aria-pressed={!mailing && !importing}
          onClick={() => {
            setMailing(false);
            setImporting(false);
          }}
        >
          Bandeja
        </button>
        <button
          aria-pressed={mailing && !importing}
          onClick={() => {
            setMailing(true);
            setImporting(false);
          }}
        >
          Correos y lotes ({mailSelections.length}/{outreachLimits.mailSelections})
        </button>
        <button aria-pressed={importing === true} onClick={() => setImporting(true)}>
          Importar contactos
        </button>
        <button aria-pressed={importing === 'queue'} onClick={() => setImporting('queue')}>
          Cola Make y renovaciones
        </button>
      </nav>
      {importing === 'queue' ? (
        <ChurchMakeQueue
          token={token}
          onOpen={(id) => {
            setSelected(id);
            setImporting(false);
            setMailing(false);
          }}
        />
      ) : importing ? (
        <ChurchContactImport token={token} />
      ) : mailing ? (
        <ChurchOutreachMailAdmin
          token={token}
          selections={mailSelections}
          setSelections={setMailSelections}
        />
      ) : selected ? (
        <Detail
          key={selected}
          id={selected}
          token={token}
          draft={drafts[selected]}
          setDraft={(value) => setDrafts((prev) => ({ ...prev, [selected]: value }))}
          onChanged={() => setRefresh((n) => n + 1)}
          onBack={() => setSelected(null)}
          onSelectMail={selectMail}
        />
      ) : (
        <>
          <div className="oa-actions">
            <button
              aria-pressed={!trash}
              onClick={() => {
                setTrash(false);
                setFilter({ ...filter, page: 1 });
              }}
            >
              Ciclos
            </button>
            <button
              aria-pressed={trash}
              onClick={() => {
                setTrash(true);
                setPreparing(false);
                setFilter({ ...filter, stage: 'all', page: 1 });
              }}
            >
              Papelera
            </button>
          </div>
          {trash && (
            <p>
              Los ciclos de la papelera conservan su historial. Restaurarlos no reactiva sus enlaces
              ni envía correos.
            </p>
          )}
          <button disabled={trash} className="primary" onClick={() => setPreparing(!preparing)}>
            {preparing ? 'Cerrar preparación' : 'Preparar invitación'}
          </button>
          {preparing && (
            <Preparation
              token={token}
              draft={preparation}
              setDraft={setPreparation}
              onCreated={(id) => {
                setPreparation(empty());
                setPreparing(false);
                setSelected(id);
                setRefresh((n) => n + 1);
              }}
            />
          )}
          <form
            className="oa-filters"
            onSubmit={(e) => {
              e.preventDefault();
              setFilter({ ...filter, q: query, page: 1 });
            }}
          >
            <label>
              Buscar iglesia, contacto o ciclo
              <input value={query} maxLength={120} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <label>
              Entrega
              <select
                value={filter.delivery}
                onChange={(e) => setFilter({ ...filter, delivery: e.target.value, page: 1 })}
              >
                <option value="">Todas</option>
                {[
                  'not_sent',
                  'queued',
                  'accepted',
                  'delivered',
                  'failed',
                  'bounced',
                  'cancelled',
                ].map((v) => (
                  <option key={v} value={v}>
                    {label(v)}
                  </option>
                ))}
              </select>
            </label>
            <button>Buscar</button>
          </form>
          <nav className="oa-tabs" aria-label="Etapas de invitación">
            {Object.entries(stages).map(([k, v]) => (
              <button
                key={k}
                aria-pressed={filter.stage === k}
                onClick={() => setFilter({ ...filter, stage: k, page: 1 })}
              >
                {v}{' '}
                <strong>
                  {k === 'all'
                    ? Object.values(inbox?.counts || {}).reduce((a, b) => a + b, 0)
                    : inbox?.counts[k] || 0}
                </strong>
              </button>
            ))}
          </nav>
          <p>Filtra las invitaciones por etapa o busca una iglesia o correo.</p>
          {!inbox ? (
            <p role="status">Cargando bandeja…</p>
          ) : !inbox.data.length ? (
            <p>No hay coincidencias con estos filtros.</p>
          ) : (
            [...groups].map(([id, g]) => (
              <section className="oa-card" key={id}>
                <h2>{g.name}</h2>
                {[...g.contacts].map(([email, rows]) => (
                  <section key={email}>
                    <h3>{email}</h3>
                    <ul className="oa-cycles">
                      {rows.map((r) => (
                        <li key={r._id}>
                          <label className="oa-check">
                            <input
                              disabled={trash}
                              type="checkbox"
                              checked={mailSelections.some(
                                (s) => s.invitation === r._id && s.kind === 'institutional',
                              )}
                              onChange={(e) =>
                                e.target.checked
                                  ? selectMail({
                                      invitation: r._id,
                                      kind: 'institutional',
                                      label: r.recipient.email,
                                    })
                                  : setMailSelections((rows) =>
                                      rows.filter(
                                        (s) => s.invitation !== r._id || s.kind !== 'institutional',
                                      ),
                                    )
                              }
                            />
                            <span>Seleccionar este contacto para preparar correo</span>
                          </label>
                          <span>Ciclo {r.reference}</span>
                          <small>
                            {date(r.createdAt)} · {stages[r.stage]}
                          </small>
                          <span>
                            Entrega: {label(r.delivery?.state)} · Revisión: {label(r.review?.state)}{' '}
                            · Respuesta: {label(r.response?.state)}
                          </span>
                          <div className="oa-actions">
                            <button onClick={() => setSelected(r._id)}>Abrir ciclo</button>
                            {(trash || ['closed', 'revoked', 'expired'].includes(r.lifecycle)) && (
                              <button disabled={trashBusy} onClick={() => moveTrash(r, trash)}>
                                {trash ? 'Restaurar ciclo' : 'Mover a papelera'}
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </section>
            ))
          )}
          <div className="oa-actions">
            <button
              disabled={filter.page === 1}
              onClick={() => setFilter({ ...filter, page: filter.page - 1 })}
            >
              Anterior
            </button>
            <span>
              Página {filter.page} · {inbox?.total || 0} ciclos
            </span>
            <button
              disabled={filter.page * outreachLimits.pageSize >= (inbox?.total || 0)}
              onClick={() => setFilter({ ...filter, page: filter.page + 1 })}
            >
              Siguiente
            </button>
            <button onClick={() => setRefresh((n) => n + 1)}>Actualizar bandeja</button>
          </div>
          {error && (
            <p role="alert" className="oa-error">
              {error}
            </p>
          )}
        </>
      )}
      <p className="oa-footnote">Los cambios sin guardar se pierden al recargar o salir.</p>
    </main>
  );
}
