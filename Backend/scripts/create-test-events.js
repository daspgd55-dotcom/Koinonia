// Semillas ficticias de eventos: solo base sintética, sin modificar iglesias ni cuentas.
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto'),
  { parseArgs } = require('node:util');
const mongoose = require('mongoose'),
  Event = require('../src/models/event.model'),
  Church = require('../src/models/church.model');
const validation = require('../src/validation/event'),
  svc = require('../src/services/event.service'),
  { visible } = require('../src/services/church.service');
const { DATABASE, configureDns, failureDetails } = require('./import-test-dataset');
const ROOT = path.resolve(__dirname, '../..'),
  BATCH = 'test-events-2026-10-18-v1',
  oid = (s) =>
    new mongoose.Types.ObjectId(
      crypto
        .createHash('sha256')
        .update(BATCH + ':' + s)
        .digest('hex')
        .slice(0, 24),
    );
const templates = [
  {
    slug: 'transicion-19-octubre',
    title: 'Pausa de oración: comenzamos la semana juntos',
    category: 'gathering',
    start: '2026-10-19T11:00:00-03:00',
    end: '2026-10-19T12:00:00-03:00',
    audience: ['Adultos', 'Adultos mayores'],
    description:
      'Te invitamos a una hora de oración, lectura de un salmo y acompañamiento mutuo. Comenzaremos con una breve reflexión bíblica, compartiremos motivos de gratitud y dedicaremos el último tramo a orar en grupos pequeños. Puedes participar aunque sea tu primera visita; no es necesario hablar delante de todos.',
    conditions:
      'Entrada liberada. Llega diez minutos antes y consulta al equipo de bienvenida por el salón de oración. Los menores deben permanecer acompañados por una persona adulta.',
  },
  {
    slug: 'solidaria-colaboracion',
    title: 'Manos que acompañan: jornada de apoyo a personas mayores',
    category: 'community_service',
    start: '2026-10-24T09:30:00-03:00',
    end: '2026-10-24T13:30:00-03:00',
    audience: ['Jóvenes', 'Adultos', 'Familias intergeneracionales'],
    collaboration: 'accepted',
    description:
      'Nos reuniremos para preparar kits de higiene y tarjetas de acompañamiento destinados a personas mayores. La jornada contempla una bienvenida, organización de equipos, preparación de materiales y cierre con una reflexión sobre el servicio al prójimo. La iglesia colaboradora apoyará la clasificación y preparación de los kits; la coordinación general corresponde a Iglesia Bíblica Alma. No se publicarán nombres ni fotografías de beneficiarios.',
    conditions:
      'Puedes colaborar con tu tiempo; no es obligatorio aportar productos. Para donaciones se recibirán únicamente artículos de higiene nuevos y cerrados. Menores de edad acompañados por una persona adulta.',
  },
  {
    slug: 'familias',
    title: 'Una mesa para todos: encuentro de familias y niños',
    category: 'gathering',
    start: '2026-10-25T16:00:00-03:00',
    end: '2026-10-25T18:30:00-03:00',
    audience: ['Niños', 'Familias intergeneracionales'],
    description:
      'Una tarde para conocernos como familias, compartir una merienda y conversar sobre la gratitud en el hogar. Tendremos juegos cooperativos, un relato bíblico participativo y una actividad creativa para realizar entre adultos y niños. Cerraremos con un tiempo breve de alabanza y presentación de las actividades regulares de la comunidad.',
    conditions:
      'Actividad gratuita. Cada niño debe asistir con su adulto responsable, quien permanecerá durante el encuentro. Informa al equipo de bienvenida sobre alergias antes de compartir alimentos.',
  },
  {
    slug: 'biblia-online',
    title: 'Cómo leer un evangelio: taller bíblico en línea',
    category: 'workshop',
    start: '2026-10-28T19:30:00-03:00',
    end: '2026-10-28T21:00:00-03:00',
    audience: ['Jóvenes', 'Adultos'],
    modality: 'online',
    participation: 'registration',
    description:
      'Abriremos el Evangelio de Marcos para practicar una lectura atenta al contexto, al mensaje del pasaje y a su aplicación cotidiana. No necesitas estudios previos. La sesión combinará una introducción, trabajo con un texto breve, preguntas y una guía de lectura para continuar durante la semana.',
    conditions:
      'Inscripción gratuita y personal. Ten a mano una Biblia, cuaderno y conexión a internet. No se grabarán las intervenciones de quienes participen.',
    instructions:
      'Completa la inscripción en el formulario indicado. En esta publicación de prueba, el formulario y la sala son enlaces simulados.',
    registrationPath: 'taller-marcos',
    onlinePath: 'lectura-marcos',
    privateEmail: true,
  },
  {
    slug: 'alabanza-hibrida',
    title: 'Voces de esperanza: noche de alabanza y oración',
    category: 'cultural',
    start: '2026-10-30T19:00:00-03:00',
    end: '2026-10-30T21:00:00-03:00',
    audience: ['Adolescentes', 'Jóvenes', 'Adultos'],
    modality: 'hybrid',
    onlinePath: 'voces-esperanza',
    openCollaboration: true,
    description:
      'El equipo de música y alabanza de Alma compartirá un repertorio de música cristiana contemporánea, intercalado con lecturas bíblicas y tiempos de oración. Puedes sumarte presencialmente o seguir la transmisión. Habrá una bienvenida para quienes nos visitan por primera vez y un espacio final de conversación con el equipo pastoral.',
    conditions:
      'Entrada liberada. No se requiere inscripción. La transmisión es una alternativa para quienes no pueden desplazarse. Las propuestas de colaboración musical se coordinan previamente con la iglesia; la invitación abierta no confirma por sí sola la participación de otra comunidad.',
  },
  {
    slug: 'evangelismo',
    title: 'Esperanza para el barrio: preparación y salida comunitaria',
    category: 'evangelism',
    start: '2026-10-31T10:00:00-03:00',
    end: '2026-10-31T12:30:00-03:00',
    audience: ['Jóvenes', 'Adultos'],
    description:
      'Nos reuniremos en el templo para una breve preparación bíblica sobre el testimonio cristiano y la escucha respetuosa. Después formaremos equipos para conversar con vecinos que deseen participar y presentar las actividades abiertas de la iglesia. Finalizaremos en el mismo punto de encuentro para compartir aprendizajes y orar por el barrio.',
    conditions:
      'Participación voluntaria. No se ingresará a domicilios ni se registrarán datos personales de vecinos. Respeta a quienes no quieran conversar. Lleva agua, protección solar y calzado cómodo; menores acompañados.',
  },
  {
    slug: 'retiro-matrimonios',
    title: 'Tiempo para escucharnos: retiro de matrimonios',
    category: 'retreat',
    start: '2026-11-07T09:00:00-03:00',
    end: '2026-11-07T17:00:00-03:00',
    audience: ['Adultos'],
    participation: 'invitation',
    description:
      'Una jornada de pausa para matrimonios de la comunidad, con reflexión bíblica, ejercicios de escucha, conversación en pareja y momentos de oración. La actividad se realizará en dependencias de la iglesia, con pausas para compartir alimentos y conversar con el equipo de acompañamiento. Los ejercicios de pareja serán privados y no se pedirán testimonios públicos.',
    conditions:
      'Dirigido a matrimonios previamente invitados por el equipo de familias. Confirma tu asistencia con ese equipo hasta el 3 de noviembre para coordinar materiales y alimentación. La jornada es gratuita; no se ofrecerá cuidado infantil.',
    instructions:
      'Si recibiste la invitación, confirma presencialmente con el equipo de familias al finalizar una reunión. Esta publicación no permite reservar cupos ni realizar pagos.',
  },
  {
    slug: 'taller-jovenes',
    title: 'Jóvenes con propósito: servicio y proyectos para el barrio',
    category: 'workshop',
    start: '2026-11-14T15:00:00-03:00',
    end: '2026-11-14T18:00:00-03:00',
    audience: ['Adolescentes', 'Jóvenes'],
    participation: 'registration',
    collaboration: 'pending',
    description:
      'Taller participativo para transformar ideas de ayuda comunitaria en proyectos pequeños y realizables. Trabajaremos en equipos para identificar una necesidad, organizar tareas, estimar recursos y preparar una presentación breve. El encuentro incluirá una reflexión bíblica sobre el servicio y un espacio para conocer el ministerio de jóvenes.',
    conditions:
      'Actividad gratuita para adolescentes y jóvenes. Los menores deben contar con autorización de su adulto responsable. Una iglesia invitada tiene su colaboración pendiente; no se presenta como participante confirmada.',
    instructions:
      'Inscríbete con el equipo de jóvenes al finalizar una reunión de la iglesia antes del 11 de noviembre. Indica tu nombre y si necesitas una adaptación para participar.',
  },
  {
    slug: 'deporte-cancelado',
    title: 'Encuentro deportivo y convivencia juvenil',
    category: 'other',
    start: '2026-11-21T10:00:00-03:00',
    end: '2026-11-21T13:00:00-03:00',
    audience: ['Adolescentes', 'Jóvenes', 'Adultos'],
    cancelled: true,
    description:
      'Habíamos preparado una mañana de juegos de coordinación, circuitos recreativos y convivencia para jóvenes de la comunidad. El programa contemplaba bienvenida, actividades por equipos y cierre con una reflexión sobre el compañerismo. Este encuentro ha sido cancelado; no debes acudir en la fecha anunciada.',
    conditions:
      'Evento cancelado. No se realizarán actividades ni se recibirán asistentes. Si se organiza una nueva fecha, se publicará como una convocatoria actualizada.',
    cancellationReason:
      'La revisión del espacio detectó reparaciones pendientes. Se cancela esta fecha para resguardar a los participantes; aún no hay nueva programación.',
  },
  {
    slug: 'pasado-formacion',
    title: 'Primeros pasos en la lectura bíblica: encuentro de bienvenida',
    category: 'workshop',
    start: '2026-10-10T10:00:00-03:00',
    end: '2026-10-10T12:00:00-03:00',
    audience: ['Jóvenes', 'Adultos', 'Adultos mayores'],
    description:
      'Encuentro introductorio para quienes desean comenzar a leer la Biblia o retomar el hábito. El programa incluyó una presentación de los evangelios, ejercicios de observación de un pasaje y una propuesta de lectura semanal. La ficha se conserva como referencia de la actividad y de los contenidos trabajados.',
    conditions:
      'Actividad ya finalizada. La información se mantiene en el historial; esta publicación no recibe nuevas inscripciones.',
  },
];
function build(template, owner, partner, actor, now) {
  const t = template,
    modality = t.modality || 'in_person',
    participation = t.participation || 'free';
  const location =
    modality === 'online'
      ? null
      : Object.fromEntries(
          ['address', 'commune', 'city', 'region', 'countryCode', 'coordinates']
            .filter((k) => owner.location[k] !== undefined)
            .map((k) => [k, owner.location[k]]),
        );
  const image = owner.media?.find((m) => m.type === 'image' && /^https?:\/\//.test(m.url));
  const content = validation.create.parse({
    churchId: String(owner._id),
    title: t.title,
    category: t.category,
    description:
      t.description +
      (t.collaboration === 'accepted'
        ? ` Iglesia colaboradora confirmada en este escenario: ${partner.identification.name}.`
        : '') +
      '\n\nPublicación ficticia creada para pruebas de Koinonía; no corresponde a una convocatoria real.',
    startsAt: t.start,
    endsAt: t.end,
    modality,
    venue:
      modality === 'online'
        ? 'Sala virtual de formación'
        : t.slug === 'retiro-matrimonios'
          ? 'Salón de encuentros de Iglesia Bíblica Alma'
          : t.slug === 'solidaria-colaboracion'
            ? 'Punto de encuentro: Iglesia Bíblica Alma'
            : 'Iglesia Bíblica Alma · salón de actividades',
    location,
    onlineUrl: t.onlinePath ? 'https://reuniones.koinonia.test/' + t.onlinePath : null,
    audience: t.audience,
    cover: image
      ? {
          url: image.url,
          source: 'test_fixture_inherited_church_image',
          title: 'Sede organizadora · imagen de la ficha de prueba',
          frame: 'landscape',
          focalX: 50,
          focalY: 50,
        }
      : null,
    participation,
    participationConditions: t.conditions,
    registrationInstructions: t.instructions || '',
    registrationUrl: t.registrationPath
      ? 'https://inscripciones.koinonia.test/' + t.registrationPath
      : null,
    contact: { email: 'eventos.alma@koinonia.test' },
    privateFields: { email: !!t.privateEmail, phone: true },
    openCollaboration: !!t.openCollaboration,
  });
  const doc = new Event({
    ...content,
    _id: oid(t.slug),
    createdBy: actor._id,
    updatedBy: actor._id,
    createdAt: now,
    updatedAt: now,
    publicationStatus: 'published',
    eventStatus: t.cancelled ? 'cancelled' : 'scheduled',
    cancellationReason: t.cancellationReason || '',
    effectiveEndsAt: svc.effectiveEnd(content.startsAt, content.endsAt),
  }).toObject();
  if (t.collaboration) {
    const invitation = oid(t.slug + '-invitation'),
      accepted = t.collaboration === 'accepted';
    const history = [
      {
        _id: invitation,
        action: 'invite',
        actor: actor._id,
        actorName: actor.name,
        actorRole: actor.role,
        at: new Date(+now - 120000),
        audienceChurchId: partner._id,
      },
    ];
    if (accepted)
      history.push({
        _id: oid(t.slug + '-accept'),
        action: 'accept',
        actor: actor._id,
        actorName: actor.name,
        actorRole: actor.role,
        at: new Date(+now - 60000),
        audienceChurchId: owner._id,
      });
    doc.collaborations = [
      {
        _id: oid(t.slug + '-collaboration'),
        churchId: partner._id,
        status: t.collaboration,
        invitationNoticeId: invitation,
        history,
      },
    ];
    doc.version = accepted ? 3 : 2;
  }
  if (t.cancelled) {
    doc.version = 2;
    doc.participationChanges = [
      { _id: oid(t.slug + '-cancellation'), version: 2, at: now, kind: 'cancelled' },
    ];
  }
  svc.publishable(doc, owner, null);
  return doc;
}
async function main() {
  const { values: v } = parseArgs({
    options: { apply: { type: 'boolean', default: false }, 'dns-server': { type: 'string' } },
  });
  configureDns(v['dns-server']);
  await mongoose.connect(process.env.MONGO_URI, {
    dbName: DATABASE,
    serverSelectionTimeoutMS: 10000,
    autoIndex: false,
    autoCreate: false,
  });
  if (mongoose.connection.db.databaseName !== DATABASE) throw Error('Base de destino incorrecta');
  const owner = await Church.findOne({
    ...visible,
    'identification.name': 'Iglesia Bíblica Alma',
    'metadata.firstPublishedByAdminAt': { $ne: null },
  }).lean();
  if (!owner) throw Error('No se encontró Alma publicada con autorización inicial');
  const actor = await mongoose.connection.db
    .collection('users')
    .findOne({ role: 'admin', active: true });
  if (!actor) throw Error('Se requiere un administrador activo para registrar la simulación');
  const manifest = await mongoose.connection.db.collection('test_batches').findOne({ _id: BATCH });
  const partnerFilter = { ...visible, 'identification.name': /^Iglesia.*Bautista/i };
  const pinned = manifest
    ? await Church.findOne({ ...partnerFilter, _id: manifest.collaboratorId }).lean()
    : null;
  const partner =
    pinned ||
    (await Church.findOne({ ...partnerFilter, _id: { $ne: owner._id } })
      .sort({ 'identification.name': 1 })
      .lean());
  if (!partner)
    throw Error('No se encontró una iglesia bautista local pública para la colaboración');
  const now = new Date(),
    events = templates.map((t) => build(t, owner, partner, actor, now));
  for (const e of events) await new Event(e).validate();
  const control = events[0];
  if (
    svc.displayStatus(control, new Date('2026-10-19T11:59:59-03:00')) !== 'scheduled' ||
    svc.displayStatus(control, new Date('2026-10-19T12:00:00-03:00')) !== 'finished'
  )
    throw Error('La transición temporal no coincide');
  const db = mongoose.connection.db,
    old = await db
      .collection('events')
      .find({ _id: { $in: events.map((e) => e._id) } })
      .toArray();
  if (old.length && (!manifest || old.some((e) => String(e.churchId) !== String(owner._id))))
    throw Error('IDs existentes sin manifiesto del lote; no se sobrescribe');
  const repair = manifest && String(manifest.collaboratorId) !== String(partner._id);
  if (repair) {
    const relevant = old.filter((e) => e.collaborations?.length);
    if (
      relevant.length !== 2 ||
      relevant.some((e) => e.version !== (e.collaborations[0].status === 'accepted' ? 3 : 2))
    )
      throw Error('La colaboración fue editada; revisar antes de sustituir la contraparte');
    if (v.apply) {
      const folder = path.join(ROOT, 'Backend/.cache/test-event-backups');
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(
        path.join(folder, Date.now() + '-collaborator.json'),
        JSON.stringify({ manifest, events: relevant }, null, 2),
      );
    }
  }
  console.log(
    JSON.stringify({
      mode: v.apply ? 'apply' : 'plan',
      database: DATABASE,
      count: 10,
      organizer: owner.identification.name,
      collaborator: partner.identification.name,
      existingBatchEvents: old.length,
    }),
  );
  if (!v.apply) return;
  if (!(await db.listCollections({ name: 'events' }).toArray()).length)
    await db.createCollection('events');
  const session = await mongoose.startSession();
  let inserted = 0;
  try {
    await session.withTransaction(async () => {
      const currentOwner = await db
        .collection('churches')
        .findOne({ _id: owner._id, ...visible }, { session });
      if (!currentOwner) throw Error('La organizadora dejó de estar pública');
      svc.publishable(events[0], currentOwner, null);
      if (!(await db.collection('churches').findOne({ _id: partner._id, ...visible }, { session })))
        throw Error('La colaboradora dejó de estar pública');
      const result = await db.collection('events').bulkWrite(
        events.map((e) => ({
          updateOne: { filter: { _id: e._id }, update: { $setOnInsert: e }, upsert: true },
        })),
        { session },
      );
      inserted = result.upsertedCount;
      if (repair) {
        for (const e of old.filter((e) => e.collaborations?.length)) {
          const replacement = events.find((n) => String(n._id) === String(e._id));
          const collaborations = e.collaborations.map((c) => ({
            ...c,
            churchId: partner._id,
            history: c.history.map((h) => ({
              ...h,
              audienceChurchId:
                String(h.audienceChurchId) === String(manifest.collaboratorId)
                  ? partner._id
                  : h.audienceChurchId,
            })),
          }));
          const result = await db.collection('events').updateOne(
            { _id: e._id, version: e.version },
            {
              $set: { description: replacement.description, collaborations, updatedAt: now },
              $inc: { version: 1 },
            },
            { session },
          );
          if (result.modifiedCount !== 1)
            throw Error('La colaboración cambió durante la corrección');
        }
        await db
          .collection('test_batches')
          .updateOne(
            { _id: BATCH },
            { $set: { collaboratorId: partner._id, collaboratorCorrectedAt: now } },
            { session },
          );
      }
      await db.collection('test_batches').updateOne(
        { _id: BATCH },
        {
          $setOnInsert: {
            testOnly: true,
            kind: 'events',
            createdAt: now,
            eventIds: events.map((e) => e._id),
            churchId: owner._id,
            collaboratorId: partner._id,
            simulatedCollaborationHistory: true,
          },
        },
        { session, upsert: true },
      );
    });
  } finally {
    await session.endSession();
  }
  const actual = await Event.find({ _id: { $in: events.map((e) => e._id) } }).lean();
  const publicRows = await Event.aggregate([
    { $match: { _id: { $in: events.map((e) => e._id) } } },
    ...svc.publicStages(),
  ]);
  if (publicRows.length !== 10)
    throw Error('No se publicaron las diez fichas en la consulta pública');
  const confirmed = publicRows.find((e) => String(e._id) === String(events[1]._id));
  if (!confirmed.collaboratorDocs.some((c) => String(c._id) === String(partner._id)))
    throw Error('No se expone la colaboración aceptada');
  const pending = publicRows.find((e) => String(e._id) === String(events[7]._id));
  if (pending.collaboratorDocs.length)
    throw Error('La colaboración pendiente se mostró como confirmada');
  const out = path.join(ROOT, 'outputs/test-events');
  fs.mkdirSync(out, { recursive: true });
  const report = {
    batchId: BATCH,
    database: DATABASE,
    inserted,
    publiclyVisible: publicRows.length,
    organizer: owner.identification.name,
    collaborator: partner.identification.name,
    timezone: 'America/Santiago (-03:00 para estas fechas)',
    checkedAt: new Date(),
    transition: { at: '2026-10-19T12:00:00-03:00', before: 'scheduled', after: 'finished' },
    events: actual.map((e) => ({
      id: String(e._id),
      title: e.title,
      startsAt: e.startsAt,
      endsAt: e.endsAt,
      modality: e.modality,
      category: e.category,
      participation: e.participation,
      displayStatus: svc.displayStatus(e),
      collaboration: e.collaborations.map((c) => ({
        churchId: String(c.churchId),
        status: c.status,
      })),
    })),
  };
  fs.writeFileSync(path.join(out, 'verification.json'), JSON.stringify(report, null, 2) + '\n');
  fs.writeFileSync(path.join(out, 'events.json'), JSON.stringify(actual, null, 2) + '\n');
  console.log(JSON.stringify({ status: 'ready', ...report }));
}
if (require.main === module)
  main()
    .catch((e) => {
      console.error(JSON.stringify(failureDetails(e)));
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
module.exports = { templates, build };
