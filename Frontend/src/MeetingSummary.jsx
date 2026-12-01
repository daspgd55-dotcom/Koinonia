import React from 'react';
export default function MeetingSummary({ meetings = [] }) {
  return meetings.length ? (
    <div className="linked-meeting-summary">
      {meetings.map((m, i) => (
        <div className="meeting-compact" key={i}>
          <strong>{m.type || 'Reunión'}</strong>
          {m.modality && <p>{m.modality}</p>}
          <p>
            {m.schedule?.length
              ? m.schedule
                  .map((s) =>
                    [s.day, s.startTime, s.durationMinutes ? `(${s.durationMinutes} min)` : null]
                      .filter(Boolean)
                      .join(' '),
                  )
                  .join(' · ')
              : 'Horario por confirmar'}
          </p>
          {m.frequencyNotes && <p>{m.frequencyNotes}</p>}
          {m.addressOrUrl &&
            (/^https?:\/\//i.test(m.addressOrUrl) ? (
              <a href={m.addressOrUrl} target="_blank" rel="noopener noreferrer">
                Ver reunión ↗
              </a>
            ) : (
              <p>{m.addressOrUrl}</p>
            ))}
        </div>
      ))}
    </div>
  ) : null;
}
