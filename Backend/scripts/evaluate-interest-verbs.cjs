// Regresión aislada de interpretación y respaldo textual; no usa red ni base de datos.
const assert = require('node:assert/strict'),
  { interpretFreeText } = require('../src/services/free-search-intent.lab'),
  { buildIntent } = require('../src/services/search-intent.lab'),
  { checkInterest } = require('../src/services/search-topic-evidence.lab');
let checks = 0;
const verify = (condition) => {
  assert.ok(condition);
  checks++;
};
for (const query of [
  'Me gustaría hacer deportes.',
  'Me interesan las actividades deportivas.',
  'Me atraen los deportes.',
]) {
  const r = interpretFreeText(query);
  verify(!r.needsClarification && r.requirements.criteria.length === 0 && r.interests.length === 1);
  const reconstructed = buildIntent({ requirementsText: '', interestText: r.interests[0].text });
  verify(!reconstructed.needsClarification);
}
for (const query of [
  'Necesito una iglesia con estacionamiento vigilado.',
  'Me gustaría hacer deportes sin diezmo.',
  'Me interesa ayudar pero necesito rampa.',
  'Busco una iglesia con diezmo y sin diezmo.',
])
  verify(interpretFreeText(query).needsClarification);
const mixed = interpretFreeText(
  'Busco una iglesia en Ñuñoa o Macul, me interesan las actividades deportivas.',
);
verify(
  !mixed.needsClarification &&
    mixed.requirements.criteria.length === 1 &&
    mixed.interests.length === 1,
);
verify(
  Array.isArray(mixed.requirements.criteria[0].value) &&
    mixed.requirements.criteria[0].value.length === 2,
);
verify(
  buildIntent({ requirementsText: 'Me gustaría hacer deportes.', interestText: '' })
    .needsClarification,
);
const supported = (request, text) =>
  checkInterest(request, [{ field: 'identification.description', text }]);
for (const text of [
  'Movernos hacia los de afuera',
  'Nos movemos hacia los de afuera',
  'Se mueven hacia los de afuera',
]) {
  const r = supported('que se muevan hacia los de afuera', text);
  verify(r.supported);
  verify(r.sources[0].text === text && r.sources[0].aliases[0].concept === 'mover_hacia_afuera');
}
for (const text of [
  'No nos movemos hacia los de afuera',
  'Antes nos movíamos hacia los de afuera',
  'Planeamos movernos hacia los de afuera',
  'Queremos movernos hacia los de afuera',
  'Nos moveremos hacia los de afuera',
  'Nos movemos hacia dentro',
  'Tenemos evangelismo',
])
  verify(!supported('que se muevan hacia los de afuera', text).supported);
verify(!supported('no se muevan hacia los de afuera', 'Nos movemos hacia los de afuera').supported);
verify(!supported('Santa Cena', 'Eucaristía').supported);
verify(supported('hacer deportes', 'Actividades deportivas').supported);
console.log(
  JSON.stringify({
    checks,
    passed: true,
    scope: 'isolated interpretation and textual evidence; no human utility claim',
  }),
);
