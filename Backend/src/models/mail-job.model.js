const { Schema, model } = require('mongoose');
const schema = new Schema(
  {
    _id: String,
    outreachMail: { type: Schema.Types.ObjectId, ref: 'ChurchOutreachMail' },
    registrationRequest: { type: Schema.Types.ObjectId, ref: 'ChurchRegistrationRequest' },
    payload: { type: String, select: false },
    transport: { type: String, enum: ['queue', 'direct'], default: 'queue' },
    source: {
      type: String,
      enum: ['application', 'provider', 'simulated'],
      default: 'application',
    },
    providerId: { type: String, index: true },
    acceptedAt: Date,
    state: {
      type: String,
      enum: ['pending', 'processing', 'retry', 'accepted', 'failed', 'obsolete', 'direct_pending'],
      default: 'pending',
    },
    attempts: { type: Number, default: 0 },
    nextAttemptAt: Date,
    expiresAt: Date,
    leaseUntil: Date,
    owner: String,
    failure: String,
    purgeAt: Date,
    manualRetries: { type: Number, default: 0 },
    lastManualRetryAt: Date,
    audit: { type: [{ actor: Schema.Types.ObjectId, at: Date, action: String }], select: false },
  },
  { autoIndex: false, timestamps: true, versionKey: false },
);
schema.index({ state: 1, nextAttemptAt: 1, leaseUntil: 1 });
schema.index(
  { purgeAt: 1 },
  {
    expireAfterSeconds: 0,
    partialFilterExpression: { state: { $in: ['accepted', 'failed', 'obsolete'] } },
  },
);
module.exports = model('MailJob', schema);
