const Church = require('../models/church.model'),
  Community = require('../models/linked-community.model');
const { managed, visible } = require('./church.service'),
  { HttpError } = require('../utils/errors');
const offset = 3 * 60 * 60 * 1000;
function effectiveEnd(startsAt, endsAt) {
  if (endsAt) return new Date(endsAt);
  if (!startsAt) return null;
  const local = new Date(new Date(startsAt).getTime() - offset);
  local.setUTCHours(24, 0, 0, 0);
  return new Date(+local + offset);
}
const displayStatus = (event, now = new Date()) =>
  event.eventStatus === 'cancelled'
    ? 'cancelled'
    : event.effectiveEndsAt && new Date(event.effectiveEndsAt) <= now
      ? 'finished'
      : 'scheduled';
const parent = (req, churchId) =>
  managed(
    { user: req.user, params: { id: String(churchId) } },
    { includeInactive: true, permission: 'content' },
  );
async function organizer(churchId, communityId) {
  if (!communityId) return null;
  const community = await Community.findOne({ _id: communityId, churchId });
  if (!community)
    throw new HttpError(
      400,
      'INVALID_ORGANIZER',
      'La comunidad organizadora debe pertenecer a esta iglesia',
    );
  return community;
}
function publishable(event, church, community) {
  if (
    !church.active ||
    !['published', 'verified'].includes(church.metadata?.dataStatus) ||
    !church.metadata?.firstPublishedByAdminAt
  )
    throw new HttpError(
      409,
      'CHURCH_NOT_PUBLISHABLE',
      'La iglesia debe estar publicada y tener una primera publicación autorizada por un administrador',
    );
  if (event.communityId && community?.status !== 'published')
    throw new HttpError(
      409,
      'ORGANIZER_NOT_PUBLISHED',
      'Publica primero la comunidad organizadora',
    );
  const missing = [];
  if (!event.startsAt) missing.push('startsAt');
  if (!event.description?.trim()) missing.push('description');
  if (event.modality !== 'online') {
    if (!event.location?.address) missing.push('location.address');
    if (!event.location?.commune) missing.push('location.commune');
  }
  if (event.modality !== 'in_person' && !event.onlineUrl) missing.push('onlineUrl');
  if (
    event.participation === 'registration' &&
    !event.registrationUrl &&
    !event.registrationInstructions?.trim()
  )
    missing.push('registrationInstructions');
  if (event.participation === 'invitation' && !event.participationConditions?.trim())
    missing.push('participationConditions');
  if (missing.length)
    throw new HttpError(
      400,
      'INCOMPLETE_EVENT',
      'Completa los datos necesarios antes de publicar',
      missing,
    );
}
function publicData(e, church, community, now) {
  const contact = { ...e.contact };
  for (const k of ['email', 'phone']) if (e.privateFields?.[k]) delete contact[k];
  const keys = [
    '_id',
    'churchId',
    'communityId',
    'title',
    'description',
    'category',
    'startsAt',
    'endsAt',
    'effectiveEndsAt',
    'modality',
    'venue',
    'location',
    'onlineUrl',
    'audience',
    'cover',
    'participation',
    'participationConditions',
    'registrationInstructions',
    'registrationUrl',
    'eventStatus',
    'cancellationReason',
    'openCollaboration',
  ];
  return {
    ...Object.fromEntries(keys.map((k) => [k, e[k]])),
    contact,
    collaborators: (e.collaboratorDocs || []).map((c) => ({
      _id: c._id,
      name: c.identification.name,
    })),
    displayStatus: displayStatus(e, now),
    church: { _id: church._id, name: church.identification.name },
    organizer: community
      ? { type: 'community', _id: community._id, name: community.name }
      : { type: 'church', _id: church._id, name: church.identification.name },
  };
}
// Visibilidad antes de paginar/contar, incluyendo el organizador opcional.
function collaboratorStages() {
  return [
    {
      $lookup: {
        from: Church.collection.name,
        let: {
          ids: {
            $map: {
              input: {
                $filter: {
                  input: { $ifNull: ['$collaborations', []] },
                  as: 'c',
                  cond: { $eq: ['$$c.status', 'accepted'] },
                },
              },
              as: 'c',
              in: '$$c.churchId',
            },
          },
        },
        pipeline: [
          { $match: { ...visible, $expr: { $in: ['$_id', '$$ids'] } } },
          { $project: { _id: 1, 'identification.name': 1 } },
        ],
        as: 'collaboratorDocs',
      },
    },
  ];
}
function publicStages({ collaborators = true } = {}) {
  return [
    { $match: { publicationStatus: 'published' } },
    {
      $lookup: {
        from: Church.collection.name,
        localField: 'churchId',
        foreignField: '_id',
        pipeline: [{ $project: { 'identification.name': 1, active: 1, 'metadata.dataStatus': 1 } }],
        as: 'parent',
      },
    },
    { $unwind: '$parent' },
    { $match: Object.fromEntries(Object.entries(visible).map(([k, v]) => ['parent.' + k, v])) },
    {
      $lookup: {
        from: Community.collection.name,
        localField: 'communityId',
        foreignField: '_id',
        pipeline: [{ $project: { name: 1, status: 1, churchId: 1 } }],
        as: 'organizers',
      },
    },
    { $set: { organizerDoc: { $arrayElemAt: ['$organizers', 0] } } },
    {
      $match: {
        $or: [
          { communityId: null },
          {
            $expr: {
              $and: [
                { $eq: ['$organizerDoc.status', 'published'] },
                { $eq: ['$organizerDoc.churchId', '$churchId'] },
              ],
            },
          },
        ],
      },
    },
    ...(collaborators ? collaboratorStages() : []),
  ];
}
module.exports = {
  effectiveEnd,
  displayStatus,
  parent,
  organizer,
  publishable,
  publicData,
  publicStages,
  collaboratorStages,
};
