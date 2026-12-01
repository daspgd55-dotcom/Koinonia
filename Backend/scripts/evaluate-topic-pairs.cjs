const fs = require('node:fs'),
  path = require('node:path');
const { checkInterest } = require(process.argv[3] || '../src/services/search-topic-evidence.lab');
const corpus = require('../../outputs/search-sample-v2/active-vectors.json');
const pairs = require('./fixtures/topic-pairs-v2.json');
const rows = [];
for (const [group, label, base, variant, expected] of pairs.filter(
  (p) => p[0] === process.argv[2],
)) {
  const item = corpus.items.find(
    (d) =>
      d.source.field === 'community.activities' &&
      d.text.split('\n')[1]?.split(': ')[1]?.split(', ').includes(label),
  );
  if (!item) throw Error('Falta evidencia para ' + label);
  const sources = [{ field: item.source.field, text: item.text.split('\n').slice(1).join('\n') }];
  for (const [interest, wanted] of [
    [base, true],
    [variant, expected],
  ]) {
    const result = checkInterest(interest, sources);
    rows.push({
      group,
      interest,
      wanted,
      actual: result.supported,
      field: item.source.field,
      document: item._id,
      textHash: item.textHash,
      source: sources[0].text,
      matched: result.matched,
    });
  }
}
console.log(JSON.stringify(rows, null, 2));
