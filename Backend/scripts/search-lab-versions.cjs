// Identidad del código, nunca configuración privada ni secretos.
const fs = require('node:fs'),
  path = require('node:path'),
  { createHash } = require('node:crypto');
function versions() {
  const root = path.resolve(__dirname, '..'),
    files = [
      '../Frontend/src/catalog.js',
      'src/services/free-search-intent.lab.js',
      'src/services/search-intent.lab.js',
      'src/services/search-requirements.lab.js',
      'src/services/requirement-interpretation.lab.js',
      'src/services/search-topic-evidence.lab.js',
      'src/services/church-embedding-document.lab.js',
      'src/services/semantic/search.js',
      'src/services/semantic/llm-rag.lab.js',
      'src/services/semantic/ollama.js',
      'src/services/semantic/local-repository.js',
      'scripts/serve-search-lab-v2.cjs',
      'scripts/search-lab-ui/lab.js',
      'scripts/search-lab-ui/feedback.js',
    ];
  return {
    schema: 'lab-code-hashes-v1',
    files: Object.fromEntries(
      files.map((f) => [
        f,
        createHash('sha256')
          .update(fs.readFileSync(path.join(root, f)))
          .digest('hex'),
      ]),
    ),
  };
}
module.exports = { versions };
