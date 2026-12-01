const fs = require('node:fs'),
  path = require('node:path');
const directory = process.argv[2];
const rows = JSON.parse(fs.readFileSync(path.join(directory, 'results.json'))),
  plan = JSON.parse(fs.readFileSync(path.join(directory, 'plan.json')));
if (rows.length !== 100 || rows.some((r, i) => r.query !== plan.cases[i].query))
  throw Error('Lote incompleto');
const sum = (xs, fn) => xs.filter(fn).length;
const classes = (r) =>
  r.status !== 'available'
    ? r.status
    : r.counts.accepted
      ? 'con apoyo'
      : r.counts.exploratory
        ? 'solo exploratorios'
        : 'sin candidatos';
const group = Object.groupBy(rows, (r) => r.category);
const report = [
  '# Cien búsquedas descriptivas en la muestra v2',
  '',
  'Cada consulta pasó por la revisión local por reglas. Las revisiones completas se confirmaron para recuperar resultados y solicitar la explicación extractiva. Se conservó la consulta original. La segunda interpretación opcional del LLM no forma parte de este recorrido. El lote está construido para diagnóstico y pondera diez familias por igual. Los porcentajes no estiman el comportamiento de usuarios reales.',
  '',
  '| Familia | Con apoyo | Solo exploratorios | Sin candidatos | Aclaración | Error técnico |',
  '|---|---:|---:|---:|---:|---:|',
];
for (const [label, xs] of [...Object.entries(group), ['Total', rows]])
  report.push(
    '| ' +
      [
        label,
        ...[
          'con apoyo',
          'solo exploratorios',
          'sin candidatos',
          'clarification',
          'unavailable',
        ].map((k) => sum(xs, (r) => classes(r) === k)),
      ].join(' | ') +
      ' |',
  );
report.push(
  '',
  '## Tiempos por etapa',
  '',
  'Mediana y percentil 90 de las operaciones ejecutadas. Los tiempos de explicación excluyen las abstenciones previas a generar.',
  '',
);
for (const [key, label] of [
  ['reviewMs', 'Revisión'],
  ['retrievalMs', 'Recuperación'],
  ['ragMs', 'Explicación en consultas con resultados aceptados'],
]) {
  const vals = rows
    .filter((r) => key !== 'ragMs' || r.counts?.accepted > 0)
    .map((r) => r[key])
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  report.push(
    '- ' +
      label +
      ' (' +
      vals.length +
      '): ' +
      [0.5, 0.9].map((p) => Math.round(vals[Math.ceil(p * vals.length) - 1]) + ' ms').join(' / '),
  );
}
report.push(
  '',
  '## Consultas y evidencia',
  '',
  'La etiqueta «sin candidatos» indica que no llegó ningún resultado aceptado ni exploratorio. Consultar las validaciones para distinguir incumplimiento y datos faltantes. Una abstención temática por sí sola no demuestra un defecto.',
  '',
);
for (const [i, r] of rows.entries()) {
  report.push('### ' + (i + 1) + '. ' + r.query, '', 'Resultado: ' + classes(r) + '.');
  if (r.review)
    report.push(
      '',
      'Condiciones revisadas: ' +
        (r.review.requirementsText || 'ninguna') +
        '. Interés: ' +
        (r.review.interestText || 'ninguno') +
        '.',
    );
  for (const x of [...(r.accepted || []), ...(r.exploratory || [])].slice(0, 3)) {
    report.push(
      '',
      '- ' +
        x.title +
        ' · ' +
        (x.topicEvidence?.status || x.validation?.status) +
        ' · ' +
        (x.fragment || '').split('\n').slice(1).join(' '),
    );
  }
  for (const e of r.rag?.explanations || []) report.push('', 'Explicación: ' + e.text);
  report.push('');
}
fs.writeFileSync(path.join(directory, 'informe.md'), report.join('\n'));
