const { publicMatchExplanation } = require('../../../Frontend/src/publicMatchExplanation.js');
const { readDescription, emptyDescription } = require('./discovery-clarification.lab');
const { publicChurch } = require('./church.service');

// La tarjeta usa la proyección pública de la misma lectura que validó requisitos y fragmentos.
function discoveryCard(raw) {
  const c = publicChurch(raw);
  return {
    _id: String(c._id),
    identification: { name: c.identification.name, description: c.identification.description },
    location: { commune: c.location?.commune, city: c.location?.city, region: c.location?.region },
    christianIdentity: { denomination: c.christianIdentity?.denomination },
    community: { activities: c.community?.activities || [] },
    media: (c.media || []).filter((m) => m.type === 'image' && /^https?:\/\//i.test(m.url || '')),
    meetings: (c.meetings || []).map((m) => ({
      type: m.type,
      schedule: (m.schedule || []).map(({ day, startTime }) => ({ day, startTime })),
    })),
    metadata: { dataStatus: c.metadata?.dataStatus, testData: c.metadata?.testData },
  };
}
async function discover(query, search, signal) {
  const started = performance.now(),
    reading = readDescription(query), proposal = reading.proposal;
  const diagnostic = { query, interpretationMs: Math.round(performance.now() - started) };
  if (!proposal) {
    diagnostic.pending = reading.pending;
    diagnostic.criteria = reading.criteria;
    diagnostic.interests = reading.interests;
    return { status: 'reformulate', data: [], message:reading.message, suggestion:reading.suggestion, diagnostic };
  }
  diagnostic.criteria = proposal.intent.requirements.criteria;
  diagnostic.interests = proposal.intent.interests.map((i) => i.text);
  const at = performance.now(),
    result = await search(proposal.review, { signal, includeDiscoveryCards: true });
  signal?.throwIfAborted();
  diagnostic.retrievalMs = Math.round(performance.now() - at);
  if (result.status !== 'available') {
    diagnostic.code = result.code;
    return {
      status: result.status === 'needs_clarification' ? 'reformulate' : 'unavailable',
      data: [],
      diagnostic,
    };
  }
  const accepted = result.accepted.filter(
    (row) =>
      row.card &&
      row.validation?.eligibleForResults &&
      (!proposal.intent.interests.length ||
        proposal.intent.interests.every((i) =>
          row.topicEvidence?.checks.some((c) => c.interest === i.text && c.supported),
        )),
  );
  diagnostic.exploratory = result.exploratory?.length || 0;
  diagnostic.held = result.held?.length || 0;
  diagnostic.reason =
    result.sampleDiagnostic?.code || result.doctrineDiagnostic?.code || result.topicStatus;
  const empty = accepted.length ? null : emptyDescription(result, diagnostic.criteria, diagnostic.interests);
  if(empty) diagnostic.reason=empty.code;
  diagnostic.evidence = accepted.map((r) => ({
    churchId: r.churchId,
    requirements: r.validation.requirements,
    topics: r.topicEvidence?.checks,
  }));
  return {
    message:empty?.message,
    status: accepted.length ? 'results' : 'empty',
    data: accepted.map((r) => ({
      churchId: r.churchId,
      church: r.card,
      explanation: publicMatchExplanation(r.validation.requirements, r.topicEvidence?.checks),
    })),
    diagnostic,
  };
}
module.exports = { discoveryCard, discover };
