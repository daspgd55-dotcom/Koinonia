export const categories = {
  gathering: 'Encuentro',
  community_service: 'Servicio comunitario',
  evangelism: 'Evangelización',
  retreat: 'Retiro',
  workshop: 'Taller',
  cultural: 'Actividad cultural',
  festivities: 'Festividades',
  other: 'Otro',
};
export const publications = { draft: 'Borrador', published: 'Publicado', archived: 'Archivado' },
  states = { scheduled: 'Programado', cancelled: 'Cancelado', finished: 'Finalizado' },
  modalities = { in_person: 'Presencial', online: 'En línea', hybrid: 'Mixta' },
  participations = {
    free: 'Entrada libre',
    registration: 'Inscripción requerida',
    invitation: 'Invitación',
  };
export const localInput = (value) =>
  value ? new Date(new Date(value).getTime() - 10800000).toISOString().slice(0, 16) : '';
export const dateLabel = (value) =>
  value && !Number.isFinite(+new Date(value))
    ? 'Fecha y hora incompletas'
    : value
      ? new Intl.DateTimeFormat('es-CL', {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'Etc/GMT+3',
        }).format(new Date(value))
      : 'Fecha por definir';
export const emptyEvent = () => ({
  openCollaboration: false,
  title: '',
  description: '',
  category: 'other',
  communityId: '',
  startsAt: '',
  endsAt: '',
  modality: 'in_person',
  venue: '',
  location: { address: '', commune: '' },
  onlineUrl: '',
  audience: [],
  cover: null,
  participation: 'free',
  participationConditions: '',
  registrationInstructions: '',
  registrationUrl: '',
  contact: {},
  privateFields: { email: false, phone: false },
});
export function editEvent(e) {
  const d = Object.fromEntries(
    Object.keys(emptyEvent()).map((k) => [k, structuredClone(e[k] ?? emptyEvent()[k])]),
  );
  d.startsAt = localInput(e.startsAt);
  d.endsAt = localInput(e.endsAt);
  return d;
}
const clean = (obj) =>
  Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== '' && v !== undefined));
export function eventPayload(d, original) {
  const instant = (key) =>
    original?.[key] && d[key] === localInput(original[key]) ? original[key] : d[key] || null;
  return {
    ...d,
    communityId: d.communityId || null,
    startsAt: instant('startsAt'),
    endsAt: instant('endsAt'),
    venue: d.venue.trim() || null,
    location:
      d.modality === 'online' || !Object.values(d.location || {}).some(Boolean)
        ? null
        : clean(d.location),
    onlineUrl: d.modality === 'in_person' ? null : d.onlineUrl.trim() || null,
    registrationUrl: d.registrationUrl.trim() || null,
    audience: d.audience.map((v) => v.trim()).filter(Boolean),
    contact: clean(d.contact),
    cover: d.cover ? clean(d.cover) : null,
  };
}
export function pendingEvent(d, church, groups, original) {
  const values = eventPayload(d, original),
    instant = (v) => new Date(v + (/(?:Z|[+-]\d{2}:\d{2})$/.test(v) ? '' : '-03:00')),
    missing = [];
  if (!d.title.trim()) missing.push('Nombre del evento');
  if (!d.description.trim()) missing.push('Descripción');
  if (!d.startsAt || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(d.startsAt))
    missing.push('Fecha y hora de inicio');
  if (
    d.endsAt &&
    (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(d.endsAt) ||
      !d.startsAt ||
      instant(values.endsAt) <= instant(values.startsAt))
  )
    missing.push('Término posterior al inicio');
  if (d.modality !== 'online') {
    if (!d.location?.address?.trim()) missing.push('Dirección');
    if (!d.location?.commune?.trim()) missing.push('Comuna');
  }
  if (d.modality !== 'in_person' && !/^https?:\/\//i.test(d.onlineUrl))
    missing.push('Enlace de acceso válido');
  if (
    d.participation === 'registration' &&
    !d.registrationUrl.trim() &&
    !d.registrationInstructions.trim()
  )
    missing.push('Enlace o instrucciones de inscripción');
  if (d.participation === 'invitation' && !d.participationConditions.trim())
    missing.push('Condiciones de la invitación');
  if (
    !church.active ||
    !['published', 'verified'].includes(church.metadata?.dataStatus) ||
    !church.metadata?.firstPublishedByAdminAt
  )
    missing.push('Primera publicación autorizada y ficha de iglesia pública');
  if (d.communityId && groups.find((g) => g._id === d.communityId)?.status !== 'published')
    missing.push('Comunidad organizadora publicada');
  return missing;
}
