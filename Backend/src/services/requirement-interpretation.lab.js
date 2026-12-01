// Gramática local conservadora. No ejecuta instrucciones ni delega autoridad a un LLM.
const normalize = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
// Node 24 del laboratorio puede leer directamente el módulo ESM del catálogo público.
const { catalog: publicCatalog } = require('../../../Frontend/src/catalog.js');
const communes = publicCatalog.communes,
  vocabulary = [];
function add(field, value, aliases = [value]) {
  for (const alias of aliases) vocabulary.push({ phrase: normalize(alias), field, value });
}
// Una petición general admite la misma etiqueta pública en distintas secciones.
for (const value of ['Evangelismo', 'Formación bíblica'])
  add(
    'publicPractice',
    value,
    value === 'Evangelismo'
      ? [
          value,
          'evangelismos',
          'donde evangelicen',
          'donde se evangelice',
          'que evangelicen',
          'que evangelice',
        ]
      : [value],
  );
for (const value of publicCatalog.activities)
  add(
    'community.activities',
    value,
    value === 'Cursos / institutos' ? [value, 'cursos', 'institutos'] : [value],
  );
add('community.activities', 'Actividades deportivas', ['deporte', 'deportes']);
for (const value of publicCatalog.future.meetingTypes) {
  const aliases =
    value === 'Grupo pequeño / célula'
      ? [
          'grupos pequeños o células',
          'células o grupos pequeños',
          'grupo pequeño',
          'grupos pequeños',
          'célula',
          'células',
        ]
      : [];
  add('meetingTypes', value, [value, ...aliases]);
}
for (const value of publicCatalog.doctrinalTags)
  add('doctrine.characteristics', value, [
    'práctica ' + value,
    ...(publicCatalog.activities.includes(value) ? [] : [value]),
    ...(value === 'Santa Trinidad' ? ['Trinidad'] : []),
  ]);
for (const value of publicCatalog.ministries)
  add('community.ministries', value, ['ministerio de ' + value]);
for (const value of publicCatalog.denominations) add('christianIdentity.denomination', value);
for (const value of publicCatalog.branches)
  add('christianIdentity.branch', value, [
    value,
    'de ' + value,
    'rama ' + value,
    'de rama ' + value,
  ]);
for (const value of publicCatalog.languages)
  add('christianIdentity.languages', value, [
    'idioma ' + value,
    'donde hablen ' + value,
    'donde se hable ' + value,
  ]);
for (const value of publicCatalog.targetGroups)
  add('community.targetGroups', value, ['grupo de ' + value]);
for (const value of publicCatalog.musicalStyles)
  add('community.musicalStyles', value, ['estilo musical ' + value]);
for (const value of Object.keys(publicCatalog.culturalStyles))
  add('community.culturalStyle', value, [value]);
add('location.parkingAvailability', 'yes', ['estacionamiento']);
for (const value of communes)
  add('location.commune', value, [
    'en ' + value,
    'en la comuna de ' + value,
    'que este en ' + value,
  ]);
for (const [key, aliases] of Object.entries({
  airConditioning: ['aire acondicionado'],
  kitchen: ['cocina'],
  ramp: ['rampa'],
  accessibleRestroom: ['baño accesible'],
  elevator: ['ascensor'],
  signLanguage: ['intérprete de lengua de señas', 'apoyo en lengua de señas'],
}))
  add('location.accessibilityDetails.' + key, 'yes', aliases);
