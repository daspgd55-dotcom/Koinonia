const { rulesReview } = require('./semantic/llm-rag.lab');
const { clauses } = require('./free-search-intent.lab');

const wheelchairContext = /^(?:(?:mi (?:mamá|papá|madre|padre|hij[oa]|herman[oa]|abuel[oa]) usa|uso) silla de ruedas)[.!]\s+(.+)$/iu;
const supportLabels = {
  ramp: 'rampa', accessibleRestroom: 'baño accesible', elevator: 'ascensor',
  signLanguage: 'apoyo en lengua de señas', airConditioning: 'aire acondicionado', kitchen: 'cocina',
};
function labels(criteria) {
  const parts = criteria.map(({field, value, polarity}) => {
    const label = supportLabels[field.split('.').at(-1)] ||
      (field === 'location.parkingAvailability' ? 'estacionamiento' : Array.isArray(value) ? value.join(' o ') : value);
    return (polarity === 'exclude' ? 'excluir ' : '') + label;
  });
  return new Intl.ListFormat('es').format(parts);
}
function readDescription(query) {
  const review = text => rulesReview(text, 'original');
  const original = review(query);
  if (original) return {proposal: original};
  const context = query.match(wheelchairContext);
  if (context) {
    const proposal = review(context[1]);
    if (proposal) {
      const criteria = proposal.intent.requirements.criteria;
      if (criteria.some(c => c.polarity === 'include' && ['ramp','accessibleRestroom','elevator'].some(k=>c.field === 'location.accessibilityDetails.'+k))) return {proposal};
      return {criteria, message:'¿Qué apoyo de accesibilidad necesitas encontrar?'+(criteria.length?' Conservo '+labels(criteria)+'.':'')};
    }
  }
  if (/\bgrupos? chicos?\b/iu.test(query)) {
    const candidate = query.replace(/\b(?:un )?grupo chico\b|\bgrupos chicos\b/giu, 'grupos pequeños')
      .replace(/^(?:vivo en|me (?:cambié|mudé) a) ([\p{L} ]+?) y (?:quiero|busco|necesito) (?:una )?(?:iglesia|comunidad) con /iu,
        'Busco una iglesia en $1 con ');
    const draft = review(candidate);
    if (draft && draft.intent.requirements.criteria.some(c => c.field === 'meetingTypes' && c.polarity === 'include')) {
      const criteria = draft.intent.requirements.criteria.filter(c => c.field !== 'meetingTypes');
      return {criteria, message:'¿Con «grupo chico» te refieres a un grupo pequeño o célula?'+(criteria.length?' Conservo '+labels(criteria)+'.':''), suggestion:candidate};
    }
  }
  const criteria=[], pending=[], interests=[];
  for(const {text} of clauses(query)){
    let part=review(text);
    if(!part){
      for(const match of [...text.matchAll(/\s+y\s+/giu)].reverse()){
        part=review(text.slice(0,match.index));
        if(part){pending.push(text.slice(match.index+match[0].length).replace(/[.!?]+$/, ''));break;}
      }
    }
    if(part){criteria.push(...part.intent.requirements.criteria);interests.push(...part.intent.interests.map(i=>i.text));}
    else pending.push(text);
  }
  const known=[labels(criteria),...interests].filter(Boolean).join(' y ');
  return {criteria,interests,pending,message:known&&pending.length?'Entendí '+known+'. ¿Puedes precisar «'+pending.join(' · ')+'»?':undefined};
}
function emptyDescription(result, criteria, interests){
  const detail=result.sampleDiagnostic||result.doctrineDiagnostic;
  if(detail)return detail;
  const conditions=labels(criteria);
  if(result.exploratory?.length && interests.length){
    const prefix=conditions?'Encontramos iglesias con estas condiciones ('+conditions+'), pero ':'';
    return {code:'interests_unconfirmed',message:prefix+(prefix?'no':'No')+' pudimos confirmar en una misma ficha '+interests.map(i=>'«'+i+'»').join(' y ')+'.'};
  }
  if(conditions)return {code:'requirements_unconfirmed',message:'Ninguna ficha de la muestra confirma todas estas condiciones: '+conditions+'.'};
  return {code:'no_evidence',message:'No encontramos una ficha con información pública suficiente para esta búsqueda.'};
}
module.exports={readDescription,emptyDescription};
