const fs = require('node:fs'),
  path = require('node:path');
const root = path.resolve(__dirname, '../..');
const groups = [
  [
    'actividad',
    'Me interesa ',
    [
      'hacer deporte con los vecinos',
      'practicar deportes',
      'participar en actividades deportivas',
      'jugar voleibol después del culto',
      'salir a caminar con adultos mayores',
      'armar un equipo de fútbol femenino',
      'organizar una corrida solidaria',
      'participar en retiros junto a otras personas',
      'participar en campamentos de invierno',
      'hacer deporte sin competir',
    ],
  ],
  [
    'música',
    'Me gustaría ',
    [
      'cantar en un coro de adultos',
      'participar en reuniones de alabanza',
      'aprender guitarra desde cero',
      'practicar música coral',
      'escuchar himnos tradicionales',
      'tocar teclado durante la alabanza',
      'participar en un taller de percusión',
      'aprender dirección coral',
      'asistir a un concierto de música cristiana',
      'integrarme al equipo audiovisual',
    ],
  ],
  [
    'servicio',
    'Me interesa ',
    [
      'participar en voluntariado',
      'colaborar con voluntarios del barrio',
      'ayudar a familias necesitadas',
      'participar en ayuda social',
      'preparar almuerzos para personas mayores',
      'repartir ropa de abrigo',
      'acompañar a personas hospitalizadas',
      'colaborar en una despensa comunitaria',
      'ayudar con trámites a migrantes',
      'apoyar a cuidadores de enfermos',
    ],
  ],
  [
    'aprendizaje',
    'Quisiera conocer ',
    [
      'cursos bíblicos de iniciación',
      'cursos junto a otras personas',
      'talleres de lectura para niños',
      'conferencias sobre historia cristiana',
      'un instituto bíblico nocturno',
      'grupos de estudio de la Biblia',
      'clases de griego bíblico',
      'capacitaciones para líderes juveniles',
      'encuentros de formación para matrimonios',
      'actividades de alfabetización digital',
    ],
  ],
  [
    'territorio',
    '',
    [
      'La Florida',
      'Macul',
      'Providencia',
      'Puente Alto',
      'Santiago',
      'Maipú',
      'Cerrillos',
      'Ñuñoa',
      'La Reina',
      'San Miguel',
    ].map(
      (c, i) =>
        'Busco iglesia en ' +
        c +
        '; me interesa ' +
        [
          'hacer deportes junto a otras personas',
          'participar en campamentos',
          'cantar en un coro juvenil',
          'apoyar a familias necesitadas',
          'participar en conferencias',
          'ayudar en eventos familiares',
          'integrarme a un grupo de oración',
          'participar en retiros de silencio',
          'acompañar a jóvenes del barrio',
          'servir en visitas domiciliarias',
        ][i],
    ),
  ],
  [
    'identidad',
    '',
    [
      'bautista',
      'luterana',
      'anglicana',
      'metodista',
      'presbiteriana',
      'adventista',
      'bautista',
      'luterana',
      'anglicana',
      'metodista',
    ].map(
      (v, i) =>
        'Busco iglesia ' +
        v +
        '; me gustaría ' +
        [
          'participar en bautismos',
          'conocer su historia local',
          'cantar himnos con otras personas',
          'ayudar en voluntariado',
          'participar en estudios bíblicos',
          'asistir a un campamento familiar',
          'colaborar en evangelismo',
          'aprender sobre la Reforma',
          'escuchar música de órgano',
          'visitar encuentros juveniles',
        ][i],
    ),
  ],
  [
    'alternativas',
    '',
    [
      'Macul o Santiago',
      'Providencia o La Reina',
      'Cerrillos o Maipú',
      'San Miguel o Ñuñoa',
      'La Florida o Puente Alto',
      'Maipú o Santiago',
      'Ñuñoa o La Florida',
      'La Reina o Macul',
      'Santiago o Providencia',
      'Puente Alto o San Miguel',
    ].map(
      (v, i) =>
        'Busco iglesia en ' +
        v +
        '; me interesa ' +
        [
          'la ayuda social',
          'el voluntariado',
          'participar en deportes',
          'la música de cámara',
          'conocer testimonios de fundación',
          'participar en eventos familiares',
          'colaborar con jóvenes migrantes',
          'la oración en grupo',
          'participar en conferencias',
          'hacer caminatas en familia',
        ][i],
    ),
  ],
  [
    'acceso',
    '',
    [
      'ascensor',
      'rampa',
      'baño accesible',
      'ascensor',
      'rampa',
      'baño accesible',
      'ascensor',
      'rampa',
      'ascensor',
      'rampa',
    ].map(
      (v, i) =>
        'Necesito iglesia con ' +
        v +
        '; me interesa ' +
        [
          'participar en reuniones de alabanza',
          'asistir a retiros',
          'participar en voluntariado',
          'conocer sus actividades deportivas',
          'asistir a talleres de música',
          'participar en campamentos',
          'escuchar conferencias',
          'asistir a eventos familiares',
          'colaborar con el coro',
          'participar en cursos',
        ][i],
    ),
  ],
  [
    'obligación específica',
    'Necesito una iglesia con ',
    [
      'transporte nocturno adaptado desde mi domicilio',
      'intérprete de quechua todos los domingos',
      'guardería abierta después de medianoche',
      'enfermería pediátrica permanente',
      'acompañamiento jurídico gratuito los martes',
      'préstamo de sillas anfibias',
      'estacionamiento para bicicletas de carga',
      'menú certificado para celíacos en los retiros',
      'traducción simultánea al coreano',
      'biblioteca braille con préstamo a domicilio',
    ],
  ],
  [
    'lenguaje natural',
    '',
    [
      '¿Dónde podría ir a cantar en familia cerca de Macul?',
      '¿Hay alguna iglesia bautista ubicada en La Reina?',
      'Quiero una comunidad donde pueda conocer gente mientras hago deportes',
      'Me atrae la idea de servir en una olla común',
      'En Ñuñoa quisiera aprender más sobre la Biblia',
      'Me interesa la oración, pero necesito acceso sin escalones',
      'Busco iglesia sin retiros; me interesa el voluntariado',
      'Me gustaría descubrir cómo comenzó la iglesia en su barrio',
      'Me interesa cantar y me gustaría ayudar a familias necesitadas',
      'Necesito una iglesia en Macul y fuera de Macul',
    ],
  ],
];
const cases = groups.flatMap(([category, prefix, items]) =>
  items.map((s, i) => ({
    category,
    query: prefix + s,
    expectation:
      category === 'obligación específica' || s.endsWith('fuera de Macul')
        ? 'Aclarar o abstenerse de recomendar sin comprobar todo el requisito'
        : 'Conservar cada condición, alternativa e interés. Admitir únicamente evidencia pública específica; abstención válida si falta.',
    id: category + '-' + (i + 1),
  })),
);
if (new Set(cases.map((c) => c.query)).size !== 100)
  throw Error('Se requieren cien consultas distintas');
fs.writeFileSync(
  path.join(root, 'Backend/scripts/fixtures/descriptive-100.json'),
  JSON.stringify(cases, null, 2),
);
