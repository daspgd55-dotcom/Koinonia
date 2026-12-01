const escape = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
function safeLink(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function layout(copy, { name, place, link }) {
  const href = safeLink(link),
    exampleHref = safeLink(copy.example?.url),
    secondaryHref = safeLink(copy.secondaryLink),
    paragraph = (text) =>
      `<p style="margin:0 0 18px;line-height:1.7;color:#33454e">${escape(text)}</p>`;
  const section = copy.sectionText
    ? `<div style="background:#edf3ef;border-left:4px solid #287c73;padding:22px;margin:26px 0"><h2 style="font:700 18px Arial,sans-serif;margin:0 0 12px;color:#174e49">${escape(copy.sectionTitle)}</h2>${paragraph(copy.sectionText)}</div>`
    : '';
  const steps = copy.steps?.length
    ? `<ol style="padding-left:24px;margin:24px 0;color:#33454e;line-height:1.7">${copy.steps.map((step) => `<li style="padding:0 0 10px 6px">${escape(step)}</li>`).join('')}</ol>`
    : '';
  const example = copy.example
    ? `${paragraph(copy.example.text)}${exampleHref ? `<p style="margin:0 0 20px;line-height:1.7"><a href="${escape(exampleHref)}" style="color:#146b65">${escape(copy.example.label)}</a></p>` : ''}`
    : '';
  const button =
    copy.cta && href
      ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:28px 0"><tr><td bgcolor="#146b65" style="border-radius:8px"><a href="${escape(href)}" style="display:inline-block;padding:17px 24px;font:700 16px Arial,sans-serif;color:#ffffff;text-decoration:none">${escape(copy.cta)}</a></td>${copy.secondaryCta && secondaryHref ? `<td style="padding-left:12px" bgcolor="#e9f0ec"><a href="${escape(secondaryHref)}" style="display:inline-block;padding:17px 24px;font:700 16px Arial,sans-serif;color:#174e49;text-decoration:none">${escape(copy.secondaryCta)}</a></td>` : ''}</tr></table><p style="font-size:12px;line-height:1.6;color:#55656b">Si el botón no abre la página, copia este enlace en tu navegador.<br><a href="${escape(href)}" style="color:#146b65;overflow-wrap:anywhere;word-break:break-all">${escape(href)}</a></p>`
      : copy.cta
        ? `<p style="padding:16px;background:#edf3ef;color:#174e49">${escape(copy.cta)} · [ENLACE PERSONAL GENERADO AL CONFIRMAR]</p>`
        : '';
  const signature = copy.signature || 'Koinonía';
  const footer =
    copy.footer ||
    'Recibes este mensaje por una invitación relacionada con esta iglesia. Las comunicaciones de participación son independientes de la publicidad.';
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(copy.subject)}</title></head><body style="margin:0;padding:0;background:#f3f3ed;font:16px Arial,Helvetica,sans-serif;color:#17232d"><div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escape(copy.preheader)}</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#f3f3ed"><tr><td align="center" style="padding:28px 12px"><table role="presentation" width="640" cellspacing="0" cellpadding="0" style="width:100%;max-width:640px;background:#fff;border:1px solid #dbe3dc"><tr><td bgcolor="#061a34" style="padding:28px 28px 24px;border-bottom:4px solid #c99a4a"><p style="font:32px Georgia,serif;color:#fff;margin:0">Koinonía</p><p style="font:12px Arial,sans-serif;color:#e4c58d;margin:8px 0 0;letter-spacing:1px">Comunidades cristianas</p></td></tr><tr><td style="padding:32px 28px 12px"><p style="font-size:11px;font-weight:bold;letter-spacing:1.3px;color:#286b66;margin:0 0 14px">${escape(copy.eyebrow)}</p><h1 style="font:32px/1.2 Georgia,serif;color:#061a34;margin:0 0 24px">${escape(copy.title)}</h1><p style="padding:14px 0;border-top:1px solid #dbe3dc;border-bottom:1px solid #dbe3dc;line-height:1.5;margin:0 0 24px"><strong>${escape(name)}</strong>${place ? `<br><span style="font-size:14px;color:#55656b">${escape(place)}</span>` : ''}</p>${copy.paragraphs.map(paragraph).join('')}${example}${section}${steps}${copy.note ? `<p style="border-left:3px solid #c99a4a;padding:4px 0 4px 16px;line-height:1.65;color:#4d5147">${escape(copy.note)}</p>` : ''}${button}${copy.help ? `<p style="font-size:13px;line-height:1.65;color:#55656b;margin:24px 0">${escape(copy.help)}</p>` : ''}</td></tr><tr><td style="padding:24px 28px;background:#f7f8f4;border-top:1px solid #dbe3dc"><p style="margin:0 0 8px;font-weight:bold;color:#174e49">${escape(signature)}</p><p style="margin:0;font-size:12px;line-height:1.6;color:#55656b">${escape(footer)}</p></td></tr></table></td></tr></table></body></html>`;
  const text = [
    copy.title,
    name,
    place,
    ...copy.paragraphs,
    copy.example?.text,
    copy.example ? `${copy.example.label}\n${exampleHref || copy.example.url}` : null,
    copy.sectionTitle,
    copy.sectionText,
    ...(copy.steps || []).map((step, i) => `${i + 1}. ${step}`),
    copy.note,
    copy.cta ? `${copy.cta}\n${href || '[ENLACE PERSONAL GENERADO AL CONFIRMAR]'}` : null,
    copy.secondaryCta ? `${copy.secondaryCta}\n${secondaryHref || copy.secondaryLink}` : null,
    copy.help,
    signature,
    footer,
  ]
    .filter(Boolean)
    .join('\n\n');
  return { subject: copy.subject, text, html };
}
module.exports = { layout };
