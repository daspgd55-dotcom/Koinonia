import { churchSections, linkedSections, sectionOf } from './mediaPlacement';
import { allowedFrames, frames, defaultFrame, frameStyle } from './mediaFrames';
import React, { useRef } from 'react';
import { mediaCategories } from './mediaCategories';
import { imagePosition } from './Photos';
export default function MediaEditor({
  value = [],
  onChange,
  onRemove,
  leadership,
  linked = false,
  maxResources = 30,
}) {
  const drag = useRef(null);
  function reorder(from, to) {
    if (from === to || to < 0 || to >= value.length) return;
    const next = [...value],
      item = next.splice(from, 1)[0];
    next.splice(to, 0, item);
    onChange(next);
  }
  const update = (i, k, v) => onChange(value.map((x, n) => (n === i ? { ...x, [k]: v } : x)));
  return (
    <section>
      <h3>Fotos y videos</h3>
      <p>
        Elige dónde mostrar cada recurso. Arrastrar o usar las flechas solo cambia la secuencia
        dentro de una misma sección; no cambia su ubicación. Guarda para conservar los ajustes.
      </p>
      <div className="media-sort" aria-label="Orden de recursos">
        {value.map((m, i) => (
          <button
            key={i}
            type="button"
            data-media-index={i}
            aria-label={'Arrastrar recurso ' + (i + 1)}
            onPointerDown={(e) => {
              e.preventDefault();
              drag.current = i;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerUp={(e) => {
              const target = document
                .elementFromPoint(e.clientX, e.clientY)
                ?.closest('[data-media-index]');
              if (target && drag.current !== null)
                reorder(drag.current, Number(target.dataset.mediaIndex));
              drag.current = null;
            }}
            onPointerCancel={() => {
              drag.current = null;
            }}
            onKeyDown={(e) => {
              if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
                e.preventDefault();
                reorder(i, i + (e.key === 'ArrowLeft' ? -1 : 1));
              }
            }}
          >
            {m.type === 'image' && /^https?:/.test(m.url) ? (
              <img draggable="false" src={m.url} alt="" />
            ) : (
              <span>Recurso</span>
            )}
            <span>
              {i + 1} · {(linked ? linkedSections : churchSections)[sectionOf(m, linked)]}
            </span>
          </button>
        ))}
      </div>
      {value.map((m, i) => (
        <fieldset data-field={'media.' + i} className="repeat-card" key={i}>
          <legend>Recurso {i + 1}</legend>
          {m.type === 'image' && /^https?:\/\//i.test(m.url) && (
            <>
              <img
                className="media-frame"
                src={m.url}
                alt={'Encuadre de foto ' + (i + 1)}
                style={{ ...imagePosition(m), ...frameStyle(m) }}
              />
              <label>
                Posición horizontal
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={m.focalX ?? 50}
                  onChange={(e) => update(i, 'focalX', Number(e.target.value))}
                />
              </label>
              <label>
                Posición vertical
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={m.focalY ?? 50}
                  onChange={(e) => update(i, 'focalY', Number(e.target.value))}
                />
              </label>
              <small>
                El encuadre adapta la foto al marco; una barra puede no producir cambios si no hay
                excedente en ese eje.
              </small>
            </>
          )}
          {
            <label>
              Presentación del recurso
              <select
                aria-label="Presentación del recurso"
                value={m.category || 'facilities'}
                onChange={(e) =>
                  onChange(
                    value.map((x, n) =>
                      n === i
                        ? {
                            ...x,
                            category: e.target.value,
                            frame: defaultFrame(e.target.value),
                            section:
                              m.section === 'representatives' &&
                              e.target.value !== 'representatives'
                                ? 'activities'
                                : sectionOf(m, linked),
                            leaderId: undefined,
                          }
                        : x,
                    ),
                  )
                }
              >
                {Object.entries(
                  linked ? { facilities: 'Fotos de la comunidad', logo: 'Logo' } : mediaCategories,
                ).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          }
          <label>
            Mostrar en
            <select
              aria-label={'Sección del recurso ' + (i + 1)}
              value={sectionOf(m, linked)}
              onChange={(e) => update(i, 'section', e.target.value)}
            >
              {Object.entries(linked ? linkedSections : churchSections)
                .filter(([key]) => key !== 'representatives' || m.category === 'representatives')
                .map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
          {!linked && m.type === 'image' && <label className="check-option">
            <input type="checkbox" checked={!!m.cardCover} onChange={e=>{
              const checked=e.target.checked;
              onChange(value.map((item,n)=>n===i?{...item,cardCover:checked}:checked&&item.cardCover?{...item,cardCover:false}:item));
            }}/>
            Usar como portada de la tarjeta de iglesia
          </label>}
          <label>
            Marco
            <select
              aria-label={'Marco del recurso ' + (i + 1)}
              value={m.frame || defaultFrame(m.category)}
              onChange={(e) => update(i, 'frame', e.target.value)}
            >
              {Object.entries(frames)
                .filter(([key]) => allowedFrames(m.category).includes(key))
                .map(([key, f]) => (
                  <option key={key} value={key}>
                    {f.label}
                  </option>
                ))}
            </select>
          </label>
          {m.category === 'representatives' && (
            <label>
              Representante asociado
              <select
                aria-label={'Representante del recurso ' + (i + 1)}
                value={m.leaderId || ''}
                onChange={(e) => update(i, 'leaderId', e.target.value || undefined)}
              >
                <option value="">Sin asignar (no se muestra como retrato)</option>
                {[leadership?.mainLeader, ...(leadership?.otherLeaders || [])]
                  .filter((l) => l?.id && l.name)
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} · {l.role}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <label>
            Tipo
            <select value={m.type} onChange={(e) => update(i, 'type', e.target.value)}>
              <option value="image">Imagen</option>
              <option
                value="video"
                disabled={m.type !== 'video' && value.some((item) => item.type === 'video')}
              >
                Video
              </option>
            </select>
          </label>
          {[
            ['url', 'URL'],
            ['title', 'Título'],
            ['source', 'Fuente o autorización del recurso'],
          ].map(([k, label]) => (
            <label key={k}>
              {label}
              <input
                type={k === 'url' ? 'url' : 'text'}
                required={k === 'url' || k === 'source'}
                maxLength={k === 'url' ? 2000 : k === 'source' ? 200 : 200}
                value={m[k] || ''}
                onChange={(e) => update(i, k, e.target.value)}
              />
            </label>
          ))}
          <div className="manage-buttons">
            <button type="button" className="danger" onClick={() => onRemove(i)}>
              Eliminar recurso {i + 1}
            </button>
            {!linked && (
              <button
                type="button"
                className="text-button"
                onClick={() => onChange(value.filter((_, n) => n !== i))}
              >
                Quitar de la ficha {i + 1}
              </button>
            )}
          </div>
        </fieldset>
      ))}
      <button
        type="button"
        className="secondary"
        disabled={value.length >= maxResources}
        onClick={() =>
          onChange([
            ...value,
            {
              type: 'image',
              category: 'facilities',
              section: linked ? 'gallery' : 'facilities',
              frame: 'landscape',
              url: '',
              source: '',
            },
          ])
        }
      >
        Añadir enlace externo
      </button>
      <p>
        Una ficha admite un video. Puedes pegar un enlace de YouTube, Google Drive o un archivo de
        video directo.
      </p>
      <p>
        {linked ? (
          'Eliminar retira el enlace al guardar. El archivo remoto se conserva.'
        ) : (
          <>
            “Eliminar” retira el recurso sin descartar tus otros cambios pendientes. “Quitar de la
            ficha” solo retira el enlace al guardar y conserva el archivo remoto.
          </>
        )}
      </p>
    </section>
  );
}
