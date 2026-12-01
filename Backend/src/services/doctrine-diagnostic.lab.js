const field = 'doctrine.characteristics';
function clarify(text) {
  if (/\b(?:sana doctrina|doctrina sana|doctrinalmente sana)\b/iu.test(text))
    return {
      code: 'ambiguous',
      message:
        '¿Qué enseñanza o práctica concreta buscas? Puedes indicar, por ejemplo, Santa Trinidad o bautismo de creyentes.',
    };
  if (/\bprosperidad\b/iu.test(text))
    return {
      code: /\b(?:no|sin)\b/iu.test(text) ? 'unverifiable' : 'position_unrecorded',
      message:
        'Las fichas no declaran una postura verificable sobre la teología de la prosperidad. Conserva la condición para consultarla con la iglesia o edítala.',
    };
  return null;
}
function diagnose(criteria, held) {
  if (!criteria.some((c) => c.field === field) || !held.length) return null;
  const rows = held.map((r) => r.validation.requirements || []);
  const within = rows.filter((rr) =>
    rr.filter((c) => c.field === 'location.commune').every((c) => c.status === 'satisfied'),
  );
  if (!within.length && criteria.some((c) => c.field === 'location.commune'))
    return {
      code: 'location',
      message:
        'Ninguna ficha de la muestra confirma la comuna solicitada. Puedes editar la ubicación y conservar tus condiciones doctrinales.',
    };
  const eligible = within.filter((rr) =>
    rr.filter((c) => c.field !== field).every((c) => c.status === 'satisfied'),
  );
  if (!eligible.length) return null;
  const doctrinal = eligible.map((rr) => rr.filter((c) => c.field === field));
  if (doctrinal.some((rr) => rr.length && rr.every((c) => c.status === 'satisfied'))) return null;
  if (
    criteria.some((c) => c.field === field && c.polarity === 'exclude') &&
    doctrinal.some((rr) =>
      rr.some((c) => c.field === field && c.polarity === 'exclude' && c.status === 'unknown'),
    )
  )
    return {
      code: 'unverifiable',
      message:
        'La ausencia de una etiqueta no confirma su rechazo. Ninguna ficha que cumple las demás condiciones permite confirmar toda la búsqueda.',
    };
  if (doctrinal.every((rr) => rr.some((c) => c.status === 'not_satisfied')))
    return {
      code: 'declared_conflict',
      message:
        'Cada ficha que cumple las demás condiciones declara al menos una práctica que pediste excluir.',
    };
  return {
    code: 'unconfirmed',
    message:
      'Las fichas que cumplen las demás condiciones no confirman públicamente todas las creencias solicitadas. Puedes revisar las condiciones o consultar a la iglesia.',
  };
}
module.exports = { clarify, diagnose };
