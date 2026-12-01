import React from 'react';
import './CommunityContact.css';
const labels = {
  website: 'Sitio web',
  instagram: 'Instagram',
  facebook: 'Facebook',
  youtube: 'YouTube',
};
function Icon({ type }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {type === 'website' ? (
        <>
          <circle cx="12" cy="12" r="9" />
          <ellipse cx="12" cy="12" rx="4" ry="9" />
          <path d="M3 12h18M5 6.5h14M5 17.5h14" />
        </>
      ) : type === 'instagram' ? (
        <>
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r=".8" fill="currentColor" stroke="none" />
        </>
      ) : type === 'facebook' ? (
        <path
          fill="currentColor"
          stroke="none"
          d="M14 22v-9h3l.5-4H14V7c0-1.2.4-2 2-2h2V1.4A25 25 0 0 0 15 1c-3 0-5 1.8-5 5v3H7v4h3v9z"
        />
      ) : (
        <>
          <rect x="2" y="5" width="20" height="14" rx="4" />
          <path d="m10 9 5 3-5 3z" fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  );
}
export default function CommunityContact({ contact = {}, privateFields = {} }) {
  const links = Object.entries(labels).filter(
    ([k]) => !privateFields[k] && /^https?:\/\//i.test(contact[k] || ''),
  );
  return (
    <div className="community-contact">
      {links.length > 0 && (
        <div className="community-social-links">
          {links.map(([k, label]) => (
            <a
              key={k}
              href={contact[k]}
              aria-label={label}
              title={label}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Icon type={k} />
            </a>
          ))}
        </div>
      )}
      {contact.email && !privateFields.email && (
        <a href={'mailto:' + contact.email}>Correo oficial: {contact.email}</a>
      )}
      {contact.officeHours && (
        <p>
          <strong>Horario de atención institucional: </strong>
          {contact.officeHours}
        </p>
      )}
      {/^\+[1-9]\d{7,14}$/.test(contact.whatsapp || '') && (
        <a
          href={'https://wa.me/' + contact.whatsapp.slice(1)}
          target="_blank"
          rel="noopener noreferrer"
        >
          WhatsApp institucional: {contact.whatsapp}
        </a>
      )}
      {contact.phone && !privateFields.phone && (
        <a href={'tel:' + contact.phone.replace(/[^+\d]/g, '')}>
          Teléfono oficial: {contact.phone}
        </a>
      )}
    </div>
  );
}
