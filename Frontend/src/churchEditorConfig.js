import { catalog } from './catalog';

export const statuses = { draft: 'Borrador', published: 'Publicada', verified: 'Verificada' };
export const sections = [
  [
    'Identificación',
    [
      ['identification.name', 'Nombre de la iglesia', 'required'],
      ['identification.abbreviation', 'Abreviación'],
      ['identification.yearFounded', 'Año de fundación', 'year'],
      ['identification.description', 'Descripción', 'long'],
      ['identification.distinctiveFeatures', 'Características distintivas', 'long'],
    ],
  ],
  [
    'Ubicación',
    [
      ['location.address', 'Dirección'],
      ['location.commune', 'Comuna', 'required', catalog.communes],
      ['location.city', 'Ciudad'],
      ['location.region', 'Región'],
      ['location.postalCode', 'Código postal'],
      [
        'location.parkingAvailability',
        'Estacionamiento',
        'enum',
        { yes: 'Sí', no: 'No', nearby: 'Según disponibilidad del sector', unknown: 'No sabe' },
      ],
      [
        'location.accessibilityLevel',
        'Accesibilidad para personas con movilidad reducida',
        'enum',
        { yes: 'Sí', no: 'No', partial: 'Parcialmente', unknown: 'No sabe' },
      ],
      ['location.accessNotes', 'Indicaciones para llegar', 'long'],
    ],
  ],
  [
    'Identidad cristiana',
    [
      ['christianIdentity.branch', 'Rama', 'text', catalog.branches],
      ['christianIdentity.denomination', 'Denominación', 'text', catalog.denominations],
      ['christianIdentity.associatedTradition', 'Tradición vinculada'],
      ['christianIdentity.network', 'Institución, asociación o red'],
      ['christianIdentity.languages', 'Idiomas', 'multi', catalog.languages],
    ],
  ],
  [
    'Doctrina',
    [
      ['doctrine.officialStatement', 'Declaración oficial de creencias y valores', 'long'],
      ['doctrine.characteristics', 'Doctrina y prácticas', 'multi', catalog.doctrinalTags],
      ['doctrine.soteriology', 'Postura soteriológica', 'text', catalog.future.soteriology],
      ['doctrine.eschatology', 'Postura escatológica', 'text', catalog.future.eschatology],
    ],
  ],
  ['Reuniones', []],
  [
    'Comunidad',
    [
      ['community.musicalStyles', 'Estilos musicales', 'multi-fixed', catalog.musicalStyles],
      ['community.culturalStyle', 'Estilo cultural', 'enum', catalog.culturalStyles],
      ['community.memberRange', 'Rango de miembros', 'text', catalog.future.memberRanges],
      ['community.ministries', 'Ministerios', 'multi', catalog.ministries],
      ['community.activities', 'Actividades', 'multi', catalog.activities],
      ['community.targetGroups', 'Grupos etarios', 'multi', catalog.targetGroups],
      ['community.description', 'Descripción de actividades comunitarias', 'long'],
    ],
  ],
  [
    'Liderazgo público y contacto',
    [
      ['leadership.mainLeader.name', 'Nombre de autoridad principal'],
      ['leadership.mainLeader.role', 'Cargo de autoridad principal'],
      ['contact.website', 'Sitio web', 'url'],
      ['contact.instagram', 'Instagram', 'url'],
      ['contact.facebook', 'Facebook', 'url'],
      ['contact.youtube', 'YouTube', 'url'],
      ['contact.email', 'Correo institucional', 'email'],
      ['contact.phone', 'Teléfono institucional'],
      ['contact.whatsapp', 'WhatsApp institucional (opcional, ejemplo +56912345678)'],
      [
        'contact.officeHours',
        'Horario de atención institucional (días, horas y excepciones; distinto de los cultos)',
        'long',
      ],
    ],
  ],
  [
    'Primera visita',
    [
      ['firstVisit.instructions', 'Indicaciones para nuevos asistentes', 'long'],
      [
        'firstVisit.welcomeSupport',
        'Acompañamiento a personas nuevas',
        'enum',
        { yes: 'Sí', no: 'No', partial: 'Parcialmente', unknown: 'No sabe' },
      ],
      ['firstVisit.welcomeProcess', 'Proceso de bienvenida', 'long'],
    ],
  ],
  [
    'Validación y multimedia',
    [
      ['verification.representativeName', 'Nombre del informante'],
      ['verification.representativeRole', 'Cargo del informante'],
      ['verification.source', 'Fuente de la información'],
      ['verification.authorized', 'Autorización para uso informativo', 'boolean'],
    ],
  ],
];
