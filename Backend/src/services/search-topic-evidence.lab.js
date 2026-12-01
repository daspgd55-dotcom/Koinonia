// Corroboración léxica conservadora: no certifica pertinencia ni usa umbral vectorial.
const normalize = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const { catalog } = require('../../../Frontend/src/catalog.js');
const musicalStyles = new Set(catalog.musicalStyles.map(normalize));
const ignored = new Set(
  'a al algo alguna algunos ante como con de del desde donde el ella ellos en entre es esa ese esta este esto hacia hay la las lo los me mi mis muy o para por que se si sin sobre su sus te tu un una unas unos y iglesia iglesias comunidad comunidades congregacion congregaciones cristiana cristianas interesa interes gustaria busco necesito quiero conocer participar colaborar ofrezca tenga organice ensene encuentros actividades personas'.split(
    ' ',
  ),
);
function terms(text) {
  return [
    ...new Set(
      (normalize(text).match(/[a-z0-9]+/g) || [])
        .filter((w) => w.length > 2 && !ignored.has(w))
        .map((w) => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w)),
    ),
  ];
}
const concepts = [
  {
    id: 'grupo_pequeno',
    label: 'grupo pequeño / célula',
    pattern: /\b(?:grupos? pequenos? (?:o|\/) celulas?|grupos? pequenos?|celulas?)\b/g,
  },
  // Formas presentes e infinitivas de la misma expresión; no equivale a evangelismo ni a un servicio.
  {
    id: 'mover_hacia_afuera',
    label: 'moverse hacia los de afuera',
    pattern:
      /\b(?:mover(?:me|te|se|nos|os)?|muevo|mueves|mueve|movemos|moveis|mueven|mueva|muevas|movamos|movais|muevan) hacia (?:los de )?afuera\b/g,
  },
  {
    id: 'servicio_vecinal',
    label: 'servicio a vecinos',
    pattern: /\b(?:(?:ayudar|apoyar|servir) a (?:mis |los |nuestros )?vecinos|(?:jornadas? de )?(?:apoyo|servicio|ayuda) vecinal|servir al barrio)\b/g,
  },
  {
    id: 'apoyo_social',
    label: 'apoyo social',
    pattern:
      /\b(?:ayuda social|ayuda comunitaria|apoyo social|(?:apoyar|apoye|ayudar|ayude) (?=a (?:los |las )?(?:vecinos|personas|familias)))\b/g,
  },
  {
    id: 'actividad_deportiva',
    label: 'actividad deportiva',
    pattern: /\b(?:actividades deportivas|(?:practicar|hacer) deportes|deportes)\b/g,
  },
];
function semantic(text) {
  let normalized = normalize(text),
    aliases = [];
  for (const c of concepts)
    normalized = normalized.replace(c.pattern, (match) => {
      aliases.push({ concept: c.id, label: c.label, expression: match });
      return c.id.replaceAll('_', '') + ' ';
    });
  return { terms: terms(normalized), aliases };
}
// Estas propiedades son listas de etiquetas en la proyección pública, incluso con valores históricos.
const listFields = new Set([
  'community.activities',
  'community.ministries',
  'community.targetGroups',
  'community.musicalStyles',
  'community.culturalStyles',
  'doctrine.characteristics',
]);
function passages(source, content) {
  if (listFields.has(source.field)) return content.split(/,\s*/);
  return content.split(/[.!?;\n]+/).filter(Boolean);
}
function checkInterest(interest, sources) {
  // El complemento genérico de compañía no cambia el tema. Cualquier calificador posterior sigue en la consulta.
  const subject = interest.replace(/\b(?:con|junto (?:a|con)) otras personas\b/giu, ' ');
  const request = semantic(subject),
    required = request.terms;
  // Abstenerse frente a negaciones, hipótesis o temporalidad: no probar presencia por palabras aisladas.
  const uncertain =
    /\b(?:no|sin|nunca|antes|anteriormente|dejamos|dej[oó]|suspendid[oa]s?|cancelad[oa]s?|quiz[aá]s|ojal[aá]|planeamos|planificamos|proyectamos|queremos|quisieramos|deseamos|esperamos|intentaremos|moveremos|moveriamos|futuro)\b/iu;
  const matches = sources
    .map((s) => {
      const content = s.text.replace(/^[^:\n]+:\s*/, ''),
        parts = passages(s, content);
      return parts.map((part, index) => {
        const evidence = semantic(part);
        if (s.field === 'community.musicalStyles' && musicalStyles.has(normalize(part.trim())))
          evidence.terms.push('musica');
        // Una frase contigua puede retirar expresamente una actividad recién mencionada.
        const withdrawal = /^\s*(?:(?:pero|actualmente|ahora|hoy)\s+)*(?:ya no|(?:est[aá]n?|quedaron?|fue(?:ron)?)\s+(?:suspendid|cancelad)|(?:la[s]?|lo[s]?)\s+(?:suspendimos|cancelamos))/iu;
        const institutionalHistory = /^(?:conocer )?(?:su|la) historia$/u.test(normalize(subject.trim()));
        const historicalAccount = /\b(?:nuestra historia|historia de (?:la iglesia|la congregacion)|fundacion|fundad[ao]|fundamos|se fundo|comenzamos|nuestros origenes)\b/u.test(normalize(part));
        const withdrawn = withdrawal.test(parts[index + 1] || '');
        const found = required.filter((t) => evidence.terms.includes(t));
        return {
          field: s.field,
          text: part.trim(),
          matched: found,
          aliases: evidence.aliases,
          supported:
            required.length > 0 &&
            !uncertain.test(interest) &&
            !uncertain.test(listFields.has(s.field) ? content : part) &&
            !withdrawn &&
            (!institutionalHistory || historicalAccount) &&
            !(required.includes('serviciovecinal') && /\b(?:comenzo|comenzamos|fundacion|en aquel entonces|antiguamente)\b/u.test(normalize(part))) &&
            found.length === required.length,
        };
      });
    })
    .flat();
  const supported = matches.filter((m) => m.supported),
    best = supported[0] || [...matches].sort((a, b) => b.matched.length - a.matched.length)[0];
  return {
    interest,
    terms: required,
    matched: best?.matched || [],
    supported: !!supported.length,
    unconfirmed: required.filter((term) => !best?.matched.includes(term)),
    partialSource:
      !supported.length && best?.matched.length ? { field: best.field, text: best.text } : null,
    aliases: request.aliases,
    sources: supported.map(({ field, text, aliases }) => ({ field, text, aliases })),
    reason: supported.length ? 'single_passage_support' : 'insufficient_or_ambiguous_evidence',
  };
}
function assessTopics(result, fragments) {
  const interests = result.intent.interests;
  if (!interests.length) return { ...result, exploratory: [], topicStatus: 'not_requested' };
  const groups = new Map();
  for (const f of fragments) {
    const id = String(f.churchId),
      body = f.text.split('\n').slice(1).join('\n');
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push({ field: f.source.field, text: body, terms: new Set(terms(body)) });
  }
  const accepted = [],
    exploratory = [];
  for (const row of result.accepted) {
    const sources = groups.get(String(row.churchId)) || [],
      checks = interests.map((i) => checkInterest(i.text, sources));
    const supported = checks.every((c) => c.supported),
      item = {
        ...row,
        topicEvidence: {
          status: supported ? 'textual_support' : 'unconfirmed',
          checks,
          method: 'controlled-concepts-v6',
        },
      };
    (supported ? accepted : exploratory).push(item);
  }
  return {
    ...result,
    accepted,
    exploratory,
    topicStatus: accepted.length ? 'textual_support' : 'insufficient_evidence',
  };
}
module.exports = { assessTopics, terms, checkInterest };
