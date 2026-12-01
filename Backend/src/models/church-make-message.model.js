const { Schema, model } = require('mongoose');
const schema = new Schema(
  {
    trashedAt: Date,
    trashedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    invitation: { type: Schema.Types.ObjectId, ref: 'ChurchOutreachInvitation', required: true },
    member: { type: Schema.Types.ObjectId, ref: 'ChurchOutreachMember' },
    memberTokenHash: { type: String, select: false },
    key: { type: String, unique: true, required: true },
    kind: { type: String, enum: ['initial', 'renewal', 'member'], required: true },
    state: {
      type: String,
      enum: [
        'blocked',
        'pending',
        'prepared',
        'reserved',
        'accepted',
        'failed',
        'uncertain',
        'cancelled',
      ],
      default: 'pending',
    },
    payload: { type: String, select: false },
    payloadId: String,
    templateVersion: String,
    expiresAt: Date,
    access: { type: Schema.Types.ObjectId, ref: 'ChurchOutreachAccess' },
    reservationHash: { type: String, select: false },
    reservedUntil: Date,
    checkedAt: Date,
    providerId: String,
    resultAt: Date,
    reason: String,
  },
  { timestamps: true, strict: 'throw' },
);
schema.index({ state: 1, createdAt: 1 });
module.exports = model('ChurchMakeMessage', schema);
