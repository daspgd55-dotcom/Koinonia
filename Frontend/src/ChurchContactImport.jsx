import ChurchCampaign from './ChurchCampaign';
import React, { useEffect, useState } from 'react';
import { api } from './api';
import { fields, parseTable, guessColumns, mapRows } from './contactImport';
const root = '/church-contact-imports',
  states = {
    matched: 'Coincidencia única',
    ambiguous: 'Nombre repetido: revisar',
    not_found: 'Sin coincidencia',
    missing_name: 'Falta nombre',
    merged: 'Ficha fusionada',
    duplicate: 'Fila duplicada',
  },
  comparisons = {
    match: 'Coincide',
    different: 'Diferente',
    missing: 'Sin dato en la ficha',
    not_provided: 'Sin dato en el archivo',
  };
function Resolution({ row, source, token, onDone }) {
  const [mode, setMode] = useState(row.candidates.some((c) => !c.merged) ? 'update' : 'create'),
    [target, setTarget] = useState(row.candidates.find((c) => !c.merged)?.id || ''),
    [values, setValues] = useState(row),
    [chosen, setChosen] = useState(Object.keys(fields).filter((k) => k !== 'name' && row[k])),
    [lat, setLat] = useState(''),
    [lng, setLng] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const clean = Object.fromEntries(
          ['row', ...Object.keys(fields)].map((k) => [k, values[k] ?? '']),
        ),
        body = { source, row: clean, mode, fields: chosen };
      if (mode === 'update') {
        body.churchId = target;
        body.fingerprint = row.candidates.find((c) => c.id === target)?.fingerprint;
      } else {
        if (lat.trim() === '' || lng.trim() === '') throw Error('Completa las coordenadas reales.');
        const p = await api(root + '/preview', {
          token,
          method: 'POST',
          body: { source, rows: [clean] },
        });
        body.digest = p.digest;
        body.latitude = Number(lat);
        body.longitude = Number(lng);
      }
      await api(root + '/resolve', { token, method: 'POST', body });
      await onDone();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>Resolver esta fila</summary>
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <label>
            Acción
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              {row.candidates.some((c) => !c.merged) && (
                <option value="update">Actualizar una ficha existente y asociar contacto</option>
              )}
              <option value="create">Crear otra iglesia y asociar contacto</option>
            </select>
          </label>
          {mode === 'update' ? (
            <>
              <label>
                Ficha que corresponde
                <select value={target} onChange={(e) => setTarget(e.target.value)}>
                  {row.candidates
                    .filter((c) => !c.merged)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {c.location?.commune} · {c.location?.address}
                      </option>
                    ))}
                </select>
              </label>
              <p>
                Se reemplazarán únicamente los campos marcados y no vacíos. Los cambios pueden verse
                en una ficha ya publicada.
              </p>
            </>
          ) : (
            <>
              <p>
                Se creará una ficha distinta en borrador e inactiva. Comprueba que no sea una
                iglesia ya existente.
              </p>
              <label>
                Nombre
                <input
                  required
                  value={values.name}
                  onChange={(e) => setValues({ ...values, name: e.target.value })}
                />
              </label>
              <label>
                Latitud
                <input
                  required
                  type="number"
                  step="any"
                  min="-90"
                  max="90"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                />
              </label>
              <label>
                Longitud
                <input
                  required
                  type="number"
                  step="any"
                  min="-180"
                  max="180"
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                />
              </label>
            </>
          )}
          {Object.entries(fields)
            .filter(([k]) => k !== 'name')
            .map(([k, label]) => (
              <div className="oa-field" key={k}>
                <label className="oa-check">
                  <input
                    type="checkbox"
                    checked={chosen.includes(k)}
                    onChange={(e) =>
                      setChosen((v) => (e.target.checked ? [...v, k] : v.filter((x) => x !== k)))
                    }
                  />
                  <span>Actualizar {label.toLowerCase()}</span>
                </label>
                <label>
                  {label}
                  <input
                    value={values[k] || ''}
                    required={mode === 'create' && k === 'commune'}
                    onChange={(e) => setValues({ ...values, [k]: e.target.value })}
                  />
                </label>
              </div>
            ))}
          <p>
            El correo de esta fila quedará asociado para una futura invitación. Esta acción no envía
            mensajes.
          </p>
          <button disabled={!chosen.length}>Confirmar resolución y guardar asociación</button>
        </fieldset>
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  );
}
export default function ChurchContactImport({ token }) {
  const [source, setSource] = useState(''),
    [text, setText] = useState(''),
    [delimiter, setDelimiter] = useState('\t'),
    [table, setTable] = useState(null),
    [mapping, setMapping] = useState({}),
    [plan, setPlan] = useState(null),
    [selected, setSelected] = useState([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [history, setHistory] = useState([]);
  async function refresh() {
    const r = await api(root, { token });
    setHistory(r.data);
  }
  useEffect(() => {
    refresh().catch((e) => setError(e.message));
  }, [token]);
  function reset() {
    setPlan(null);
    setSelected([]);
    setMessage('');
    setError('');
  }
  async function run(fn) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function columns() {
    reset();
    try {
      const t = parseTable(text, delimiter);
      if (t.length < 2) throw Error('Incluye una fila de encabezados y al menos una iglesia.');
      setTable(t);
      setMapping(guessColumns(t[0]));
    } catch (e) {
      setError(e.message);
    }
  }
  async function analyze() {
    await run(async () => {
      const rows = mapRows(table, mapping);
      if (rows.length > 500) throw Error('Analiza hasta 500 filas por lote.');
      const input = { source, rows };
      if (new TextEncoder().encode(JSON.stringify(input)).length > 110000)
        throw Error('Este lote supera el tamaño admitido; divídelo en grupos más pequeños.');
      const result = await api(root + '/preview', { token, method: 'POST', body: input });
      setPlan({ input, ...result });
      setSelected([]);
      setMessage('');
    });
  }
  async function resolved() {
    await refresh();
    setPlan(null);
    setSelected([]);
    setMessage(
      'Resolución guardada y correo asociado. Analiza otra vez para continuar con las filas restantes.',
    );
  }
  async function save() {
    await run(async () => {
      const r = await api(root + '/confirm', {
        token,
        method: 'POST',
        body: { ...plan.input, digest: plan.digest, selectedRows: selected },
      });
      setMessage(
        `${r.count} asociaciones guardadas. No se generaron invitaciones ni se enviaron correos.`,
      );
      setPlan(null);
      setSelected([]);
      await refresh();
    });
  }
  return (
    <section className="oa-card">
      <h2>Importar asociaciones de iglesias</h2>
      <p>
        Pega los datos de Excel con sus encabezados o carga un CSV. Revisa las coincidencias antes
        de guardar. Importar no envía correos.
      </p>
      <fieldset disabled={busy}>
        <label>
          Nombre del archivo y hoja de origen
          <input
            maxLength={200}
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              reset();
            }}
            placeholder="Contactos.xlsx · Hoja 1"
          />
        </label>
        <label>
          Archivo CSV o TSV
          <input
            type="file"
            accept=".csv,.tsv,.txt"
            onChange={(e) =>
              run(async () => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 1000000)
                  throw Error('El archivo supera 1 MB. Divide las filas en varios archivos.');
                setSource(file.name);
                setText(await file.text());
                setTable(null);
                reset();
              })
            }
          />
        </label>
        <label>
          Separador
          <select
            value={delimiter}
            onChange={(e) => {
              setDelimiter(e.target.value);
              setTable(null);
              reset();
            }}
          >
            <option value={'\t'}>Tabulador (copiar desde Excel)</option>
            <option value=";">Punto y coma</option>
            <option value=",">Coma</option>
          </select>
        </label>
        <label>
          Celdas con encabezados
          <textarea
            rows={7}
            maxLength={1000000}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setTable(null);
              reset();
            }}
          />
        </label>
        <button onClick={columns} disabled={!text}>
          Reconocer columnas
        </button>
        {table && (
          <>
            <div className="oa-grid">
              {Object.entries(fields).map(([key, label]) => (
                <label key={key}>
                  {label}
                  <select
                    value={mapping[key] ?? -1}
                    onChange={(e) => {
                      setMapping({ ...mapping, [key]: Number(e.target.value) });
                      reset();
                    }}
                  >
                    <option value={-1}>Sin columna</option>
                    {table[0].map((h, i) => (
                      <option key={i} value={i}>
                        {h || `Columna ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <button onClick={analyze} disabled={!source.trim() || mapping.name < 0}>
              Analizar asociaciones
            </button>
          </>
        )}
      </fieldset>
      {plan && (
        <>
          <p>
            {plan.rows.length} filas analizadas. Marca las asociaciones después de revisar los
            datos. Las filas bloqueadas se resuelven individualmente. Seleccionar todas solo marca
            las coincidencias disponibles.
          </p>
          <div
            className="oa-table-wrap"
            role="region"
            aria-label="Comparación de contactos"
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  <th>
                    <label>
                      <input
                        type="checkbox"
                        aria-label="Seleccionar todas las filas disponibles"
                        disabled={busy || !plan.rows.some((r) => r.status === 'matched')}
                        checked={
                          plan.rows.some((r) => r.status === 'matched') &&
                          plan.rows
                            .filter((r) => r.status === 'matched')
                            .every((r) => selected.includes(r.row))
                        }
                        ref={(el) => {
                          if (el)
                            el.indeterminate =
                              selected.length > 0 &&
                              !plan.rows
                                .filter((r) => r.status === 'matched')
                                .every((r) => selected.includes(r.row));
                        }}
                        onChange={(e) =>
                          setSelected(
                            e.target.checked
                              ? plan.rows.filter((r) => r.status === 'matched').map((r) => r.row)
                              : [],
                          )
                        }
                      />
                      Seleccionar todas
                    </label>
                  </th>
                  <th>Fila / Iglesia</th>
                  <th>Correo del archivo</th>
                  <th>Resultado y comparación</th>
                </tr>
              </thead>
              <tbody>
                {plan.rows.map((r) => (
                  <tr key={r.row}>
                    <td>
                      <input
                        aria-label={`Confirmar fila ${r.row}`}
                        type="checkbox"
                        disabled={busy || r.status !== 'matched'}
                        checked={selected.includes(r.row)}
                        onChange={(e) =>
                          setSelected((v) =>
                            e.target.checked ? [...v, r.row] : v.filter((n) => n !== r.row),
                          )
                        }
                      />
                    </td>
                    <td>
                      {r.row} · {r.name}
                    </td>
                    <td>
                      {r.email || 'Sin correo'}
                      {r.invalidEmails.length > 0 && (
                        <p className="oa-error">Correo inválido: {r.invalidEmails.join(', ')}</p>
                      )}
                    </td>
                    <td>
                      {states[r.status]}
                      {r.candidates.map((c) => (
                        <details key={c.id}>
                          <summary>
                            {c.name} · {c.location?.commune} · {c.active ? 'Activa' : 'Inactiva'}
                            {c.testData ? ' · Datos de prueba' : ''}
                          </summary>
                          <p>
                            {c.location?.address} · ID: {c.id}
                          </p>
                          {c.comparison
                            .filter((v) => v.state !== 'not_provided')
                            .map((v) => (
                              <p key={v.field}>
                                <strong>
                                  {fields[v.field]}: {comparisons[v.state]}
                                </strong>
                                <br />
                                Archivo: {v.incoming}
                                <br />
                                Ficha: {v.existing || 'Sin dato'}
                              </p>
                            ))}
                        </details>
                      ))}
                      <Resolution
                        key={r.row + plan.digest}
                        row={r}
                        source={plan.input.source}
                        token={token}
                        onDone={resolved}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button disabled={busy || !selected.length} onClick={save}>
            Guardar {selected.length} asociaciones revisadas
          </button>
        </>
      )}
      {busy && <p role="status">Procesando…</p>}
      {error && (
        <p role="alert" className="oa-error">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      <ChurchCampaign token={token} history={history} />
      <h3 className="oa-section">Historial de importaciones</h3>
      {history.length ? (
        history.map((b) => (
          <details key={b._id}>
            <summary>
              {b.source} · {b.associations.length} asociaciones ·{' '}
              {new Date(b.createdAt).toLocaleString('es-CL')}
            </summary>
            {b.associations.map((a) => (
              <p key={a._id}>
                Fila {a.sourceRow} · {a.name} · {a.recipients.join(', ') || 'Sin correo'}
                {a.invalidEmails.length ? ' · Revisar correo' : ''}
              </p>
            ))}
          </details>
        ))
      ) : (
        <p>Aún no hay asociaciones importadas.</p>
      )}
    </section>
  );
}
