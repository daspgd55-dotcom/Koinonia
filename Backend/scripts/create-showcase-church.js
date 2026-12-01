// Solo inserciones en la base sintética. Sin --apply genera una vista previa local.
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto'),
  mongoose = require('mongoose');
const Church = require('../src/models/church.model'),
  Community = require('../src/models/linked-community.model');
const { church: churchSchema } = require('../src/validation/schemas'),
  communitySchema = require('../src/validation/linked-community').create;
const { checklist } = require('../src/services/church-quality.service');
const ROOT = path.resolve(__dirname, '../..'),
  DATABASE = 'koinonia_synthetic_test_v2',
  BATCH = 'showcase-senderos-2026-11-05',
  OUT = path.join(ROOT, 'outputs', BATCH);
const oid = (key) =>
  new mongoose.Types.ObjectId(
    crypto
      .createHash('sha256')
      .update(BATCH + key)
      .digest('hex')
      .slice(0, 24),
  );
const uuid = (n) => `f483bd96-d732-4709-9ba2-${String(n).padStart(12, '0')}`,
  actor = new mongoose.Types.ObjectId('000000000000000000000201'),
  churchId = oid('church');
const address = 'Pasaje Senderos del Encuentro 184',
  meeting = (
    n,
    type,
    audience,
    day,
    time,
    duration,
    frequency = 'weekly',
    notes = 'Cada semana',
  ) => ({
    id: uuid(n),
    type,
    audience,
    modality: 'Presencial',
    addressOrUrl: address,
    frequency,
    frequencyNotes: notes,
    visitsEnabled: false,
    schedule: [{ day, startTime: time, durationMinutes: duration }],
  });
