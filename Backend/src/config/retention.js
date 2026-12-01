const defaults = Object.freeze({
  tokenHours: 24,
  challengeMinutes: 60,
  counterHours: 1,
  captchaHours: 24,
  mailDays: 7,
  eventDays: 7,
  auditDays: 90,
  batchSize: 100,
  maxBatches: 20,
});
function load(env = {}) {
  if (
    env.SECURITY_ACCOUNT_DELETION_ENABLED !== undefined &&
    env.SECURITY_ACCOUNT_DELETION_ENABLED !== 'false'
  )
    throw Error('ACCOUNT_DELETION_NOT_SUPPORTED');
  const definitions = {
    tokenHours: ['SECURITY_TOKEN_RETENTION_HOURS', 0, 720],
    challengeMinutes: ['SECURITY_CHALLENGE_RETENTION_MINUTES', 0, 1440],
    counterHours: ['SECURITY_COUNTER_RETENTION_HOURS', 0, 168],
    captchaHours: ['SECURITY_CAPTCHA_RETENTION_HOURS', 1, 168],
    mailDays: ['SECURITY_MAIL_RETENTION_DAYS', 2, 90],
    eventDays: ['SECURITY_EVENT_RETENTION_DAYS', 7, 90],
    auditDays: ['SECURITY_AUDIT_RETENTION_DAYS', 30, 365],
    batchSize: ['SECURITY_MAINTENANCE_BATCH_SIZE', 1, 500],
    maxBatches: ['SECURITY_MAINTENANCE_MAX_BATCHES', 1, 100],
  };
  const result = { ...defaults };
  for (const [key, [name, min, max]] of Object.entries(definitions)) {
    if (env[name] !== undefined) {
      const n = Number(env[name]);
      if (!Number.isInteger(n) || n < min || n > max) throw Error(`${name}: fuera de rango`);
      result[key] = n;
    }
  }
  return Object.freeze(result);
}
const settings = (cfg) => cfg.retention || defaults;
const after = (cfg, key, base = Date.now()) =>
  new Date(
    Number(base) +
      settings(cfg)[key] *
        (key.endsWith('Days') ? 86400000 : key.endsWith('Minutes') ? 60000 : 3600000),
  );
module.exports = { defaults, load, settings, after };
