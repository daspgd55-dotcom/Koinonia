import React,{useState} from 'react';
import { cardPhoto } from './mediaPlacement';
import { imageProps } from './imageDelivery';
import { imagePosition } from './Photos';
const name = c => c.identification?.name || 'Comunidad';
const safeUrl = (value) => {
  try {
    const u = new URL(value);
    return ['https:', 'http:'].includes(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
};
function Art() {
  return (
    <div className="church-art" aria-hidden="true">
      <span>✝</span>
      <i />
      <small>KOINONÍA · COMUNIDADES</small>
    </div>
  );
}
export default function ChurchSearchCard({ church: c, preview=false }) {
  const photos = (c.media || []).filter((x) => x.type === 'image' && safeUrl(x.url)),
    photo = cardPhoto(photos),
    [failedUrl, setFailedUrl] = useState(null);
  const meeting = (c.meetings || [])
      .flatMap((m) => (m.schedule || []).map((t) => ({ ...t, type: m.type })))
      .find((t) => t.day && t.startTime),
    activities = (c.community?.activities || []).slice(0, 2);
  return (
    <article className="church-card">
      {photo && photo.url !== failedUrl ? (
        <img
          className="search-card-photo"
          {...imageProps(photo.url, 640, '(max-width:700px) 100vw, 40vw')}
          decoding="async"
          alt={photo.title || 'Presentación de ' + name(c)}
          style={imagePosition(photo)}
          loading="lazy"
          onError={() => setFailedUrl(photo.url)}
        />
      ) : (
        <Art />
      )}
      <div className="church-card-body">
        <span className="church-tag">
          {c.christianIdentity?.denomination || 'Denominación sin informar'}
        </span>
        <h3>{name(c)}</h3>
        {c.identification?.description && <p className="church-card-description">{c.identification.description}</p>}
        <p>
          {[c.location?.address, c.location?.commune].filter(Boolean).join(', ') ||
            'Ubicación sin informar'}
        </p>
        {Number.isFinite(c.distanceMeters) && (
          <p className="distance">A {(c.distanceMeters / 1000).toFixed(1)} km en línea recta</p>
        )}
        <p className="search-card-meeting">
          {meeting
            ? `${meeting.type} · ${meeting.day} ${meeting.startTime}`
            : 'Horario sin informar'}
        </p>
        {activities.length > 0 && (
          <div className="search-card-activities">
            {activities.map((x) => (
              <span key={x}>{x}</span>
            ))}
          </div>
        )}
        <small>
          {c.metadata?.testData
            ? 'Datos de prueba'
            : c.metadata?.dataStatus === 'verified'
              ? 'Ficha verificada'
              : preview && !['published','verified'].includes(c.metadata?.dataStatus) ? 'Borrador' : 'Ficha publicada'}
        </small>
        {preview ? <span className="secondary full">Ver comunidad →</span> : <a className="secondary full" href={'#/iglesia/' + c._id}>
          Ver comunidad<span className="sr-only"> {name(c)}</span> →
        </a>}
      </div>
    </article>
  );
}
