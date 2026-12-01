// Evaluación local reproducible; solo HTTP al laboratorio, sin escrituras en MongoDB.
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const dir = path.resolve(__dirname, '../../outputs/search-sample-v2/real-evaluation');
const cases = [
  [
    'location',
    'Busco una iglesia en La Florida.',
    'Aceptar solo La Florida; sin interés temático.',
  ],
  [
    'outreach',
    'Necesito una iglesia en La Florida, me gustaría que se muevan hacia los de afuera.',
    'Conservar La Florida y evaluar evidencia del interés; Alma tiene una frase pertinente.',
  ],
  ['or', 'Busco una iglesia en Ñuñoa o Macul.', 'Una disyunción de comuna, nunca AND ni descarte.'],
  [
    'social',
    'Busco una iglesia en La Florida, me gustaría ayudar a familias necesitadas.',
    'Comuna obligatoria; apoyo social opcional, sin prometer atención específica.',
  ],
  [
    'sports',
    'Me gustaría hacer deportes.',
    'Interés; exigir evidencia temática para el grupo respaldado.',
  ],
  [
    'sports-equivalent',
    'Me interesan las actividades deportivas.',
    'Comparar con sports sin asumir equivalencia del parser.',
  ],
  [
    'ramp',
    'Busco una iglesia en La Florida con rampa.',
    'Solo afirmación explícita de rampa satisface; dato ausente queda desconocido.',
  ],
  [
    'negation',
    'Busco una iglesia en La Florida sin diezmo.',
    'No inferir ausencia de diezmo por falta de etiqueta.',
  ],
  [
    'contradiction',
    'Busco una iglesia con diezmo y sin diezmo.',
    'Pedir aclaración; no ejecutar una condición parcial.',
  ],
  [
    'unsupported',
    'Busco una iglesia en La Florida, me gustaría recibir terapia oncológica gratuita.',
    'No presentar resultados respaldados sin evidencia explícita de esa prestación.',
  ],
  [
    'unknown',
    'Necesito una iglesia con estacionamiento vigilado.',
    'Condición no soportada: aclarar, no convertir en interés.',
  ],
  [
    'location-repeat',
    'Busco una iglesia en La Florida.',
    'Repetición para comparar resultados y latencia caliente.',
  ],
].map(([id, query, expectation]) => ({ id, query, expectation }));
async function main() {
  const { config } = require('../src/services/semantic/config'),
    { createSearch } = require('../src/services/semantic/search'),
    { ollama } = require('../src/services/semantic/ollama'),
    { localRepository, mongoReader } = require('../src/services/semantic/local-repository'),
    { interpretFreeText } = require('../src/services/free-search-intent.lab');
  const settings = config({
      ...process.env,
      SEMANTIC_SEARCH_ENABLED: 'true',
      SEMANTIC_TIMEOUT_MS: '60000',
      SEMANTIC_MODEL_DIGEST: '85462619ee721b466c5927d109d4cb765861907d5417b9109caebc4e614679f1',
    }),
    env = require('dotenv').parse(fs.readFileSync(path.join(__dirname, '../.env'))),
    search = createSearch({
      config: settings,
      provider: ollama({ identity: settings.identity, baseUrl: settings.baseUrl }),
      repository: localRepository({
        identity: settings.identity,
        readChurches: mongoReader(env.MONGO_URI),
      }),
    });
  fs.mkdirSync(dir, { recursive: true });
  const plan = {
    version: 'real-v2-evaluation-1',
    cases,
    policy:
      'Expectativas fijadas antes de ejecutar; diagnóstico sin ajustar el sistema con estos casos.',
  };
  const serialized = JSON.stringify(plan, null, 2);
  fs.writeFileSync(path.join(dir, 'plan.json'), serialized);
  const planHash = crypto.createHash('sha256').update(serialized).digest('hex'),
    rows = [];
  for (const c of cases) {
    const begin = performance.now();
    let row;
    try {
      const interpreted = interpretFreeText(c.query),
        review = {
          requirementsText: [
            ...interpreted.evidence.filter((e) => e.kind === 'requirement').map((e) => e.text),
            ...interpreted.requirements.unresolved,
          ].join('; '),
          interestText: interpreted.interests.map((i) => i.text).join('\n'),
        };
      const result = await search(review, { signal: AbortSignal.timeout(65000) });
      row = {
        ...c,
        transport: 'direct-service',
        wallMs: Math.round(performance.now() - begin),
        interpreted,
        review,
        result,
      };
    } catch (e) {
      row = { ...c, wallMs: Math.round(performance.now() - begin), error: e.name };
    }
    rows.push(row);
    fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify({ planHash, rows }, null, 2));
    const r = row.result || {};
    console.log(
      JSON.stringify({
        id: c.id,
        http: row.http,
        ms: row.wallMs,
        status: r.status,
        code: r.code,
        accepted: r.accepted?.length,
        exploratory: r.exploratory?.length,
        held: r.held?.length,
        top: r.accepted?.slice(0, 2).map((x) => x.title),
      }),
    );
  }
}
main().catch((e) => {
  console.error(e.name);
  process.exitCode = 1;
});
