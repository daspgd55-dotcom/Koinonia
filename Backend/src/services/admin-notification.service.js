const security = require('./account-security.service');

async function send(req, subject, lines, path = '/#/administracion/invitaciones') {
  try {
    const base = req.app.locals.config.mail?.appUrl || '',
      text = [...lines, '', 'Revisar en administración: ' + base.replace(/\/$/, '') + path].join('\n');
    await security.send(req, 'koinoniapp@gmail.com', subject, text);
    return true;
  } catch (error) {
    console.error('ADMIN_NOTIFICATION_FAILED', subject, error?.message || error);
    return false;
  }
}

module.exports = { send };