vocabulary.sort((a, b) => b.phrase.length - a.phrase.length);
function interpret(query) {
  if (typeof query !== 'string' || !query.trim() || query.length > 1000)
    throw Error('INVALID_QUERY');
  const fail = () => ({ criteria: [], unresolved: [query] });
  let text = normalize(query)
    .replace(/[.!?]+$/, '')
    .trim();
  // No se interpreta una disyunción, preferencia o doble negación como condición AND.
  if (
    /\b(?:pero|aunque|excepto|preferiria|preferiblemente|quizas|no solo|no quiero|no busco|no necesito)\b/.test(
      text,
    )
  )
    return fail();
  // Solo se aplica el verbo de creencia a valores del catálogo doctrinal.
  text = text
    .replace(/^quisiera encontrar /, 'quiero encontrar ')
    .replace(/^quisiera (?:una )?(iglesia|comunidad) /, 'busco una $1 ')
    .replace(
      /^que (no )?(crea|crean|afirme|afirmen|enseñe|ensene|ensenen|profese|profesen) /,
      'iglesia que $1$2 ',
    );
  const start = text.match(
    /^(?:busco|necesito|quiero(?: encontrar| conocer)?) (?:una |una comunidad |una iglesia )/,
  );
  if (/^que /.test(text)) text = 'iglesia ' + text;
  if (/^quiero participar en .+ de una iglesia$/.test(text))
    text = text.slice('quiero participar en '.length, -' de una iglesia'.length);
  else if (
    /^(?:(?:busco|necesito|quiero(?: encontrar| conocer)?) )?(?:una )?(?:iglesia|comunidad)(?: cristiana)?\s+/.test(
      text,
    )
  ) {
    text = text.replace(
      /^(?:(?:busco|necesito|quiero(?: encontrar| conocer)?) )?(?:una )?(?:iglesia|comunidad)(?: cristiana)?\s+/,
      '',
    );
  } else if (start) {
    text = text.slice(start[0].length);
    text = text.replace(/^(?:iglesia|comunidad)\s+/, '');
  } else if (/^(?:busco|necesito|quiero) un ministerio de /.test(text))
    text = text.replace(/^(?:busco|necesito|quiero) un /, '');
  else return fail();
  let polarity = 'include',
    criteria = [];
  while (text) {
    // Una identidad libre debe coincidir con una declaración pública completa.
    const identity = text.match(/^que sea ([a-z]+(?: [a-z]+){0,7})(?= en |$)/);
    if (identity) {
      const label = identity[1].split(' en ')[0];
      if (/\b(?:no|sin|ni|o|y|que|con|sana|sano|prosperidad|pero|fuera|cerca)\b/.test(label))
        return fail();
      const exact = vocabulary.find(
        (v) =>
          v.phrase === label &&
          [
            'christianIdentity.branch',
            'christianIdentity.denomination',
            'doctrine.characteristics',
          ].includes(v.field),
      );
      criteria.push({
        field: exact?.field || 'identityDeclaration',
        value: exact?.value || label,
        polarity: 'include',
      });
      text = text.slice(('que sea ' + label).length).trim();
      if (!text) break;
      if (text.startsWith('en ')) continue;
      return fail();
    }
    const belief = text.match(
      /^(?:(?:que|donde) )?(no )?(?:crea[n]? en|afirme[n]?|ensene[n]?|profese[n]?) (?:el |la |los |las )?/,
    );
    if (belief) {
      polarity = belief[1] ? 'exclude' : 'include';
      text = text.slice(belief[0].length);
    }
    const modifier =
      !belief &&
      text.match(
        /^(con|sin|(?:que|donde) (?:no )?(?:tengan?|realicen?|ofrezcan?|organicen?|practiquen?|hagan?))\s+/,
      );
    if (modifier) {
      polarity =
        modifier[1] === 'sin' || /^(?:que|donde) no /.test(modifier[1]) ? 'exclude' : 'include';
      text = text.slice(modifier[0].length).replace(/^(?:el|la|los|las)\s+/, '');
    }
    // Un nombre se comprueba por igualdad con una comunidad publicada de esa iglesia.
    const linked =
      !belief &&
      text.match(/^(?:comunidad vinculada|(?:un )?grupo llamado) ([a-z0-9]+(?: [a-z0-9]+){0,11})$/);
    if (linked) {
      if (/\b(?:sin|con|pero|y|o|no)\b/.test(linked[1])) return fail();
      criteria.push({ field: 'linkedCommunityNames', value: linked[1], polarity });
      break;
    }
    const term = vocabulary.find(
      (v) =>
        (!belief || v.field === 'doctrine.characteristics') &&
        (text === v.phrase || text.startsWith(v.phrase + ' ') || text.startsWith(v.phrase + ',')),
    );
    if (!term) return fail();
    // Un complemento de ubicación tiene su propia polaridad; no hereda «sin deportes».
    const effective =
      term.field === 'location.commune'
        ? modifier && polarity === 'exclude'
          ? 'exclude'
          : 'include'
        : polarity;
    text = text.slice(term.phrase.length).trim();
    let value = term.value;
    if (term.field === 'location.commune' && text.startsWith('o ')) {
      if (effective !== 'include') return fail();
      const alternatives = [term.value];
      while (text.startsWith('o ')) {
        text = text.slice(2).replace(/^(?:en la comuna de|en)\s+/, '');
        const next = [...communes]
          .sort((a, b) => b.length - a.length)
          .find(
            (c) =>
              text === normalize(c) ||
              text.startsWith(normalize(c) + ' ') ||
              text.startsWith(normalize(c) + ','),
          );
        if (!next) return fail();
        if (!alternatives.includes(next)) alternatives.push(next);
        if (alternatives.length > 6) return fail();
        text = text.slice(normalize(next).length).trim();
      }
      value = alternatives.length > 1 ? alternatives : alternatives[0];
    }
    const entry = { field: term.field, value, polarity: effective },
      prior = criteria.find(
        (c) => c.field === entry.field && JSON.stringify(c.value) === JSON.stringify(entry.value),
      );
    if (prior && prior.polarity !== entry.polarity) return fail();
    if (!prior) criteria.push(entry);
    if (criteria.length > 12) return fail();
    if (!text) break;
    if (text.startsWith('en ')) {
      polarity = 'include';
      continue;
    }
    // Los modificadores inician otro requisito aunque no haya una conjunción.
    if (
      /^(?:que (?:no )?(?:crean? en|afirmen?|ensenen?|profesen?)|con|sin|que (?:no )?(?:tengan?|realicen?|ofrezcan?|organicen?|practiquen?|hagan?))\s+/.test(
        text,
      )
    )
      continue;
    const connector = text.match(/^(?:,\s*(?:y\s+)?|y\s+)/);
    if (!connector) return fail();
    text = text.slice(connector[0].length);
    if (!text) return fail();
  }
  return criteria.length ? { criteria, unresolved: [] } : fail();
}
module.exports = {
  interpret,
  phrases: () => vocabulary.map(({ field, value, phrase }) => ({ field, value, phrase })),
  catalog: () =>
    Object.fromEntries(
      [...new Set(vocabulary.map((v) => v.field))].map((field) => [
        field,
        [...new Set(vocabulary.filter((v) => v.field === field).map((v) => v.value))],
      ]),
    ),
};
