const fs = require('node:fs/promises'),
  path = require('node:path'),
  { createHash } = require('node:crypto'),
  { execFileSync } = require('node:child_process');
const { prepareChurch } = require('../src/services/church-embedding-document.lab');
const hash = (x) => createHash('sha256').update(x).digest('hex');
const out = path.resolve(__dirname, '../../outputs/search-sample-v2');
function grouped(items, key) {
  const result = new Map();
  for (const item of items) {
    const id = item[key];
    if (!result.has(id)) result.set(id, []);
    result.get(id).push(item);
  }
  return result;
}
function summarize(active, plan, previous, exitDocs = []) {
  const old = grouped(active.items, 'churchId'),
    next = grouped(plan.items, 'churchId'),
    exclude = grouped(plan.source.exclusions, 'id');
  const live = new Map([...plan.items, ...exitDocs].map((d) => [d._id, d]));
  const reuse = new Set(plan.changes.reuse),
    retire = new Set(plan.changes.remove),
    generate = new Set(plan.changes.generate);
  const past = new Map((previous?.source.selection || []).map((c) => [c.id, c])),
    selected = new Map(plan.source.selection.map((c) => [c.id, c]));
  const previousExclusions = grouped(previous?.source.exclusions || [], 'id');
  const compatible =
    JSON.stringify(active.model) === JSON.stringify(plan.model) &&
    JSON.stringify(active.versions) === JSON.stringify(plan.versions);
  const rows = [];
  for (const id of new Set([...old.keys(), ...next.keys()])) {
    const before = old.get(id) || [],
      after = next.get(id) || [],
      excluded = exclude.get(id) || [],
      reasons = new Set(excluded.map((x) => x.reason));
    const generated = after.filter((d) => generate.has(d._id)),
      removed = before.filter((d) => retire.has(d._id)),
      kept = after.filter((d) => reuse.has(d._id));
    const valid = before.filter(
      (d) =>
        compatible &&
        hash(d.text) === d.textHash &&
        d.textHash === live.get(d._id)?.textHash &&
        d.documentVersion === live.get(d._id)?.documentVersion,
    );
    const causes = [],
      structured = [],
      prior = past.get(id),
      now = selected.get(id);
    if (!before.length) causes.push('Entrada en la selección');
    if (!after.length) {
      if (reasons.has('selection_limit')) causes.push('Salida por límite de selección');
      else if (['merged', 'inactive', 'not_published', 'showcase'].some((r) => reasons.has(r)))
        causes.push('Pérdida de elegibilidad pública');
      else if (!excluded.length) causes.push('Fuente ausente');
      else causes.push('Sin textos seleccionables');
    }
    const hidden = removed.filter((d) =>
      excluded.some((x) => x.reason === 'hidden' && x.field === d.source.field.split('.').at(-1)),
    );
    const reopened = generated.filter((d) =>
      (previousExclusions.get(id) || []).some(
        (x) => x.reason === 'hidden' && x.field === d.source.field.split('.').at(-1),
      ),
    );
    if (reopened.length) causes.push('Campo anteriormente oculto, hoy público');
    if (
      !before.length &&
      (previousExclusions.get(id) || []).some((x) =>
        ['inactive', 'not_published', 'showcase', 'merged'].includes(x.reason),
      )
    )
      causes.push('Nueva elegibilidad pública');
    if (hidden.length) causes.push('Campo antes público, hoy oculto');
    if (before.length && after.length) {
      if (
        generated.some(
          (d) =>
            !reopened.includes(d) &&
            !before.some((b) => b._id === d._id && b.textHash === d.textHash),
        ) ||
        removed.some((d) => !hidden.includes(d))
      )
        causes.push('Cambios de contenido o contexto');
      if (generated.some((d) => before.some((b) => b._id === d._id && b.textHash === d.textHash)))
        causes.push('Revisión de compatibilidad del vector');
    }
    if (prior && now && prior.commune !== now.commune)
      structured.push('Comuna: ' + prior.commune + ' → ' + now.commune);
    const doctrine = 'doctrine.characteristics';
    if (
      before.length &&
      after.length &&
      [...generated, ...removed].some((d) => d.source.field === doctrine)
    ) {
      const body = (ds) =>
        ds
          .filter((d) => d.source.field === doctrine)
          .map((d) => d.text.slice(d.text.indexOf('\n') + 1))
          .join('\n');
      if (body(before) !== body(after))
        structured.push('Cambió la evidencia doctrinal incluida en la muestra');
    }
    if (!causes.length && !structured.length && prior && now && prior.updatedAt !== now.updatedAt)
      causes.push('Ficha actualizada sin cambios en los fragmentos');
    if (causes.length || structured.length)
      rows.push({
        id,
        causes,
        structured,
        usable: valid.length,
        generate: generated.length,
        reuse: kept.length,
        retire: removed.length,
      });
  }
  return rows;
}
async function main() {
  if (process.argv.slice(2).some((a) => a !== '--public-dns'))
    throw Error('Solo se permite simulación');
  const activeFile = path.join(out, 'active-vectors.json'),
    preview = path.join(out, 'preview.json'),
    reportDir = path.join(out, 'incremental');
  await fs.mkdir(reportDir, { recursive: true });
  const activeRaw = await fs.readFile(activeFile),
    active = JSON.parse(activeRaw);
  const archive = path.join(reportDir, 'base-' + active.planHash + '.json');
  let previous;
  for (const file of [archive, preview]) {
    try {
      const p = JSON.parse(await fs.readFile(file));
      if (p.planHash === active.planHash && hash(JSON.stringify(p.plan)) === active.planHash) {
        previous = p.plan;
        if (file !== archive) await fs.writeFile(archive, JSON.stringify(p));
        break;
      }
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  }
  const limit = previous?.limit || new Set(active.items.map((d) => d.churchId)).size;
  execFileSync(
    process.execPath,
    [
      path.join(__dirname, 'prepare-search-sample-v2.cjs'),
      '--limit=' + limit,
      ...process.argv.slice(2),
    ],
    { stdio: 'inherit' },
  );
  const { plan, planHash } = JSON.parse(await fs.readFile(preview));
  if (
    plan.baseHash !== hash(JSON.stringify(active)) ||
    hash(await fs.readFile(activeFile)) !== hash(activeRaw) ||
    hash(JSON.stringify(plan)) !== planHash
  )
    throw Error('La base o el plan cambió; repite la simulación.');
  const oldIds = new Set(active.items.map((d) => d.churchId)),
    exitIds = plan.source.exclusions
      .filter((x) => x.reason === 'selection_limit' && oldIds.has(x.id))
      .map((x) => x.id);
  let exitDocs = [];
  if (exitIds.length) {
    if (process.argv.includes('--public-dns')) require('node:dns').setServers(['1.1.1.1']);
    const env = require('dotenv').parse(await fs.readFile(path.resolve(__dirname, '../.env')));
    exitDocs = (
      await require('../src/services/semantic/local-repository').mongoReader(env.MONGO_URI)(
        exitIds,
        AbortSignal.timeout(20000),
      )
    ).flatMap(prepareChurch);
  }
  const rows = summarize(active, plan, previous, exitDocs),
    summary = {
      checkedAt: new Date().toISOString(),
      database: plan.database,
      activeHash: hash(activeRaw),
      planHash,
      historicalSelection: !!previous,
      sourceChurches: plan.source.sourceChurches,
      selected: plan.source.selection.length,
      generate: plan.changes.generate.length,
      reuse: plan.changes.reuse.length,
      retire: plan.changes.remove.length,
      affected: rows,
    };
  const note =
    'Los filtros de doctrina, comuna y accesibilidad consultan los datos públicos vigentes. El ascensor no se guarda en los fragmentos: no es posible determinar si cambió, incluso cuando todos los vectores son reutilizables. La comparación de comuna requiere una selección histórica comprobada. Una entrada indica pertenencia nueva a la muestra; su causa histórica exacta puede ser desconocida.';
  const md = [
    '# Simulación incremental v2',
    '',
    summary.checkedAt + ' · ' + summary.database,
    '',
    summary.sourceChurches +
      ' fuentes examinadas; ' +
      summary.selected +
      ' fichas seleccionadas. Generar ' +
      summary.generate +
      ', reutilizar ' +
      summary.reuse +
      ', retirar ' +
      summary.retire +
      '.',
    '',
    rows.length + ' fichas con diferencias observables.',
    '',
    note,
    '',
    '| Ficha | Diferencias | Utilizables ahora | Generar | Reutilizar | Retirar |',
    '|---|---|---:|---:|---:|---:|',
    ...rows.map(
      (r) =>
        '| ' +
        [
          r.id,
          [...r.causes, ...r.structured].join('. '),
          r.usable,
          r.generate,
          r.reuse,
          r.retire,
        ].join(' | ') +
        ' |',
    ),
  ];
  await fs.writeFile(path.join(reportDir, 'informe.md'), md.join('\n') + '\n');
  await fs.writeFile(
    path.join(reportDir, 'informe.json'),
    JSON.stringify({ ...summary, note }, null, 2),
  );
  console.log(md.slice(0, 9).join('\n'));
}
module.exports = { summarize };
if (require.main === module)
  main().catch((e) => {
    console.error(e.code || e.name);
    process.exitCode = 1;
  });
