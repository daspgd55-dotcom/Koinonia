import BibleVerse from './BibleVerse';
import VisitMap from './VisitMap';
import {explainChurchTerm} from './churchGlossary';
import ResourceVideo from './ResourceVideo';
import CommunityContact from './CommunityContact';
import { orderedSections } from './churchSectionOrder';
import SaveChurch from './SaveChurch';
import './PublicProfiles.css';
import ShareButton from './ShareButton';
import FollowChurch from './FollowChurch';
import { UpcomingEvents } from './PublicEvents';
import { LinkedCommunityCards } from './PublicCommunity';
import { VisitRequest } from './Visits';
import { MembershipButton, SessionContext } from './Membership';
import Experiences from './Experiences';
import { catalog } from './catalog';
import React, { useState, useContext, useId, useRef, useEffect } from 'react';
import Photos from './Photos';
import { sectionOf } from './mediaPlacement';
const url = (v) => (/^https?:\/\//i.test(v || '') ? v : null);
const tags = (items, doctrinal=false) =>
  items?.length ? (
    <div className="detail-tags">
      {items.map((x, i) => (
        <span key={i}>{x}{doctrinal&&explainChurchTerm(x)&&<TermHelp term="Doctrina" value={x}/>}</span>
      ))}
    </div>
  ) : null;
const glossary = {
  'Rama':'Una de las grandes familias del cristianismo, como la católica, la ortodoxa o la protestante.',
  'Denominación':'Familia de iglesias que comparten una historia, creencias y formas de organizarse.',
  'Doctrina':'Conjunto de enseñanzas que una iglesia considera centrales para su fe.',
  'Tradición':'Herencia histórica y espiritual que influye en cómo la comunidad vive su fe.',
  'Red o afiliación':'Agrupación de iglesias con las que esta comunidad mantiene un vínculo.',
  'Postura soteriológica':'Cómo entiende la iglesia la salvación y el papel de la gracia y la fe.',
  'Postura escatológica':'Qué enseña la iglesia sobre la esperanza futura, la resurrección y el regreso de Cristo.'
};
function TermHelp({term,value}){
  const id=useId(), trigger=useRef(null), bubble=useRef(null);
  useEffect(()=>{
    const panel=bubble.current;
    function position(){
      if(!panel.matches(':popover-open'))return;
      const rect=trigger.current.getBoundingClientRect(), gap=8;
      const left=Math.max(gap,Math.min(rect.left+rect.width/2-panel.offsetWidth/2,window.innerWidth-panel.offsetWidth-gap));
      const above=rect.bottom+gap+panel.offsetHeight>window.innerHeight && rect.top>window.innerHeight-rect.bottom;
      panel.style.left=left+'px';
      panel.style.top=Math.max(gap,above?rect.top-panel.offsetHeight-gap:rect.bottom+gap)+'px';
      panel.style.setProperty('--tip',Math.max(8,Math.min(panel.offsetWidth-14,rect.left+rect.width/2-left-5))+'px');
      panel.dataset.above=String(above);
    }
    function toggle(){
      if(panel.matches(':popover-open')){position();window.addEventListener('resize',position);window.addEventListener('scroll',position,true);}
      else detach();
    }
    function detach(){window.removeEventListener('resize',position);window.removeEventListener('scroll',position,true);}
    panel.addEventListener('toggle',toggle);
    return ()=>{panel.removeEventListener('toggle',toggle);detach();};
  },[]);
  const explanation=explainChurchTerm(value)||glossary[term];
  return <sup className="term-help"><button ref={trigger} type="button" popoverTarget={id} aria-label={'¿Qué significa '+(value||term)+'?'}>?</button><span ref={bubble} id={id} popover="auto" className="term-bubble"><strong>{value||term}</strong> · {explanation}</span></sup>;
}
const text = (label, value) =>
  value ? (
    <p>
      <strong>{label}: </strong>
      {value}{glossary[label]&&<TermHelp term={label} value={value}/>}
    </p>
  ) : null;
function Fold({ title, children, open = false, hidden = false }) {
  return (
    <details className="detail-fold" open={open} hidden={hidden}>
      <summary>{title}</summary>
      <div>{children}</div>
    </details>
  );
}

function MediaSection({ items = [], label }) {
  const valid = items.filter((m) => url(m.url));
  if (!valid.length) return null;
  return (
    <section className="categorized-media" aria-label={label}>
      <Photos media={valid} />
      {valid
        .filter((m) => m.type === 'video')
        .map((m, i) => (
          <ResourceVideo key={i} media={m} />
        ))}
    </section>
  );
}
export default function ChurchPresentation({ c }) {
  const testData =
    c.metadata?.testData === false
      ? false
      : !!(c.metadata?.testData || c.testOnly || c.importInfo?.batchId?.includes('synthetic'));
  const [tab, setTab] = useState('about'),
    [hasCommunities, setHasCommunities] = useState(true),
    [hasEvents, setHasEvents] = useState(true),
    tabsId = useId();
  const [followers, setFollowers] = useState(null),
    [showExperiences, setShowExperiences] = useState(true),
    [showActionsHelp, setShowActionsHelp] = useState(false),
    { user } = useContext(SessionContext),
    belongs = !!c._id && String(user?.membershipChurch || '') === String(c._id);
  useEffect(() => {
    if (!user?.id) return;
    const pending = 'koinonia-actions-help-pending-' + user.id;
    try {
      if (localStorage.getItem(pending) === '1') {
        localStorage.removeItem(pending);
        setShowActionsHelp(true);
      }
    } catch {}
  }, [user?.id, c._id]);
  useEffect(() => {
    if (!showActionsHelp) return;
    const close = (e) => {
      if (e.key === 'Escape') setShowActionsHelp(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [showActionsHelp]);
  const l = c.location || {},
    d = c.doctrine || {},
    identity = c.christianIdentity || {},
    community = c.community || {},
    visit = c.firstVisit || {},
    contact = c.contact || {},
    point = l.coordinates?.coordinates,
    hasPoint = Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90,
    types = [
      ...new Set([
        ...(c.meetingTypes || []),
        ...(c.meetings || []).map((m) => m.type).filter(Boolean),
      ]),
    ];
  const media = (category) => (c.media || []).filter((m) => sectionOf(m) === category);
  const leaders = [c.leadership?.mainLeader, ...(c.leadership?.otherLeaders || [])]
      .filter((l) => l?.name)
      .map((leader) => ({
        leader,
        photos: leader.id
          ? media('representatives').filter(
              (m) => m.leaderId === leader.id && m.type === 'image' && url(m.url),
            )
          : [],
      })),
    pictured = leaders.filter((l) => l.photos.length).length,
    leaderColumns = leaders.length <= 3 && (pictured === 0 || pictured === leaders.length);
  const displayedLeaders = leaderColumns
    ? leaders
    : [...leaders].sort((a, b) => Number(b.photos.length > 0) - Number(a.photos.length > 0));
  const supportTags = [
    ['ramp', 'Rampa o acceso sin escalones'],
    ['accessibleRestroom', 'Baño accesible'],
    ['elevator', 'Ascensor'],
    ['signLanguage', 'Lengua de señas'],
    ['airConditioning', 'Aire acondicionado'],
    ['kitchen', 'Cocina'],
  ].flatMap(([key, label]) => {
    const status = l.accessibilityDetails?.[key];
    return status === 'yes' ? [label] : status === 'partial' ? [label + ' (parcial)'] : [];
  });
  const hasContact =
      ['website', 'instagram', 'facebook', 'youtube'].some((k) => url(contact[k])) ||
      contact.email ||
      contact.phone ||
      contact.whatsapp ||
      contact.officeHours,
    hasDoctrine =
      identity.branch ||
      identity.denomination ||
      identity.associatedTradition ||
      identity.network ||
      d.officialStatement ||
      d.characteristics?.length ||
      d.soteriology ||
      d.eschatology,
    hasLife =
      l.accessibilityDetails ||
      community.description ||
      community.musicalStyles?.length ||
      community.culturalStyle ||
      community.memberRange ||
      community.targetGroups?.length ||
      community.activities?.length ||
      community.ministries?.length ||
      media('activities').length ||
      [c.leadership?.mainLeader, ...(c.leadership?.otherLeaders || [])].some((x) => x?.name),
    hasVisit =
      visit.instructions ||
      visit.welcomeSupport !== undefined ||
      visit.newVisitorSupport !== undefined ||
      visit.welcomeProcess,
    hasLocation =
      [l.address, l.commune, l.city, l.region, l.accessNotes].some(Boolean) ||
      point?.length === 2 ||
      l.accessibilityLevel !== undefined ||
      l.accessibility !== undefined ||
      l.parkingAvailability !== undefined ||
      l.parking !== undefined ||
      media('facilities').length;
  const availability = (v, legacy) =>
    ({
      yes: 'Disponible',
      no: 'No disponible',
      partial: 'Parcial',
      nearby: 'En el sector',
      unknown: 'Sin información',
    })[v] ||
    (legacy === true ? 'Disponible' : legacy === false ? 'No disponible' : 'Sin información');
  const sections = {
    intro: (c.identification?.description ||
      c.identification?.distinctiveFeatures ||
      c.identification?.yearFounded ||
      identity.languages?.length > 0) && (
      <section className="detail-intro detail-section" aria-label="Sobre la comunidad">
        <h2>Sobre la comunidad</h2>
        {c.identification?.description && <p>{c.identification.description}</p>}
        {text('Nos distingue', c.identification?.distinctiveFeatures)}
        {text('Fundación', c.identification?.yearFounded)}
        {text(
          identity.languages?.length === 1 ? 'Idioma' : 'Idiomas',
          identity.languages?.join(', '),
        )}
      </section>
    ),
    visit: (hasLocation || hasVisit || visit.requestsEnabled) && (
      <section className="detail-section church-visit-section">
        <h2>Visítanos</h2>
        <MediaSection items={media('facilities')} label="Instalaciones" />
        <div className="visit-info-grid">
          <div className="visit-info-stack">
          <div className="visit-info-block">
            <h3>Dónde encontrarnos</h3>
            {[l.address, l.commune, l.city, l.region].some(Boolean) && (
              <p>{[l.address, l.commune, l.city, l.region].filter(Boolean).join(', ')}</p>
            )}
            {(l.accessibilityLevel !== undefined || l.accessibility !== undefined) &&
              text(
                'Accesibilidad para personas con movilidad reducida',
                availability(l.accessibilityLevel, l.accessibility),
              )}
            {(l.parkingAvailability !== undefined || l.parking !== undefined) &&
              text('Estacionamiento', availability(l.parkingAvailability, l.parking))}
            {l.accessNotes && <p>{l.accessNotes}</p>}
          </div>
          {hasVisit && (
            <div className="visit-info-block">
              <h3>Antes de venir</h3>
              {visit.instructions && <p>{visit.instructions}</p>}
              {(visit.welcomeSupport !== undefined || visit.newVisitorSupport !== undefined) &&
                text(
                  'Acompañamiento a personas nuevas',
                  availability(visit.welcomeSupport, visit.newVisitorSupport),
                )}
              {visit.welcomeProcess && <p>{visit.welcomeProcess}</p>}
<BibleVerse place="visit" />
            </div>
          )}
          </div>
          {hasPoint && <VisitMap longitude={point[0]} latitude={point[1]} name={c.identification?.name || "la iglesia"}/>}
        </div>
        <div className="visit-actions-row">
          {hasPoint && (
            <a
              className="secondary"
              target="_blank"
              rel="noopener noreferrer"
              href={
                'https://www.google.com/maps/dir/?api=1&destination=' +
                [point[1], point[0]].join(',')
              }
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                style={{ verticalAlign: 'middle', marginRight: 6 }}
              >
                <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
              Cómo llegar ↗
            </a>
          )}
          {visit.requestsEnabled && <VisitRequest key={c._id} church={c} />}
        </div>
      </section>
    ),
    meetings: (types.length > 0 || media('meetings').length > 0) && (
      <Fold title="Reuniones" open>
        <MediaSection items={media('meetings')} label="Fotos y videos de reuniones" />
        {tags(types)}
        <div className="profile-meeting-list">
          {c.meetings?.length ? (
            c.meetings.map((m, i) => (
              <div className="meeting-compact" key={i}>
                <strong>{m.type || 'Reunión'}</strong>
                <p>{[m.audience, m.modality].filter(Boolean).join(' · ')}</p>
                <p>
                  {m.schedule?.length
                    ? m.schedule
                        .map((s) =>
                          [
                            s.day,
                            s.startTime,
                            s.durationMinutes ? `(${s.durationMinutes} min)` : null,
                          ]
                            .filter(Boolean)
                            .join(' '),
                        )
                        .join(' · ')
                    : 'Horario por confirmar'}
                </p>
                {m.frequencyNotes && <p>{m.frequencyNotes}</p>}
                {m.addressOrUrl &&
                  (url(m.addressOrUrl) ? (
                    <a href={url(m.addressOrUrl)} target="_blank" rel="noopener noreferrer">
                      Ver reunión ↗
                    </a>
                  ) : (
                    <p>{m.addressOrUrl}</p>
                  ))}
              </div>
            ))
          ) : (
            <p>Consulta los horarios por los canales de contacto.</p>
          )}
        </div>
      </Fold>
    ),
    doctrine: hasDoctrine && (
      <Fold title="Identidad, doctrina y prácticas">
        {text('Rama', identity.branch)}
        {text('Denominación', identity.denomination)}
        {text('Tradición', identity.associatedTradition)}
        {text('Red o afiliación', identity.network)}
        {d.officialStatement &&
          (url(d.officialStatement) ? (
            <a href={url(d.officialStatement)} target="_blank" rel="noopener noreferrer">
              Declaración de fe ↗
            </a>
          ) : (
            <p>{d.officialStatement}</p>
          ))}
        {tags(d.characteristics,true)}
        {text('Postura soteriológica', d.soteriology)}
        {text('Postura escatológica', d.eschatology)}
      </Fold>
    ),
    life: hasLife && (
      <Fold title="Vida en comunidad" open>
        <MediaSection items={media('activities')} label="Eventos, actividades y recuerdos" />
        {(supportTags.length > 0 || l.accessibilityDetails?.additionalSupport) && (
          <div>
            <h4>Accesibilidad y apoyos</h4>
            {tags(supportTags)}
            {text('Otros apoyos', l.accessibilityDetails.additionalSupport)}
          </div>
        )}
        {community.description && <p>{community.description}</p>}
        {community.musicalStyles?.length > 0 && (
          <>
            <h3>Estilos musicales</h3>
            {tags(community.musicalStyles)}
          </>
        )}
        {text(
          'Estilo cultural',
          catalog.culturalStyles[community.culturalStyle] || community.culturalStyle,
        )}
        {text('Tamaño de la comunidad', community.memberRange)}
        {text('Dirigida a', community.targetGroups?.join(' · '))}
        {community.activities?.length > 0 && (
          <>
            <h3>Actividades</h3>
            {tags(community.activities)}
          </>
        )}
        {community.ministries?.length > 0 && (
          <>
            <h3>Ministerios y participación</h3>
            {tags(community.ministries)}
          </>
        )}
        {[c.leadership?.mainLeader, ...(c.leadership?.otherLeaders || [])].some((l) => l?.name) && (
          <section aria-label="Liderazgo de la Iglesia">
            <h3>Liderazgo de la Iglesia</h3>
            <div
              className={
                'leader-profiles ' +
                (leaderColumns ? 'leader-profiles-columns' : 'leader-profiles-list')
              }
              style={{ '--leader-count': leaders.length }}
            >
              {displayedLeaders.map(({ leader, photos }, i) => (
                <article className="leader-profile" key={leader.id || i}>
                  <MediaSection items={photos} label={'Foto de ' + leader.name} />
                  <div>
                    <strong>{leader.name}</strong>
                    {leader.role && <p>{leader.role}</p>}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </Fold>
    ),
    contact: hasContact && (
      <Fold title="Contacto y enlaces" open>
        <CommunityContact contact={contact} />
      </Fold>
    ),
  };
  return (
    <>
      <header
        className={
          'detail-banner detail-banner-photo' +
          (media('logo').length ? ' detail-banner-with-logo' : '')
        }
      >
        <div>
          <span className="eyebrow">
            {belongs
              ? 'Esta es la iglesia a la que perteneces.'
              : testData
                ? 'COMUNIDAD DE PRUEBA'
                : 'CONOCE ESTA COMUNIDAD'}
          </span>
          <div className="church-heading-identity">
            {media('logo').length > 0 && (
              <div className="church-logo">
                <MediaSection items={media('logo')} label="Logo de la comunidad" />
              </div>
            )}
            <div className="church-heading-text">
              <h1>{c.identification?.name}</h1>
              {c.metadata?.dataStatus === 'verified' && (
                <span
                  className="verification-badge"
                  aria-label="Iglesia verificada por un administrador"
                >
                  ✓ Iglesia verificada
                </span>
              )}
              <p className="church-identity-line">
                {[['Rama',identity.branch],['Denominación',identity.denomination],['',l.commune]].filter(([,v])=>v).map(([term,v],i)=><React.Fragment key={term}>{i>0&&' · '}{v}{term&&<TermHelp term={term} value={v}/>}</React.Fragment>)}
              </p>
              {media('logo').length > 0 && followers !== null && (
                <span className="follow-count" role="status">
                  {followers.toLocaleString('es-CL')} {followers === 1 ? 'seguidor' : 'seguidores'}
                </span>
              )}
            </div>
          </div>
          {c._id && (
            <div
              className="public-profile-actions banner-profile-actions"
              aria-label="Tu relación con esta iglesia"
            >
              {showActionsHelp && (
                <aside className="church-action-help" role="status" aria-live="polite">
                  <button
                    type="button"
                    className="church-action-help-close"
                    aria-label="Cerrar ayuda"
                    onClick={() => setShowActionsHelp(false)}
                  >
                    ×
                  </button>
                  <strong>¿Qué significa cada opción?</strong>
                  <p>
                    <b>Seguir</b> te permite recibir novedades de la iglesia. <b>Guardar iglesia</b>{' '}
                    la añade a tu lista para volver a verla. <b>Mi iglesia</b> indica que perteneces
                    a ella y personaliza algunos espacios de tu cuenta.
                  </p>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => setShowActionsHelp(false)}
                  >
                    Entendido
                  </button>
                </aside>
              )}
              <FollowChurch
                key={c._id}
                church={c}
                hideCount={media('logo').length > 0}
                onCount={setFollowers}
              >
                <SaveChurch key={c._id + '-saved'} id={c._id} />
                <ShareButton
                  key={c._id + '-share'}
                  path={'/iglesia/' + c._id}
                  title={c.identification?.name}
                />
              </FollowChurch>
              {!belongs && <MembershipButton church={c} />}
            </div>
          )}
        </div>
        {media('banner').length > 0 && (
          <div className="detail-banner-media">
            <MediaSection items={media('banner')} label="Banner de la comunidad" />
          </div>
        )}
      </header>

      <nav className="church-profile-tabs" role="tablist" aria-label="Secciones de la iglesia">
        {[
          ['about', 'Sobre la iglesia'],
          ['community', 'Comunidades y eventos'],
          ['experiences', 'Experiencias y Testimonios'],
        ].map(([key, label], i, items) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={tabsId + '-' + key}
            aria-controls={tabsId + '-panel-' + key}
            aria-selected={tab === key}
            tabIndex={tab === key ? 0 : -1}
            onClick={() => setTab(key)}
            onKeyDown={(e) => {
              const next =
                e.key === 'ArrowRight'
                  ? (i + 1) % 3
                  : e.key === 'ArrowLeft'
                    ? (i + 2) % 3
                    : e.key === 'Home'
                      ? 0
                      : e.key === 'End'
                        ? 2
                        : null;
              if (next !== null) {
                e.preventDefault();
                setTab(items[next][0]);
                e.currentTarget.parentElement.children[next].focus();
              }
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      <div
        className="church-profile-panel"
        role="tabpanel"
        id={tabsId + '-panel-about'}
        aria-labelledby={tabsId + '-about'}
        hidden={tab !== 'about'}
      >
        {orderedSections(c.sectionOrder).map(
          (key) => sections[key] && <React.Fragment key={key}>{sections[key]}</React.Fragment>,
        )}
      </div>
      <div
        className="church-profile-panel"
        role="tabpanel"
        id={tabsId + '-panel-community'}
        aria-labelledby={tabsId + '-community'}
        hidden={tab !== 'community'}
      >
        {c._id && (
          <>
            <LinkedCommunityCards onAvailability={setHasCommunities} key={c._id} churchId={c._id} />
            <UpcomingEvents
              onAvailability={setHasEvents}
              key={'events-' + c._id}
              churchId={c._id}
            />
            {!hasCommunities && !hasEvents && (
              <p className="notice">
                Esta iglesia todavía no tiene comunidades vinculadas ni próximos eventos publicados.
              </p>
            )}
          </>
        )}
      </div>
      <div
        className="church-profile-panel"
        role="tabpanel"
        id={tabsId + '-panel-experiences'}
        aria-labelledby={tabsId + '-experiences'}
        hidden={tab !== 'experiences'}
      >
        {c._id && <Experiences id={c._id} initialChurch={c} inline onAvailability={setShowExperiences} />}{' '}
        {!showExperiences && (
          <p className="notice">Todavía no hay experiencias publicadas en esta iglesia.</p>
        )}
      </div>
    </>
  );
}