const payload = {
  identification: {
    name: 'Iglesia Evangélica Senderos de Gracia',
    abbreviation: 'IESG',
    yearFounded: 2008,
    description:
      'Somos una iglesia cristiana evangélica en Providencia, formada por personas de distintas edades e historias que desean seguir a Jesús y compartir su esperanza en la vida cotidiana. Nos reunimos para conocer la Biblia, orar, celebrar nuestra fe y acompañarnos con cercanía. Creemos que una comunidad sana se construye con relaciones honestas, servicio generoso y espacio para hacer preguntas.\n\nNuestra historia comenzó en 2008 con un pequeño grupo de familias que compartía estudios bíblicos y apoyo vecinal. Hoy mantenemos ese espíritu de casa abierta: recibir a quien llega, cuidar a quienes atraviesan dificultades y servir al barrio con constancia. Puedes venir aunque nunca hayas participado en una iglesia o estés retomando tu camino de fe.',
    distinctiveFeatures:
      'Predicación bíblica explicada con ejemplos cotidianos; comunidad intergeneracional; grupos pequeños durante la semana; acompañamiento para primeras visitas; formación progresiva para nuevos creyentes; servicio vecinal y participación de familias. Las actividades de niños cuentan con inscripción presencial y entrega a su adulto responsable.',
  },
  verification: {
    authorized: false,
    source:
      'Creación editorial sintética autorizada por el propietario; showcase-senderos-2026-11-05',
  },
  location: {
    address,
    commune: 'Providencia',
    city: 'Santiago',
    region: 'Región Metropolitana de Santiago',
    countryCode: 'CL',
    coordinates: { type: 'Point', coordinates: [-70.609, -33.435] },
    parkingAvailability: 'nearby',
    accessibilityLevel: 'partial',
    parking: false,
    accessibility: false,
    accessNotes:
      'Acceso principal a nivel de vereda y salón de reuniones en primer piso. Baño accesible y espacio reservado para personas con movilidad reducida. Algunas salas de talleres se encuentran en un segundo piso sin ascensor; el equipo puede coordinar actividades en el salón principal. No contamos con estacionamiento propio ni con interpretación permanente en lengua de señas.',
  },
  christianIdentity: {
    branch: 'Protestante',
    denomination: 'Evangélica',
    associatedTradition: 'Evangélica congregacional',
    network: 'Fraternidad Cristiana Caminos de Esperanza',
    languages: ['Español'],
  },
  doctrine: {
    officialStatement:
      'Creemos en un solo Dios, Padre, Hijo y Espíritu Santo, creador y sustentador de toda vida. Reconocemos la Biblia como autoridad para nuestra fe y conducta, y buscamos comprenderla responsablemente en su contexto.\n\nConfesamos a Jesucristo como Señor y Salvador: su vida, muerte y resurrección nos anuncian el amor de Dios y la reconciliación que recibimos por gracia mediante la fe. El Espíritu Santo nos guía a una vida de oración, santidad, servicio y amor al prójimo.\n\nPracticamos el bautismo de creyentes por inmersión y celebramos la Santa Cena el primer domingo de cada mes. Entendemos la iglesia como una comunidad de discípulos que aprende, adora y sirve. Afirmamos la esperanza de la resurrección y el regreso de Cristo, sin fijar fechas ni convertir las diferencias secundarias en barreras para la comunión.',
    characteristics: [
      'Autoridad de las Escrituras',
      'Bautismo de creyentes',
      'Santa Cena',
      'Predicación',
      'Culto contemporáneo',
      'Evangelización',
      'Misiones',
      'Formación bíblica',
    ],
    soteriology: 'Arminianismo',
    eschatology: 'Sin postura definida',
  },
  privateFields: {
    musicalStyles: false,
    culturalStyle: false,
    accessibilityLevel: false,
    soteriology: false,
    eschatology: false,
    email: false,
    phone: false,
  },
  sectionOrder: ['intro', 'visit', 'meetings', 'doctrine', 'life', 'contact'],
  meetingTypes: [
    'Culto principal',
    'Estudio bíblico',
    'Reunión de oración',
    'Reunión de jóvenes',
    'Escuela dominical',
    'Grupo pequeño / célula',
  ],
  meetings: [
    meeting(1, 'Culto principal', 'Familias intergeneracionales', 'Domingo', '11:00', 90),
    meeting(2, 'Escuela dominical', 'Niños de 4 a 12 años', 'Domingo', '11:20', 60),
    meeting(3, 'Estudio bíblico', 'Adultos y jóvenes', 'Miércoles', '19:30', 75),
    meeting(4, 'Reunión de oración', 'Toda la comunidad', 'Martes', '19:30', 60),
    meeting(
      5,
      'Reunión de jóvenes',
      'Adolescentes y jóvenes de 15 a 29 años',
      'Viernes',
      '19:00',
      120,
    ),
    meeting(
      6,
      'Encuentro de mujeres',
      'Mujeres adultas',
      'Sábado',
      '10:30',
      90,
      'monthly',
      'Segundo sábado de cada mes',
    ),
    meeting(
      7,
      'Encuentro de hombres',
      'Hombres adultos',
      'Sábado',
      '09:00',
      90,
      'monthly',
      'Tercer sábado de cada mes',
    ),
    meeting(
      8,
      'Encuentro de adultos mayores',
      'Adultos mayores y acompañantes',
      'Jueves',
      '16:00',
      90,
      'fortnightly',
      'Primer y tercer jueves de cada mes',
    ),
    meeting(
      9,
      'Servicio comunitario',
      'Adultos y jóvenes acompañados',
      'Sábado',
      '10:00',
      150,
      'monthly',
      'Cuarto sábado de cada mes',
    ),
    meeting(
      10,
      'Grupo pequeño / célula',
      'Matrimonios y familias',
      'Sábado',
      '17:00',
      90,
      'monthly',
      'Primer sábado de cada mes',
    ),
  ],
  community: {
    musicalStyles: ['Himnodia Clásica', 'Música Cristiana Contemporánea (MCC) / Worship'],
    culturalStyle: 'Estilo Moderado',
    targetGroups: [
      'Niños',
      'Adolescentes',
      'Jóvenes',
      'Adultos',
      'Adultos mayores',
      'Familias intergeneracionales',
    ],
    ministries: [
      'Jóvenes',
      'Niños',
      'Matrimonios',
      'Familias',
      'Adultos mayores',
      'Música / alabanza',
      'Misiones',
      'Evangelismo',
      'Acción social',
      'Ayuda comunitaria',
      'Formación bíblica',
      'Consejería',
      'Oración',
    ],
    activities: [
      'Reuniones de Alabanza',
      'Campamentos',
      'Retiros',
      'Voluntariado',
      'Ayuda social',
      'Cursos / institutos',
      'Eventos familiares',
      'Actividades deportivas',
      'Confraternidades',
      'Bautismos',
    ],
    memberRange: '100-200',
    description:
      'Nuestra vida comunitaria continúa más allá del domingo. Ofrecemos espacios de conversación, lectura bíblica y oración para distintas etapas de la vida, junto con jornadas de apoyo vecinal y encuentros familiares. El equipo de alabanza combina himnos y canciones contemporáneas con participación congregacional.\n\nLa formación incluye un recorrido de fundamentos de la fe, preparación para el bautismo y talleres de servicio. El acompañamiento pastoral ofrece escucha y orientación espiritual; no sustituye la atención psicológica o médica profesional. Las iniciativas solidarias se coordinan con discreción, cuidando la dignidad y privacidad de quienes participan.',
  },
  leadership: {
    mainLeader: { id: uuid(101), name: 'Matías Arancibia Salcedo', role: 'Pastor principal' },
    otherLeaders: [
      {
        id: uuid(102),
        name: 'Elisa Valdés Montecinos',
        role: 'Pastora de formación y acompañamiento',
      },
      { id: uuid(103), name: 'Tomás Leiva Cifuentes', role: 'Coordinador de jóvenes' },
      {
        id: uuid(104),
        name: 'Daniela Riquelme Olivares',
        role: 'Coordinadora de infancia y familias',
      },
      { id: uuid(105), name: 'Gabriel Mella Saavedra', role: 'Coordinador de alabanza' },
      {
        id: uuid(106),
        name: 'Claudia Farías Robledo',
        role: 'Coordinadora de servicio comunitario',
      },
    ],
  },
  contact: {},
  media: [],
  visitSettings: {
    accessMode: 'all',
    representativeIds: [],
    emailEnabled: false,
    emailRecipients: [],
  },
  firstVisit: {
    requestsEnabled: false,
    welcomeSupport: 'yes',
    newVisitorSupport: true,
    instructions:
      'Puedes llegar unos 15 minutos antes de la reunión del domingo. El equipo de bienvenida te orientará sobre el salón, los baños y los espacios para niños. No necesitas vestimenta especial: ven con ropa cómoda. La participación en cantos y ofrendas es voluntaria. Puedes asistir sin conocer previamente a alguien y quedarte después para conversar.',
    welcomeProcess:
      'Al llegar encontrarás un equipo de bienvenida que puede acompañarte hasta tu asiento y explicarte cómo se desarrolla la reunión. Las familias pueden conocer primero el espacio infantil y permanecer con sus hijos si lo prefieren. Al finalizar compartimos un momento de conversación. Si deseas acompañamiento posterior, puedes solicitarlo personalmente; no incorporamos a nadie a grupos de comunicación sin su consentimiento.',
  },
};
const groups = [
  [
    'Senderos Joven',
    'youth',
    ['Adolescentes', 'Jóvenes'],
    'Tomás Leiva Cifuentes',
    'Coordinador de jóvenes',
    [5],
    'Un espacio para construir amistades, conversar sobre fe y vida cotidiana, y aprender a servir. Cada encuentro combina bienvenida, música, reflexión bíblica y conversación en grupos pequeños. Durante el año realizamos actividades deportivas, retiros y jornadas solidarias. Los menores participan con conocimiento de sus adultos responsables.',
  ],
  [
    'Semillas de Gracia',
    'ministry',
    ['Niños', 'Familias'],
    'Daniela Riquelme Olivares',
    'Coordinadora de infancia',
    [2],
    'Acompañamos a niños de 4 a 12 años con historias bíblicas, actividades creativas y juegos adecuados a su edad. El equipo recibe a cada familia, registra la asistencia presencial y entrega a los niños únicamente al adulto responsable. Las familias pueden conocer el espacio antes de decidir su participación.',
  ],
  [
    'Mujeres en Camino',
    'ministry',
    ['Adultos'],
    'Elisa Valdés Montecinos',
    'Coordinadora',
    [6],
    'Encuentros de lectura bíblica, oración y apoyo entre mujeres en distintas etapas de la vida. Compartimos experiencias con respeto, sin exigir relatos personales. También organizamos talleres prácticos y colaboramos en las iniciativas de servicio de la iglesia.',
  ],
  [
    'Hombres de Buen Ánimo',
    'ministry',
    ['Adultos'],
    'Sebastián Orellana Véliz',
    'Coordinador',
    [7],
    'Un espacio de amistad, formación y responsabilidad cotidiana. Conversamos sobre familia, trabajo, fe y cuidado mutuo a la luz de la Biblia. Los encuentros incluyen desayuno compartido y planificación de tareas de servicio para la comunidad.',
  ],
  [
    'Raíces y Esperanza',
    'ministry',
    ['Adultos mayores'],
    'Inés Sepúlveda Rojas',
    'Coordinadora',
    [8],
    'Reuniones de conversación, música, lectura bíblica y actividades de memoria para adultos mayores. Valoramos sus historias y participación en la vida de la iglesia. Los acompañantes son bienvenidos y las actividades se realizan en el primer piso.',
  ],
  [
    'Manos al Barrio',
    'volunteering',
    ['Adultos', 'Jóvenes'],
    'Claudia Farías Robledo',
    'Coordinadora de voluntariado',
    [9],
    'Organizamos apoyo vecinal mediante clasificación de alimentos, preparación de aportes solidarios y jornadas de colaboración práctica. Cada participante recibe una orientación previa. No publicamos fotografías ni historias de las personas acompañadas sin autorización, y el apoyo no exige participar en reuniones de la iglesia.',
  ],
  [
    'Hogares que Acompañan',
    'ministry',
    ['Familias intergeneracionales'],
    'Elisa Valdés Montecinos',
    'Coordinadora de familias',
    [10],
    'Un encuentro mensual para fortalecer vínculos familiares mediante conversación, oración y herramientas prácticas de comunicación. Recibimos matrimonios, personas que crían solas y familias en distintas etapas. El espacio busca acompañar sin juzgar y orientar hacia apoyo profesional cuando corresponde.',
  ],
];
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const data = churchSchema.parse(payload),
    church = new Church({
      ...data,
      _id: churchId,
      createdBy: actor,
      updatedBy: actor,
      active: true,
      metadata: { testData: true, dataStatus: 'published' },
      importInfo: {
        batchId: BATCH,
        sourceFile: 'Backend/scripts/create-showcase-church.js',
        importedAt: new Date(),
        issues: [
          'Contenido editorial sintético, incluidos líderes, asociación, dirección y coordenadas aproximadas. Sin verificación institucional.',
        ],
      },
    });
  const communities = groups.map(
    ([name, type, audience, leader, role, ids, description], i) =>
      new Community({
        ...communitySchema.parse({
          churchId: String(churchId),
          name,
          type,
          audience,
          description,
          leaders: [{ name: leader, role }],
          schedules: { mode: 'church', meetingIds: ids.map(uuid) },
          location: { mode: 'church' },
        }),
        _id: oid('community' + i),
        status: 'published',
        createdBy: actor,
        updatedBy: actor,
      }),
  );
  await church.validate();
  for (const c of communities) await c.validate();
  const preview = {
    database: DATABASE,
    batchId: BATCH,
    church: church.toObject(),
    communities: communities.map((c) => c.toObject()),
    checklist: checklist(church),
    provenance: {
      kind: 'synthetic',
      scope:
        'Todos los textos, personas, asociación, dirección y coordenadas son inventados; comuna y ciudad son referencias geográficas.',
      excluded: ['imágenes', 'redes', 'sitios web', 'enlaces', 'experiencias', 'contactos reales'],
      institutionalAuthorization: false,
    },
  };
  fs.writeFileSync(path.join(OUT, 'preview.json'), JSON.stringify(preview, null, 2));
  if (!process.argv.includes('--apply'))
    return console.log(
      JSON.stringify({
        mode: 'local_preview',
        id: String(churchId),
        meetings: data.meetings.length,
        communities: communities.length,
        percent: preview.checklist.percent,
        writes: 0,
      }),
    );
  require('dotenv').config({ path: path.join(ROOT, 'Backend/.env'), quiet: true });
  require('node:dns').setServers(['1.1.1.1']);
  await mongoose.connect(process.env.MONGO_URI, {
    dbName: DATABASE,
    autoIndex: false,
    autoCreate: false,
    serverSelectionTimeoutMS: 15000,
  });
  const db = mongoose.connection.db;
  if (db.databaseName !== DATABASE) throw Error('Base incorrecta');
  const creator = await db
    .collection('users')
    .findOne({ role: 'admin' }, { projection: { _id: 1 }, sort: { _id: 1 } });
  if (!creator) throw Error('No existe una cuenta administradora');
  church.createdBy = creator._id;
  church.updatedBy = creator._id;
  for (const c of communities) {
    c.createdBy = creator._id;
    c.updatedBy = creator._id;
  }
  const existing = await Church.findOne({
    $or: [{ _id: churchId }, { 'identification.name': data.identification.name }],
  }).lean();
  if (existing) throw Error('La ficha ya existe: no se sobrescribe ni se duplica.');
  const before = {
    churches: await Church.countDocuments(),
    communities: await Community.countDocuments(),
  };
  fs.writeFileSync(
    path.join(OUT, 'before.json'),
    JSON.stringify(
      {
        at: new Date(),
        before,
        plannedIds: [churchId, ...communities.map((c) => c._id)],
        preexistingTargetRecords: [],
      },
      null,
      2,
    ),
  );
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await Church.create([church.toObject()], { session });
      await Community.create(
        communities.map((c) => c.toObject()),
        { session, ordered: true },
      );
    });
  } finally {
    await session.endSession();
  }
  const saved = await Church.findById(churchId).lean(),
    linked = await Community.find({ churchId }).lean();
  const result = {
    status: 'created',
    database: DATABASE,
    id: String(churchId),
    name: saved.identification.name,
    before,
    after: {
      churches: await Church.countDocuments(),
      communities: await Community.countDocuments(),
    },
    linked: linked.length,
    percent: checklist(saved).percent,
    publicUrl: 'https://koinonia-yvr2.onrender.com/#/iglesia/' + churchId,
  };
  fs.writeFileSync(
    path.join(OUT, 'created.json'),
    JSON.stringify({ result, church: saved, communities: linked }, null, 2),
  );
  console.log(JSON.stringify(result));
}
main()
  .catch((e) => {
    console.error(
      JSON.stringify({
        status: 'failed',
        type: e.name,
        ...(e.name === 'ZodError'
          ? { issues: e.issues }
          : e.name === 'Error'
            ? { message: e.message.replace(/mongodb(?:\+srv)?:\/\/\S+/g, '[OCULTO]') }
            : {}),
      }),
    );
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
