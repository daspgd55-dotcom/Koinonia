const test = require('node:test'),
  assert = require('node:assert/strict');
const { checkInterest } = require('../src/services/search-topic-evidence.lab');
const { rulesReview } = require('../src/services/semantic/llm-rag.lab');
const { interpretFreeText } = require('../src/services/free-search-intent.lab');
const { buildIntent } = require('../src/services/search-intent.lab');
test('la población y su actividad necesitan evidencia vinculada', () => {
  const check = (interest, field, text) => checkInterest(interest, [{ field, text }]).supported;
  assert.equal(
    check('formación para matrimonios', 'community.ministries', 'Matrimonios, Formación bíblica'),
    false,
  );
  assert.equal(
    check(
      'formación para matrimonios',
      'identification.description',
      'Ofrecemos formación para matrimonios',
    ),
    true,
  );
  assert.equal(
    check('ayudar a familias necesitadas', 'community.activities', 'Ayuda social'),
    false,
  );
  assert.equal(
    check(
      'ayudar a familias necesitadas',
      'identification.description',
      'Brindamos ayuda social a familias necesitadas',
    ),
    true,
  );
});
test('conserva por separado intereses originales y editados', () => {
  const q = 'Me interesa cantar y me gustaría ayudar a familias necesitadas';
  const texts = ['cantar', 'ayudar a familias necesitadas'];
  assert.deepEqual(
    rulesReview(q, 'test').intent.interests.map((i) => i.text),
    texts,
  );
  assert.deepEqual(
    buildIntent({ interestText: texts.join('\n') }).interests.map((i) => i.text),
    texts,
  );
});
test('ubicación antepuesta, proximidad y contradicciones', () => {
  const q = 'En Macul quisiera aprender más sobre música';
  const i = rulesReview(q, 'test').intent;
  assert.equal(i.requirements.criteria[0].value, 'Macul');
  assert.equal(i.interests[0].text, 'aprender más sobre música');
  const near = interpretFreeText('¿Dónde podría ir a cantar en familia cerca de Ñuñoa?');
  assert.equal(near.interests[0].text, 'cantar en familia');
  assert.deepEqual(near.requirements.unresolved, ['cerca de Ñuñoa?']);
  assert.equal(near.requirements.criteria.length, 0);
  assert.ok(
    interpretFreeText('Necesito una iglesia en Santiago y fuera de Santiago').needsClarification,
  );
});

test('el tema se acredita con el significado del campo y el alcance del pasaje', () => {
  const check = (interest, field, text) => checkInterest(interest, [{field, text}]);
  const style = (interest) => check(interest, 'community.musicalStyles', 'Góspel');
  assert.equal(style('la música').sources[0].text, 'Góspel');
  for (const interest of ['clases de música','música barroca','cupos para el coro'])
    assert.equal(style(interest).supported, false);
  const text = (interest, source) => check(interest, 'community.description', source);
  assert.equal(text('conocer su historia','Nuestra historia comenzó en 2008. Nunca necesitas venir acompañado.').supported,true);
  assert.equal(text('conocer su historia','Compartimos nuestras historias personales.').supported,false);
  assert.equal(text('ayudar a mis vecinos','Ofrecemos jornadas de apoyo vecinal.').supported,true);
  for(const source of ['Ayuda social','Nuestra historia comenzó con apoyo vecinal','Planeamos jornadas de apoyo vecinal','No ofrecemos apoyo vecinal','Ofrecemos apoyo vecinal. Ya no se realiza.'])
    assert.equal(text('ayudar a mis vecinos',source).supported,false);
  assert.equal(text('inscribirme para ayudar a mis vecinos','Ofrecemos jornadas de apoyo vecinal.').supported,false);
});
