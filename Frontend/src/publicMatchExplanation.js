export function publicMatchExplanation(requirements = [], topics = []) {
  const clauses = [];
  for (const requirement of requirements) {
    const value = requirement.evidence?.value;
    if (value == null) continue;
    if (requirement.field === 'location.commune') clauses.push('La iglesia está en ' + value + '.');
    else if (requirement.field === 'christianIdentity.denomination')
      clauses.push('Su denominación es ' + value + '.');
    else if (requirement.field === 'location.parkingAvailability')
      clauses.push(
        'La ficha indica que ' +
          (value === 'yes' ? 'dispone de ' : 'no dispone de ') +
          'estacionamiento.',
      );
    else if (requirement.field.startsWith('location.accessibilityDetails.')) {
      const names = {
        airConditioning: 'aire acondicionado',
        kitchen: 'cocina',
        ramp: 'rampa',
        accessibleRestroom: 'baño accesible',
        elevator: 'ascensor',
        signLanguage: 'apoyo en lengua de señas',
      };
      clauses.push(
        'La ficha indica que ' +
          (value === 'yes' ? 'dispone de ' : 'no dispone de ') +
          names[requirement.field.split('.').at(-1)] +
          '.',
      );
    } else clauses.push('La ficha declara «' + value + '».');
  }
  for (const topic of topics) {
    const source = topic.sources?.[0]?.text;
    if (source)
      clauses.push(
        'Para tu interés en «' + topic.interest + '», la ficha menciona «' + source + '».',
      );
  }
  return clauses.join(' ');
}
