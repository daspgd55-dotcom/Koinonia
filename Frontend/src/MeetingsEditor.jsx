import React from 'react';
import Field from './AdminField';
import { catalog } from './catalog';
export default function Meetings({ value = [], onChange, linked = false }) {
  const update = (i, k, v) => onChange(value.map((m, n) => (n === i ? { ...m, [k]: v } : m)));
  return (
    <>
      <p>
        {linked
          ? 'Estos horarios se muestran en la comunidad vinculada; no crean avisos de visita independientes.'
          : 'Añade cada tipo de reunión y sus horarios. La duración se guarda en minutos. Para avisos de visita se usan horarios semanales presenciales o híbridos. Las reuniones quincenales, mensuales y ocasionales se coordinan por los canales oficiales. En reuniones antiguas sin frecuencia seleccionada conservamos la interpretación de sus notas.'}
      </p>
      {value.map((m, i) => (
        <fieldset className="repeat-card" key={i}>
          <legend>Reunión {i + 1}</legend>
          <Field
            spec={['meeting' + i, 'Tipo de reunión', 'required', catalog.future.meetingTypes]}
            value={m.type}
            onChange={(v) => update(i, 'type', v)}
          />
          <Field
            spec={['audience' + i, 'Público objetivo']}
            value={m.audience}
            onChange={(v) => update(i, 'audience', v)}
          />
          <Field
            spec={[
              'modality' + i,
              'Modalidad',
              'enum',
              Object.fromEntries(catalog.future.modalities.map((v) => [v, v])),
            ]}
            value={m.modality}
            onChange={(v) => update(i, 'modality', v)}
          />
          <Field
            spec={['address' + i, 'Dirección o enlace de reunión']}
            value={m.addressOrUrl}
            onChange={(v) => update(i, 'addressOrUrl', v)}
          />
          <Field
            spec={[
              'recurrence' + i,
              'Frecuencia',
              'enum',
              {
                weekly: 'Semanal',
                fortnightly: 'Quincenal',
                monthly: 'Mensual',
                occasional: 'Ocasional',
              },
            ]}
            value={m.frequency || ''}
            onChange={(v) => update(i, 'frequency', v)}
          />
          {!linked && (
            <Field
              spec={['visits' + i, 'Permitir avisos de visita', 'boolean']}
              value={m.visitsEnabled !== false}
              onChange={(v) => update(i, 'visitsEnabled', v)}
            />
          )}
          <Field
            spec={['frequency' + i, 'Indicaciones y variaciones del horario', 'long']}
            value={m.frequencyNotes}
            onChange={(v) => update(i, 'frequencyNotes', v)}
          />
          {(m.schedule || []).map((s, j) => (
            <div className="schedule-row" key={j}>
              {[
                [
                  'day',
                  'Día',
                  'enum',
                  Object.fromEntries(
                    ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map(
                      (d) => [d, d],
                    ),
                  ),
                ],
                ['startTime', 'Hora', 'time'],
                ['durationMinutes', 'Duración (minutos)', 'number'],
              ].map(([key, label, type, opts]) => (
                <Field
                  key={key}
                  spec={[`schedule${i}-${j}-${key}`, label, type, opts]}
                  value={s[key]}
                  onChange={(v) =>
                    update(
                      i,
                      'schedule',
                      m.schedule.map((t, n) => (n === j ? { ...t, [key]: v } : t)),
                    )
                  }
                />
              ))}
              <button
                className="text-button"
                type="button"
                onClick={() =>
                  update(
                    i,
                    'schedule',
                    m.schedule.filter((_, n) => n !== j),
                  )
                }
              >
                Quitar horario {j + 1}
              </button>
            </div>
          ))}
          <button
            className="secondary"
            type="button"
            disabled={m.schedule?.length >= 14}
            onClick={() =>
              update(i, 'schedule', [...(m.schedule || []), { day: '', startTime: '' }])
            }
          >
            Añadir horario
          </button>
          <button
            type="button"
            className="text-button"
            onClick={() => onChange(value.filter((_, n) => n !== i))}
          >
            Quitar reunión {i + 1}
          </button>
        </fieldset>
      ))}
      <button
        type="button"
        className="secondary"
        disabled={value.length >= 50}
        onClick={() =>
          onChange([
            ...value,
            {
              type: '',
              modality: 'Presencial',
              frequency: 'weekly',
              visitsEnabled: true,
              schedule: [{ day: '', startTime: '' }],
            },
          ])
        }
      >
        Añadir reunión
      </button>
    </>
  );
}
