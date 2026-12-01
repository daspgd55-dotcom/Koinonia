export const get = (o, path) => path.split('.').reduce((v, k) => v?.[k], o);
export const set = (o, path, value) => {
  const parts = path.split('.'),
    last = parts.pop();
  let v = o;
  parts.forEach((k) => {
    v[k] ??= {};
    v = v[k];
  });
  if (value === undefined) delete v[last];
  else v[last] = value;
};
export const clean = (v) =>
  Array.isArray(v)
    ? v.map(clean)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.entries(v)
            .filter(([k, x]) => !['_id', 'lastUpdated'].includes(k) && x !== '' && x !== undefined)
            .map(([k, x]) => [k, clean(x)])
            .filter(
              ([, x]) => !x || typeof x !== 'object' || Array.isArray(x) || Object.keys(x).length,
            ),
        )
      : v;
export function editable(c) {
  const d = {};
  for (const k of [
    'identification',
    'verification',
    'location',
    'christianIdentity',
    'doctrine',
    'meetings',
    'community',
    'leadership',
    'contact',
    'firstVisit',
    'visitSettings',
    'media',
    'privateFields',
    'meetingTypes',
    'sectionOrder',
  ])
    if (c[k]) d[k] = structuredClone(c[k]);
  for (const [to, from] of [
    ['location.parkingAvailability', 'location.parking'],
    ['location.accessibilityLevel', 'location.accessibility'],
    ['firstVisit.welcomeSupport', 'firstVisit.newVisitorSupport'],
  ])
    if (get(d, to) === undefined && typeof get(d, from) === 'boolean')
      set(d, to, get(d, from) ? 'yes' : 'no');
  if (d.leadership?.mainLeader) d.leadership.mainLeader.id ||= crypto.randomUUID();
  if (d.leadership?.otherLeaders)
    d.leadership.otherLeaders = d.leadership.otherLeaders.map((l) => ({
      ...l,
      id: l.id || crypto.randomUUID(),
    }));
  return clean(d);
}
export function payload(d) {
  const c = clean(structuredClone(d));
  const ids = [c.leadership?.mainLeader, ...(c.leadership?.otherLeaders || [])]
    .filter(Boolean)
    .map((l) => l.id);
  for (const m of c.media || []) if (m.leaderId && !ids.includes(m.leaderId)) delete m.leaderId;
  for (const [from, to] of [
    ['location.parkingAvailability', 'location.parking'],
    ['location.accessibilityLevel', 'location.accessibility'],
    ['firstVisit.welcomeSupport', 'firstVisit.newVisitorSupport'],
  ]) {
    const v = get(c, from);
    if (v) set(c, to, ['yes', 'no'].includes(v) ? v === 'yes' : undefined);
  }
  return c;
}
