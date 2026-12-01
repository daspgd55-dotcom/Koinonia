const Church = require('../models/church.model'),
  Follow = require('../models/church-follow.model'),
  Interaction = require('../models/interaction.model'),
  Event = require('../models/event.model'),
  { discoverable: visible, publicChurch } = require('../services/church.service'),
  events = require('../services/event.service'),
  v = require('../validation/schemas');
const card = (c) => {
  if (!c) return null;
  const p = publicChurch(c);
  return {
    _id: p._id,
    identification: { name: p.identification.name, description: p.identification.description },
    location: { commune: p.location?.commune },
    media: (p.media || [])
      .filter((m) => m.type === 'image' && ['banner', 'facilities'].includes(m.category))
      .slice(0, 2),
  };
};
exports.get = async (req, res) => {
  const { page } = v.parse(
      v.z.strictObject({ page: v.z.coerce.number().int().min(1).max(10000).default(1) }),
      req.query,
    ),
    user = req.user._id,
    now = new Date(),
    limit = 12;
  const [saved, followingCount, membership, followed, news] = await Promise.all([
    Interaction.exists({ user, type: 'saved' }),
    Follow.countDocuments({ user, active: true }),
    req.user.membershipChurch
      ? Church.findOne({ _id: req.user.membershipChurch, ...visible }).lean()
      : null,
    Follow.aggregate([
      { $match: { user, active: true } },
      { $sort: { updatedAt: -1, _id: 1 } },
      {
        $lookup: {
          from: Church.collection.name,
          localField: 'church',
          foreignField: '_id',
          pipeline: [{ $match: visible }],
          as: 'churchDoc',
        },
      },
      { $unwind: '$churchDoc' },
      {
        $facet: {
          data: [{ $skip: (page - 1) * limit }, { $limit: limit }],
          total: [{ $count: 'value' }],
        },
      },
    ]),
    Event.aggregate([
      {
        $match: {
          publicationStatus: 'published',
          effectiveEndsAt: { $gte: new Date(now - 3 * 86400000) },
        },
      },
      {
        $lookup: {
          from: Follow.collection.name,
          let: { church: '$churchId' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$church', '$$church'] },
                    { $eq: ['$user', user] },
                    { $eq: ['$active', true] },
                  ],
                },
              },
            },
            { $limit: 1 },
          ],
          as: 'homeFollow',
        },
      },
      { $match: { 'homeFollow.0': { $exists: true } } },
      ...events.publicStages({ collaborators: false }),
      { $sort: { 'publicationNotice.at': -1, startsAt: 1, _id: 1 } },
      { $limit: 6 },
    ]),
  ]);
  res.set('Cache-Control', 'no-store').json({
    data: {
      personalized: !!(saved || followingCount || req.user.membershipChurch),
      hasSaved: !!saved,
      hasMembership: !!req.user.membershipChurch,
      membership: card(membership),
      followingCount,
      following: followed[0].data.map((r) => card(r.churchDoc)),
      followingPagination: { page, limit, total: followed[0].total[0]?.value || 0 },
      events: news.map((e) => {
        const p = events.publicData(e, e.parent, e.organizerDoc, now);
        return {
          _id: p._id,
          title: p.title,
          startsAt: p.startsAt,
          cover: p.cover,
          organizer: p.organizer,
          location: { commune: p.location?.commune },
          eventStatus: p.eventStatus,
          displayStatus: p.displayStatus,
        };
      }),
    },
  });
};
