import Card from './ChurchSearchCard';
import { reportRecoverable } from './recoverableError';
import { statuses, sections } from './churchEditorConfig';
import { get, set, editable, payload } from './churchEditorData';
import RepresentativeAssignment, { RoleScope } from './RepresentativeAssignment';
import { representativeRole } from './representativeRoles';
import SectionOrderEditor from './SectionOrderEditor';
import ChurchTeam from './ChurchTeam';
import Field from './AdminField';
import Meetings from './MeetingsEditor';
import VisitSettings from './VisitSettings';
import Loading from './Loading';
import ActionFeedback from './ActionFeedback';
import EventsAdmin from './EventsAdmin';
import ChurchAdminNav from './ChurchAdminNav';
import LinkedCommunities from './LinkedCommunities';
import { communityTypes as linkedCommunityTypes } from './linkedCommunityCatalog';
import PublicationChecklist from './PublicationChecklist';
import RepresentativeHelp from './RepresentativeHelp';
import './RepresentativeDashboard.css';
import './AdminManageList.css';
import { allowedFrames, frames, defaultFrame } from './mediaFrames';
import { mediaCategories } from './mediaCategories';
import ImageCropper from './ImageCropper';
import MediaEditor from './MediaEditor';
import Detail from './ChurchDetail';
import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { api } from './api';
import { catalog } from './catalog';

function Notice({ error, children }) {
  return children ? (
    <div role={error ? 'alert' : 'status'} className={'notice ' + (error ? 'error' : '')}>
      {children}
    </div>
  ) : null;
}
function LocationPicker({ value, onChange }) {
  const node = useRef(),
    map = useRef(),
    marker = useRef(),
    callback = useRef(onChange),
    [error, setError] = useState('');
  callback.current = onChange;
  useEffect(() => {
    const p = value?.coordinates,
      m = L.map(node.current, {
        scrollWheelZoom: false,
        zoomAnimation: false,
        fadeAnimation: false,
      }).setView(
        p?.every(Number.isFinite) ? [p[1], p[0]] : [-33.45, -70.65],
        p?.every(Number.isFinite) ? 15 : 11,
      );
    map.current = m;
    L.tileLayer(
      import.meta.env.VITE_MAP_TILES || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      },
    )
      .on('tileerror', () =>
        setError(
          'El fondo del mapa no está disponible. Puedes introducir coordenadas verificadas o reabrir la sección.',
        ),
      )
      .addTo(m);
    m.on('click', (e) =>
      callback.current({
        type: 'Point',
        coordinates: [Number(e.latlng.lng.toFixed(6)), Number(e.latlng.lat.toFixed(6))],
      }),
    );
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    if (!map.current) return;
    const p = value?.coordinates;
    if (marker.current) {
      marker.current.remove();
      marker.current = null;
    }
    if (p?.length === 2 && p.every(Number.isFinite)) {
      marker.current = L.marker([p[1], p[0]], {
        icon: L.divIcon({ className: 'church-pin', html: '✝', iconSize: [32, 38] }),
      }).addTo(map.current);
    }
  }, [value]);
  return (
    <div className="location-picker">
      <p>Marca en el mapa la ubicación de la iglesia. Es la ubicación pública de la comunidad.</p>
      <div ref={node} className="church-map" aria-label="Seleccionar ubicación de la iglesia" />
      <Notice error>{error}</Notice>
      <p role="status">
        {value ? 'Ubicación seleccionada' : 'Selecciona una ubicación para guardar.'}
      </p>
      <details>
        <summary>Coordenadas verificadas (opcional)</summary>
        <p>Alternativa al mapa. No uses tu domicilio personal.</p>
        {['Longitud de la iglesia', 'Latitud de la iglesia'].map((label, i) => (
          <label className="manage-field" key={label}>
            {label}
            <input
              type="number"
              step="any"
              min={i ? -90 : -180}
              max={i ? 90 : 180}
              value={value?.coordinates?.[i] ?? ''}
              onChange={(e) => {
                const p = [...(value?.coordinates || [null, null])];
                p[i] = e.target.value === '' ? null : Number(e.target.value);
                onChange({ type: 'Point', coordinates: p });
              }}
            />
          </label>
        ))}
      </details>
    </div>
  );
}
function Repeated({ kind, value = [], onChange }) {
  const media = kind === 'media',
    specs = media
      ? [
          ['type', 'Tipo', 'enum', { image: 'Imagen', video: 'Video' }],
          ['url', 'URL', 'url'],
          ['title', 'Título'],
          ['source', 'Fuente o autorización del recurso'],
        ]
      : [
          ['name', 'Nombre'],
          ['role', 'Cargo'],
        ];
  return (
    <section>
      <h3>{media ? 'Fotos y videos mediante enlaces' : 'Otros responsables'}</h3>
      {media && (
        <p>
          Registra URLs de recursos institucionales autorizados. También puedes subir fotos con el
          selector superior.
        </p>
      )}
      {value.map((item, i) => (
        <fieldset className="repeat-card" key={i}>
          <legend>
            {media ? 'Recurso' : 'Responsable'} {i + 1}
          </legend>
          {specs.map(([k, label, type, options]) => (
            <Field
              key={k}
              spec={[kind + i + k, label, type, options]}
              value={item[k]}
              onChange={(v) => onChange(value.map((x, n) => (n === i ? { ...x, [k]: v } : x)))}
            />
          ))}
          <button
            type="button"
            className="text-button"
            onClick={() => onChange(value.filter((_, n) => n !== i))}
          >
            Quitar {media ? 'recurso' : 'responsable'} {i + 1}
          </button>
        </fieldset>
      ))}
      <button
        type="button"
        className="secondary"
        disabled={value.length >= (media ? 30 : 50)}
        onClick={() =>
          onChange([
            ...value,
            media
              ? { type: 'image', url: '', source: '' }
              : { id: crypto.randomUUID(), name: '', role: '' },
          ])
        }
      >
        Añadir {media ? 'recurso' : 'responsable'}
      </button>
    </section>
  );
}
export default function Manage({
  token,
  user,
  initialChurchId = '',
  onPermissionsChange,
  manualDownload,
}) {
  const [linked, setLinked] = useState(false),
    [initialCommunityId, setInitialCommunityId] = useState(null),
    [entityType, setEntityType] = useState('church'),
    [filtersOpen, setFiltersOpen] = useState(null);
  const editorRef = useRef(null);
  const [hiddenPreparation, setHiddenPreparation] = useState({});
  const preparationKey = (id) => 'koinonia-preparation-dismissed-' + user.id + '-' + id;
  function preparationDismissed(id) {
    try {
      return hiddenPreparation[id] || localStorage.getItem(preparationKey(id)) === '1';
    } catch {
      return !!hiddenPreparation[id];
    }
  }
  function dismissPreparation(id) {
    setHiddenPreparation((v) => ({ ...v, [id]: true }));
    try {
      localStorage.setItem(preparationKey(id), '1');
    } catch {}
  }
  function prepared(c) {
    return !!(
      c.metadata?.firstPublishedByAdminAt ||
      ['published', 'verified'].includes(c.metadata?.dataStatus) ||
      (c.identification?.description?.trim() &&
        c.location?.address?.trim() &&
        c.meetings?.some((m) => m.schedule?.some((s) => s.day && s.startTime)) &&
        Object.values(c.contact || {}).some((v) => typeof v === 'string' && v.trim()))
    );
  }

  function jumpSection(index, key) {
    setPreview(false);
    setSection(index);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const paths = {
          coordinates: 'location.coordinates',
          meetings: 'meetingTypes',
          schedule: 'meetings',
          media: 'media',
          name: 'identification.name',
          description: 'identification.description',
          commune: 'location.commune',
          address: 'location.address',
          denomination: 'christianIdentity.denomination',
          branch: 'christianIdentity.branch',
          languages: 'christianIdentity.languages',
          doctrine: 'doctrine.officialStatement',
          characteristics: 'doctrine.characteristics',
          activities: 'community.activities',
          ministries: 'community.ministries',
          targetGroups: 'community.targetGroups',
          leader: 'leadership.mainLeader.name',
          contact: 'contact.website',
          instructions: 'firstVisit.instructions',
          source: 'verification.source',
          authorized: 'verification.authorized',
        };
        const wrapper = paths[key]
          ? editorRef.current?.querySelector('[data-field="' + paths[key] + '"]')
          : null;
        const target =
          wrapper?.querySelector('input,select,textarea,button') ||
          editorRef.current?.querySelector('h2');
        target?.focus({ preventScroll: true });
        (wrapper || target)?.scrollIntoView({
          block: 'start',
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'instant'
            : 'smooth',
        });
      }),
    );
  }
  const [preview, setPreview] = useState(false),
    [pendingPhoto, setPendingPhoto] = useState(null),
    [uploadCategory, setUploadCategory] = useState('facilities'),
    [uploadFrame, setUploadFrame] = useState('landscape'),
    [uploadLeader, setUploadLeader] = useState('');
  const admin = user.role === 'admin',
    [query, setQuery] = useState({
      q: '',
      commune: '',
      denomination: '',
      status: '',
      active: 'active',
      type: '',
    }),
    [applied, setApplied] = useState(query),
    [page, setPage] = useState(1),
    [rows, setRows] = useState(null),
    [revision, setRevision] = useState(0);
  const [allowPassword, setAllowPassword] = useState(false);
  useEffect(() => {
    let active = true;
    api('/auth/capabilities')
      .then((r) => {
        if (active) setAllowPassword(r.representativePasswordAllowed);
      })
      .catch(() => {
        if (active) reportRecoverable('auth.capabilities');
      });
    return () => {
      active = false;
    };
  }, []);
  const [selected, setSelected] = useState(null),
    [draft, setDraft] = useState(null),
    [section, setSection] = useState(0),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [confirm, setConfirm] = useState(''),
    [lookup, setLookup] = useState(undefined),
    [email, setEmail] = useState(''),
    [candidate, setCandidate] = useState(null),
    [available, setAvailable] = useState([]),
    [listPage, setListPage] = useState(0),
    [more, setMore] = useState(false),
    [listBusy, setListBusy] = useState(false),
    [newRep, setNewRep] = useState({ name: '', email: '', position: '', password: '' }),
    [credentials, setCredentials] = useState(null),
    [representatives, setRepresentatives] = useState([]),
    [accounts, setAccounts] = useState({ [user.id]: user.name || user.email }),
    [assignmentDirty, setAssignmentDirty] = useState(false);
  useEffect(() => {
    if (
      user.role !== 'representative' ||
      !selected?._id ||
      !selected.permissions?.includes('church')
    )
      return;
    let live = true;
    api('/churches/' + selected._id + '/representative-welcome', {
      token,
      method: 'POST',
      body: {},
      background: true,
    })
      .then((r) => {
        if (live && r.created)
          setMessage(
            'David te dio la bienvenida. Encontrarás su mensaje en Amigos y mensajes; puedes responder allí para solicitar apoyo.',
          );
      })
      .catch(() => {
        if (live) reportRecoverable('representative.welcome');
      });
    return () => {
      live = false;
    };
  }, [selected?._id, user.role, token]);
  useEffect(() => {
    onPermissionsChange?.(selected?.permissions || null);
    return () => onPermissionsChange?.(null);
  }, [selected, onPermissionsChange]);
  useEffect(() => {
    if (!/^[a-f0-9]{24}$/.test(initialChurchId)) return;
    let live = true;
    api('/churches/manage/' + initialChurchId, { token })
      .then((r) => {
        if (live) {
          adopt(r.data);
          setSection(0);
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [initialChurchId, token]);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page, limit: 12 });
    if (admin && entityType === 'linked') {
      for (const key of ['q', 'type', 'status']) if (applied[key]) params.set(key, applied[key]);
      api('/communities/manage?' + params, { token })
        .then((r) => {
          if (alive) setRows(r);
        })
        .catch((e) => {
          if (alive) setError(e.message);
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
    } else {
      for (const [key, value] of Object.entries(applied))
        if (value && key !== 'type') params.set(key, value);
      api('/churches/manage?' + params, { token })
        .then((r) => {
          if (alive) setRows(r);
        })
        .catch((e) => {
          if (alive) setError(e.message);
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
    }
    return () => {
      alive = false;
    };
  }, [admin, applied, entityType, page, revision, token]);
  useEffect(() => {
    const fn = (e) => {
      if (dirty || assignmentDirty || pendingPhoto) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', fn);
    const nav = (e) => {
      if (
        (dirty || assignmentDirty || pendingPhoto) &&
        e.target.closest('a[href^="#/"], .nav-button') &&
        !window.confirm('Hay cambios sin guardar. ¿Salir y descartarlos?')
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener('click', nav, true);
    return () => {
      window.removeEventListener('beforeunload', fn);
      document.removeEventListener('click', nav, true);
    };
  }, [dirty, assignmentDirty, pendingPhoto]);
  async function loadRepresentatives(page = 1) {
    setListBusy(true);
    try {
      const r = await api('/representatives?page=' + page, { token });
      setAvailable((old) => (page === 1 ? r.data : [...old, ...r.data]));
      setListPage(page);
      setMore(page < r.pagination.pages);
    } catch (e) {
      report(e);
    } finally {
      setListBusy(false);
    }
  }
  useEffect(() => {
    if (admin && selected?._id) loadRepresentatives();
  }, [selected?._id]);
  async function lookupAccount() {
    setBusy(true);
    setError('');
    setLookup(undefined);
    try {
      setLookup(
        (await api('/users/lookup?email=' + encodeURIComponent(email.trim()), { token })).data,
      );
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  async function promote() {
    setBusy(true);
    setError('');
    try {
      const r = await api('/users/' + lookup._id + '/promote-representative', {
        token,
        method: 'POST',
        body: {},
      });
      setLookup(r.data);
      setMessage(
        'Cuenta ascendida a representante. Selecciónala en la lista y guarda su asignación.',
      );
      await loadRepresentatives();
    } catch (e) {
      setLookup(undefined);
      report(e);
    } finally {
      setBusy(false);
    }
  }
  async function createRepresentative() {
    setBusy(true);
    setError('');
    try {
      const r = await api('/representatives', {
        token,
        method: 'POST',
        body: {
          name: newRep.name,
          email: newRep.email,
          position: newRep.position,
          ...(allowPassword && newRep.password ? { password: newRep.password } : {}),
        },
      });
      setCredentials({
        email: r.data.email,
        message: r.message,
        pending: r.data.invitationPending,
      });
      setNewRep({ name: '', email: '', position: '', password: '' });
      setAccounts((a) => ({ ...a, [r.data._id]: r.data.name + ' · ' + r.data.email }));
      setRepresentatives((old) => [...old, r.data._id]);
      setAssignmentDirty(true);
      setMessage('Representante creado. Guarda las asignaciones para asociarlo a esta comunidad.');
      await loadRepresentatives();
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  function adopt(c) {
    setSelected(c);
    setDraft(editable(c));
    setRepresentatives(c.representatives || []);
    setDirty(false);
    setAssignmentDirty(false);
    setConfirm('');
    setCandidate(null);
    setEmail('');
  }
  async function open(c) {
    setInitialCommunityId(null);
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const r = await api('/churches/manage/' + c._id, { token });
      if (
        (!r.data.permissions || r.data.permissions.includes('church')) &&
        [r.data.leadership?.mainLeader, ...(r.data.leadership?.otherLeaders || [])].some(
          (l) => l?.name && !l.id,
        )
      ) {
        const repaired = await api('/churches/' + c._id + '/leader-identifiers', {
          token,
          method: 'POST',
          headers: { 'If-Match': '"' + r.data.metadata.version + '"' },
        });
        r.data = repaired.data;
      }
      adopt(r.data);
      setAccounts((a) => ({
        ...a,
        ...Object.fromEntries(
          (r.assignedAccounts || []).map((u) => [
            u._id,
            u.name ? u.name + (u.email ? ' · ' + u.email : '') : u.email || 'Representante',
          ]),
        ),
      }));
      setSection(0);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function openArea(c, area) {
    if (await open(c)) setLinked(area);
  }
  async function openLinkedCommunity(c) {
    if (await open({ _id: c.churchId })) {
      setInitialCommunityId(c._id);
      setLinked('communities');
    }
  }
  function switchEntityType(value) {
    setEntityType(value);
    setInitialCommunityId(null);
    const next = { q: '', commune: '', denomination: '', status: '', active: 'active', type: '' };
    setQuery(next);
    setApplied(next);
    setPage(1);
    setRows(null);
  }
  function edit(path, v) {
    if (selected.active === false) return;
    setDraft((d) => {
      const next = structuredClone(d);
      set(next, path, v);
      if (path.startsWith('leadership.mainLeader.'))
        next.leadership.mainLeader.id ||= crypto.randomUUID();
      return next;
    });
    setDirty(true);
    setMessage('');
  }
  function leave() {
    if (
      (dirty || assignmentDirty || pendingPhoto) &&
      !window.confirm('Hay cambios sin guardar. ¿Descartarlos y volver?')
    )
      return;
    setSelected(null);
    setDraft(null);
    setPendingPhoto(null);
    setDirty(false);
    setAssignmentDirty(false);
    setError('');
    setMessage('');
    setRevision((v) => v + 1);
  }
  function focusIssue(path) {
    const root = path.split('.')[0],
      index = {
        identification: 0,
        location: 1,
        christianIdentity: 2,
        doctrine: 3,
        meetings: 4,
        meetingTypes: 4,
        community: 5,
        leadership: 6,
        contact: 6,
        firstVisit: 7,
        visitSettings: 7,
        verification: 8,
        media: 8,
      }[root];
    if (index === undefined) return;
    setPreview(false);
    setSection(path.startsWith('location.accessibilityDetails') ? 5 : index);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const parts = path.split('.'),
          meetingNames = {
            type: 'meeting',
            audience: 'audience',
            modality: 'modality',
            addressOrUrl: 'address',
            frequency: 'recurrence',
            frequencyNotes: 'frequency',
            visitsEnabled: 'visits',
          };
        let name = path;
        if (root === 'leadership' && parts[1] === 'otherLeaders')
          name = 'leaders' + parts[2] + parts[3];
        if (root === 'meetings')
          name =
            parts[2] === 'schedule'
              ? `schedule${parts[1]}-${parts[3]}-${parts[4]}`
              : (meetingNames[parts[2]] || 'meeting') + parts[1];
        const scope = editorRef.current,
          wrapper =
            scope?.querySelector('[data-field="' + CSS.escape(path) + '"]') ||
            (root === 'media'
              ? scope?.querySelector('[data-field="media.' + Number(parts[1]) + '"]')
              : null),
          target =
            scope?.querySelector('[name="' + CSS.escape(name) + '"]') ||
            wrapper?.querySelector('input,select,textarea,button') ||
            scope?.querySelector('h2');
        target?.focus({ preventScroll: true });
        target?.scrollIntoView({
          block: 'center',
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'instant'
            : 'smooth',
        });
      }),
    );
  }
  function report(e) {
    const issues = Array.isArray(e.details) ? e.details : [],
      first = issues.find((x) => x?.path);
    if (issues.length)
      console.error('Detalles técnicos de validación:', e.code || e.status, issues);
    setError(e.message);
    if (first) focusIssue(first.path);
  }

  async function save(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    const data = payload(draft),
      p = data.location?.coordinates?.coordinates;
    if (
      !data.identification?.name ||
      !data.location?.commune ||
      !p ||
      p.length !== 2 ||
      !p.every(Number.isFinite)
    ) {
      setError('Completa el nombre, la comuna y la ubicación de la iglesia.');
      focusIssue(
        !data.identification?.name
          ? 'identification.name'
          : !data.location?.commune
            ? 'location.commune'
            : 'location.coordinates',
      );
      return;
    }
    setBusy(true);
    try {
      if (selected._id && JSON.stringify(selected.meetings) !== JSON.stringify(data.meetings)) {
        const visits = await api('/visits/manage?view=upcoming&limit=1&churchId=' + selected._id, {
          token,
        });
        if (
          visits.pagination.total &&
          !window.confirm(
            'Esta comunidad tiene ' +
              visits.pagination.total +
              ' aviso(s) de visita pendientes. Los avisos conservarán su horario original. Revisa Visitas e informa los cambios que afecten a visitantes. ¿Guardar los horarios?',
          )
        )
          return;
      }
      const r = await api(selected._id ? '/churches/' + selected._id : '/churches', {
        token,
        method: selected._id ? 'PUT' : 'POST',
        headers: selected._id ? { 'If-Match': `"${selected.metadata.version}"` } : {},
        body: data,
      });
      adopt(r.data);
      setMessage('Ficha guardada. Estado: ' + statuses[r.data.metadata.dataStatus] + '.');
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  async function removePhoto(index) {
    const item = draft.media[index],
      remoteIndex = selected.media?.findIndex((x) => x.url === item.url) ?? -1;
    if (remoteIndex < 0) {
      edit(
        'media',
        draft.media.filter((_, i) => i !== index),
      );
      return;
    }
    if (!window.confirm('¿Eliminar este recurso? Tus otros cambios se conservarán.')) return;
    setBusy(true);
    setError('');
    try {
      const r = await api('/churches/' + selected._id + '/media/' + remoteIndex, {
        token,
        method: 'DELETE',
        headers: { 'If-Match': '"' + selected.metadata.version + '"' },
      });
      setSelected(r.data);
      setDraft((d) => ({ ...d, media: d.media.filter((_, i) => i !== index) }));
      setMessage(r.warning || 'Recurso eliminado. Conservamos tus otros cambios.');
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  function previewData() {
    const c = structuredClone(draft);
    for (const [key, group] of [
      ['email', 'contact'],
      ['phone', 'contact'],
      ['soteriology', 'doctrine'],
      ['eschatology', 'doctrine'],
      ['musicalStyles', 'community'],
      ['culturalStyle', 'community'],
    ])
      if (c.privateFields?.[key] && c[group]) delete c[group][key];
    if (c.privateFields?.accessibilityLevel && c.location) {
      delete c.location.accessibility;
      delete c.location.accessibilityLevel;
      delete c.location.accessNotes;
    }
    if (
      (c.privateFields?.accessibilityDetails ?? c.privateFields?.accessibilityLevel) &&
      c.location
    )
      delete c.location.accessibilityDetails;
    c.metadata = { ...selected.metadata, dataStatus: 'draft' };
    return c;
  }
  function uploadPhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      setError('Selecciona una foto JPEG, PNG o WebP de hasta 5 MB.');
      return;
    }
    setPendingPhoto(file);
    setError('');
  }
  async function uploadCrop(blob) {
    if ((draft.media || []).filter((m) => m.type === 'image').length >= 10) {
      setError('La ficha admite un máximo de 10 fotos.');
      return;
    }
    if (
      uploadCategory === 'representatives' &&
      (!uploadLeader ||
        ![selected.leadership?.mainLeader, ...(selected.leadership?.otherLeaders || [])].some(
          (l) => l?.id === uploadLeader,
        ))
    ) {
      setError('Guarda primero el representante en Liderazgo y contacto y selecciona su nombre.');
      return;
    }
    if (!selected._id) {
      setError(
        'Guarda primero la nueva comunidad como borrador. Tu foto seleccionada se conserva.',
      );
      return;
    }
    setBusy(true);
    setError('');
    try {
      const r = await api(
        '/churches/' +
          selected._id +
          '/media?category=' +
          encodeURIComponent(uploadCategory) +
          '&frame=' +
          uploadFrame +
          (uploadCategory === 'representatives'
            ? '&leaderId=' + encodeURIComponent(uploadLeader)
            : ''),
        {
          token,
          method: 'POST',
          raw: true,
          body: blob,
          headers: { 'Content-Type': blob.type, 'If-Match': '"' + selected.metadata.version + '"' },
        },
      );
      setSelected(r.data);
      setDraft((d) => ({ ...d, media: [...(d.media || []), r.data.media.at(-1)] }));
      setPendingPhoto(null);
      setMessage(
        'Foto guardada en la nube. Conservamos tus otros cambios y la visibilidad de la ficha.',
      );
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  async function action(kind, body) {
    if (assignmentDirty && kind !== 'representatives') {
      setError('Guarda las asignaciones pendientes antes de cambiar el estado.');
      return;
    }
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const path =
        '/churches/' +
        selected._id +
        (kind === 'delete'
          ? ''
          : kind === 'representatives'
            ? '/representatives'
            : kind === 'restore'
              ? '/restore'
              : kind === 'request'
                ? '/publication-request'
                : '/status');
      const r = await api(path, {
        token,
        method:
          kind === 'delete'
            ? 'DELETE'
            : ['restore', 'request'].includes(kind)
              ? 'POST'
              : kind === 'representatives'
                ? 'PUT'
                : 'PATCH',
        headers: { 'If-Match': `"${selected.metadata.version}"` },
        body,
      });
      if (kind === 'delete') {
        setDraft(null);
        setSelected(null);
        setDirty(false);
        setRevision((v) => v + 1);
        setMessage('Comunidad dada de baja. Puedes restaurarla desde el filtro Inactivas.');
      } else {
        adopt(r.data);
        setMessage(
          kind === 'request'
            ? 'Solicitud enviada al administrador.'
            : 'Administración actualizada.',
        );
      }
      setConfirm('');
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  if (linked === 'team' && selected?._id)
    return (
      <main className="manage-page">
        <ChurchTeam
          church={selected}
          token={token}
          admin={admin}
          onClose={async () => {
            await open(selected);
            setInitialCommunityId(null);
            setLinked(false);
          }}
        />
      </main>
    );
  if (linked === 'events' && selected?._id)
    return (
      <main className="manage-page">
        <EventsAdmin
          token={token}
          church={selected}
          onSelect={(area) => {
            setInitialCommunityId(null);
            setLinked(area === 'church' ? false : area);
          }}
        />
      </main>
    );
  if (linked && selected?._id)
    return (
      <main className="manage-page">
        <LinkedCommunities
          token={token}
          church={selected}
          initialCommunityId={initialCommunityId}
          onBack={async () => {
            await open(selected);
            setInitialCommunityId(null);
            setLinked(false);
          }}
          onEvents={() => {
            setInitialCommunityId(null);
            setLinked('events');
          }}
        />
      </main>
    );
  if (draft && selected.permissions && !selected.permissions.includes('church'))
    return (
      <main className="manage-page">
        <h1>{selected.identification.name}</h1>
        <strong>{representativeRole(selected.permissions)}</strong>
        <RoleScope permissions={selected.permissions} />
        <button
          className="secondary"
          onClick={() => {
            setDraft(null);
            setSelected(null);
          }}
        >
          Volver a comunidades
        </button>
        {selected.permissions.includes('content') && (
          <>
            <button className="primary" onClick={() => setLinked(true)}>
              Comunidades vinculadas
            </button>
            <button className="secondary" onClick={() => setLinked('events')}>
              Eventos
            </button>
          </>
        )}
        {selected.permissions.includes('moderation') && (
          <a className="secondary" href="#/administracion/experiencias">
            Gestionar experiencias
          </a>
        )}
        {selected.permissions.includes('visits') && (
          <a className="secondary" href="#/administracion/visitas">
            Gestionar visitas
          </a>
        )}
      </main>
    );
  if (draft)
    return (
      <main className="manage-page">
        <ChurchAdminNav
          title={selected._id ? selected.identification.name : 'Crear iglesia'}
          meta={
            selected._id
              ? `${statuses[selected.metadata.dataStatus]} · ${selected.active ? 'Activa' : 'Inactiva'}`
              : 'Se creará como borrador.'
          }
          active="church"
          busy={busy || !selected._id}
          onSelect={(area) => {
            if (area === 'church') return;
            if (
              (dirty || assignmentDirty || pendingPhoto) &&
              !window.confirm('Hay cambios sin guardar. ¿Descartarlos y cambiar de sección?')
            )
              return;
            adopt(selected);
            setPendingPhoto(null);
            setLinked(area);
          }}
        />
        <Notice error>{error}</Notice>
        <Notice>{message}</Notice>
        {error.includes('otra sesión') && (
          <button
            className="secondary"
            onClick={() => {
              if (window.confirm('Recargar descartará tus cambios locales. ¿Continuar?'))
                open(selected);
            }}
          >
            Recargar ficha actual
          </button>
        )}
        <div className="church-editor-tools">
          <button className="text-button" disabled={busy} onClick={leave}>
            ← Volver a comunidades
          </button>
          <button type="button" className="secondary" onClick={() => setPreview((v) => !v)}>
            {preview ? 'Cerrar vista previa' : 'Vista previa del perfil'}
          </button>
          {selected._id &&
          selected.active !== false &&
          ['published', 'verified'].includes(selected.metadata?.dataStatus) ? (
            <a
              className="secondary"
              href={'#/iglesia/' + selected._id}
              target="_blank"
              rel="noopener noreferrer"
            >
              Ver perfil público ↗
            </a>
          ) : (
            <button type="button" className="secondary" disabled>
              Ver perfil público
            </button>
          )}
        </div>
        {preview && (
          <section className="preview-panel">
            <p className="notice">
              Vista previa privada de tus cambios, incluidos los que aún no guardas. Los datos
              marcados como privados están ocultos.
            </p>
            <Detail supplied={previewData()} />
          </section>
        )}
        <div hidden={preview} className="preview-editor-content">
          {selected._id && (
            <button
              className="secondary"
              disabled={busy || dirty || assignmentDirty}
              onClick={() => setLinked('team')}
            >
              Equipo de administración y permisos
            </button>
          )}
          {admin && selected._id && (
            <details key={selected._id} className="admin-control-fold">
              <summary>
                Control del administrador <span>Publicación, verificación y representantes</span>
              </summary>
              <section className="admin-actions">
                {selected.publicationRequest?.status === 'pending' && (
                  <p className="notice">
                    {selected.publicationRequest.verificationRequested
                      ? 'Publicación y verificación solicitadas por un representante.'
                      : 'Publicación solicitada por un representante.'}{' '}
                    Revisa la ficha antes de conceder la insignia.
                  </p>
                )}
                <p>
                  Guarda o descarta los cambios del formulario antes de modificar publicación,
                  asignaciones o estado.
                </p>
                <fieldset disabled={busy || dirty}>
                  {selected.active ? (
                    <>
                      <div className="manage-buttons">
                        {Object.entries(statuses).map(([k, label]) => (
                          <button
                            key={k}
                            className="secondary"
                            disabled={
                              selected.metadata.dataStatus === k &&
                              (k === 'draft' || !!selected.metadata.firstPublishedByAdminAt)
                            }
                            onClick={() => action('status', { status: k })}
                          >
                            {k === 'draft'
                              ? 'Pasar a borrador'
                              : k === 'published'
                                ? 'Publicar'
                                : 'Marcar verificada'}
                          </button>
                        ))}
                        <button className="danger" onClick={() => setConfirm('delete')}>
                          Dar de baja
                        </button>
                      </div>
                      {confirm === 'delete' && (
                        <div className="notice">
                          <p>
                            ¿Dar de baja a {selected.identification.name}? Dejará de aparecer
                            públicamente y conservará sus datos.
                          </p>
                          <button className="danger" onClick={() => action('delete')}>
                            Confirmar baja
                          </button>
                          <button className="text-button" onClick={() => setConfirm('')}>
                            Cancelar
                          </button>
                        </div>
                      )}
                      <h3>Representantes asignados</h3>
                      <p>
                        Selecciona una cuenta de representante existente y guarda la asignación.
                      </p>
                      <label className="manage-field">
                        Representante existente
                        <select
                          aria-label="Representante existente"
                          value={candidate?._id || ''}
                          disabled={listBusy}
                          onChange={(e) =>
                            setCandidate(available.find((u) => u._id === e.target.value) || null)
                          }
                        >
                          <option value="">Selecciona un representante</option>
                          {available.map((u) => (
                            <option value={u._id} key={u._id}>
                              {u.name} · {u.email}
                              {u.position ? ' · ' + u.position : ''}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        className="secondary"
                        disabled={!candidate || representatives.includes(candidate._id)}
                        onClick={() => {
                          setRepresentatives([...representatives, candidate._id]);
                          setAccounts((a) => ({
                            ...a,
                            [candidate._id]: candidate.name + ' · ' + candidate.email,
                          }));
                          setAssignmentDirty(true);
                        }}
                      >
                        Añadir a asignación
                      </button>
                      {more && (
                        <button
                          className="text-button"
                          disabled={listBusy}
                          onClick={() => loadRepresentatives(listPage + 1)}
                        >
                          Cargar más representantes
                        </button>
                      )}
                      <button
                        className="text-button"
                        disabled={listBusy}
                        onClick={() => loadRepresentatives()}
                      >
                        Actualizar lista
                      </button>
                      {assignmentDirty && <p role="status">Asignaciones sin guardar</p>}
                      <ul>
                        {representatives.map((id) => (
                          <li key={id}>
                            {accounts[id] || 'Cuenta asignada'}{' '}
                            <button
                              className="text-button"
                              onClick={() => {
                                setRepresentatives(representatives.filter((x) => x !== id));
                                setAssignmentDirty(true);
                              }}
                            >
                              Quitar de asignación
                            </button>
                          </li>
                        ))}
                      </ul>
                      <button
                        className="primary"
                        disabled={!representatives.length}
                        onClick={() => action('representatives', { userIds: representatives })}
                      >
                        Guardar asignaciones
                      </button>
                      <section className="representative-lookup">
                        <h3>Buscar una cuenta existente</h3>
                        <label className="manage-field">
                          Correo de la cuenta
                          <input
                            type="email"
                            value={email}
                            onChange={(e) => {
                              setEmail(e.target.value);
                              setLookup(undefined);
                            }}
                          />
                        </label>
                        <button
                          className="secondary"
                          disabled={!email.trim() || busy}
                          onClick={lookupAccount}
                        >
                          Consultar cuenta
                        </button>
                        {lookup === null && (
                          <p role="status">No existe una cuenta con ese correo.</p>
                        )}
                        {lookup && (
                          <div className="notice">
                            <p>
                              {lookup.name || 'Sin nombre'} · {lookup.email} · Rol:{' '}
                              {
                                {
                                  user: 'Usuario',
                                  representative: 'Representante',
                                  admin: 'Administrador',
                                }[lookup.role]
                              }{' '}
                              · {lookup.active ? 'Activa' : 'Inactiva'}
                            </p>
                            {lookup.active && lookup.role === 'user' ? (
                              <button className="secondary" onClick={promote}>
                                Ascender a representante
                              </button>
                            ) : (
                              <p>
                                {!lookup.active
                                  ? 'No se puede ascender una cuenta inactiva.'
                                  : lookup.role === 'admin'
                                    ? 'Esta cuenta ya es administradora.'
                                    : 'Esta cuenta ya es representante.'}
                              </p>
                            )}
                          </div>
                        )}
                      </section>
                      <section className="representative-create">
                        <h3>Crear usuario representante</h3>
                        <p>
                          {allowPassword
                            ? 'Con contraseña provisional podrá entrar directamente. Si la dejas vacía, recibirá una invitación para elegir la suya; esa opción necesita entrega de correo.'
                            : 'Recibirá una invitación para verificar su correo y elegir su contraseña.'}
                        </p>
                        {[
                          ['name', 'Nombre del nuevo representante'],
                          ['email', 'Correo del nuevo representante'],
                          ['position', 'Cargo del nuevo representante'],
                        ].map(([key, label]) => (
                          <Field
                            key={key}
                            spec={[key, label, key === 'email' ? 'email' : 'text']}
                            value={newRep[key]}
                            onChange={(v) => setNewRep({ ...newRep, [key]: v })}
                          />
                        ))}
                        {allowPassword && (
                          <label className="manage-field">
                            Contraseña provisional (opcional)
                            <input
                              type="password"
                              aria-label="Contraseña provisional (opcional)"
                              autoComplete="new-password"
                              minLength={8}
                              maxLength={72}
                              value={newRep.password}
                              onChange={(e) => setNewRep({ ...newRep, password: e.target.value })}
                            />
                            <small>Mínimo 8 caracteres. Vacía: enviar invitación por correo.</small>
                          </label>
                        )}
                        <button
                          className="secondary"
                          disabled={
                            busy ||
                            (!!newRep.password && newRep.password.length < 8) ||
                            !newRep.name.trim() ||
                            !newRep.position.trim() ||
                            !newRep.email.trim()
                          }
                          onClick={createRepresentative}
                        >
                          Crear representante
                        </button>
                        {credentials && (
                          <div className="notice" role="status">
                            <strong>
                              {credentials.pending
                                ? 'Invitación del representante'
                                : 'Cuenta del representante'}
                            </strong>
                            <p>Correo: {credentials.email}</p>
                            <p>{credentials.message}</p>
                            {credentials.pending && (
                              <a href="#/verificar-correo">Reenviar enlace por correo</a>
                            )}
                          </div>
                        )}
                      </section>
                    </>
                  ) : (
                    <button className="primary" onClick={() => action('restore')}>
                      Restaurar como borrador
                    </button>
                  )}
                </fieldset>
                <ActionFeedback error={error} />
              </section>
            </details>
          )}
          {!admin && !prepared(selected) && !preparationDismissed(selected._id) && (
            <section className="question-card" aria-label="Primeros pasos">
              <h2>Prepara la ficha de tu iglesia</h2>
              <button
                type="button"
                className="text-button"
                onClick={() => dismissPreparation(selected._id)}
              >
                Ya conozco estos pasos · Ocultar ayuda
              </button>
              <strong>{representativeRole(selected.permissions)}</strong>
              <RoleScope permissions={selected.permissions} />
              <p>Completa estas tareas a tu ritmo. Guarda los cambios antes de salir.</p>
              <ol>
                <li>
                  <button type="button" className="text-button" onClick={() => setSection(1)}>
                    Comprueba la dirección
                  </button>{' '}
                  y{' '}
                  <button type="button" className="text-button" onClick={() => setSection(4)}>
                    los horarios de reuniones
                  </button>
                  .
                </li>
                <li>
                  <button type="button" className="text-button" onClick={() => setSection(0)}>
                    Completa la descripción
                  </button>{' '}
                  y{' '}
                  <button type="button" className="text-button" onClick={() => setSection(6)}>
                    los contactos institucionales
                  </button>
                  .
                </li>
                <li>
                  <button type="button" className="text-button" onClick={() => setPreview(true)}>
                    Revisa la vista previa de tu ficha
                  </button>
                  .
                </li>
              </ol>
              <p>
                El liderazgo público presenta personas y cargos; el equipo de administración
                contiene las cuentas con acceso. Añadir un líder no concede permisos.
              </p>
            </section>
          )}
          <PublicationChecklist
            church={selected}
            token={token}
            dirty={dirty}
            onSection={jumpSection}
          />
          <form className="church-edit-form" onSubmit={save}>
            <div className="settings-layout">
              <nav className="settings-nav" aria-label="Secciones de la comunidad">
                {sections.map(([title], i) => (
                  <button
                    key={title}
                    type="button"
                    disabled={busy}
                    aria-current={section === i ? 'page' : undefined}
                    onClick={() => setSection(i)}
                  >
                    {title}
                  </button>
                ))}
              </nav>
              <section ref={editorRef} className="settings-body">
                <h2 tabIndex={-1}>{sections[section][0]}</h2>
                {user.role === 'representative' && selected._id && (
                  <RepresentativeHelp
                    key={user.id + '-' + section}
                    userId={user.id}
                    section={section}
                  />
                )}
                <fieldset disabled={busy || selected.active === false} className="manage-editor">
                  {section === 0 && (
                    <SectionOrderEditor
                      value={draft.sectionOrder}
                      onChange={(v) => edit('sectionOrder', v)}
                    />
                  )}
                  {sections[section][1].map((spec) => (
                    <div key={spec[0]} data-field={spec[0]}>
                      <Field
                        spec={spec}
                        value={get(draft, spec[0])}
                        onChange={(v) => edit(spec[0], v)}
                      />
                      {[
                        'doctrine.soteriology',
                        'doctrine.eschatology',
                        'contact.email',
                        'contact.phone',
                        'location.accessibilityLevel',
                        'community.musicalStyles',
                        'community.culturalStyle',
                      ].includes(spec[0]) && (
                        <div
                          className={
                            spec[0] === 'community.musicalStyles'
                              ? 'music-privacy-panel'
                              : undefined
                          }
                        >
                          {spec[0] === 'community.musicalStyles' && (
                            <p>Visibilidad de los estilos musicales</p>
                          )}
                          <label className="check-option privacy-choice">
                            <input
                              type="checkbox"
                              aria-label={'Ocultar del perfil público: ' + spec[1]}
                              checked={draft.privateFields?.[spec[0].split('.')[1]] === true}
                              onChange={(e) =>
                                edit('privateFields.' + spec[0].split('.')[1], e.target.checked)
                              }
                            />
                            Ocultar del perfil público
                          </label>
                        </div>
                      )}
                    </div>
                  ))}
                  {section === 1 && (
                    <div data-field="location.coordinates">
                      <LocationPicker
                        value={draft.location?.coordinates}
                        onChange={(v) => edit('location.coordinates', v)}
                      />
                    </div>
                  )}{' '}
                  {section === 4 && (
                    <>
                      <div data-field="meetingTypes">
                        <Field
                          spec={[
                            'meetingTypes',
                            'Tipos de reuniones de la comunidad',
                            'multi',
                            catalog.future.meetingTypes,
                          ]}
                          value={draft.meetingTypes}
                          onChange={(v) => edit('meetingTypes', v)}
                        />
                      </div>
                      <p>
                        Puedes declarar estos tipos sin completar horarios. Los horarios se añaden
                        por separado.
                      </p>
                      <div data-field="meetings">
                        <Meetings value={draft.meetings} onChange={(v) => edit('meetings', v)} />
                      </div>
                    </>
                  )}{' '}
                  {section === 7 && (
                    <VisitSettings
                      churchId={selected._id}
                      token={token}
                      value={draft.visitSettings}
                      enabled={draft.firstVisit?.requestsEnabled}
                      representatives={representatives}
                      accounts={accounts}
                      onChange={(v) => edit('visitSettings', v)}
                      onEnabled={(v) => edit('firstVisit.requestsEnabled', v)}
                    />
                  )}{' '}
                  {section === 5 && (
                    <fieldset className="manage-multi">
                      <legend>Accesibilidad y apoyos</legend>
                      <div className="manage-checks">
                        {[
                          ['ramp', 'Rampa o acceso sin escalones'],
                          ['accessibleRestroom', 'Baño accesible'],
                          ['elevator', 'Ascensor'],
                          ['signLanguage', 'Apoyo en lengua de señas'],
                          ['airConditioning', 'Aire acondicionado'],
                          ['kitchen', 'Cocina'],
                        ].map(([key, label]) => (
                          <div key={key} data-field={'location.accessibilityDetails.' + key}>
                            <label>
                              <input
                                type="checkbox"
                                name={'location.accessibilityDetails.' + key}
                                checked={['yes', 'partial'].includes(
                                  draft.location?.accessibilityDetails?.[key],
                                )}
                                onChange={(e) =>
                                  edit(
                                    'location.accessibilityDetails.' + key,
                                    e.target.checked ? 'yes' : 'no',
                                  )
                                }
                              />
                              {label}
                            </label>
                            {draft.location?.accessibilityDetails?.[key] === 'partial' && (
                              <small>Registrado como parcial; detalla sus condiciones abajo.</small>
                            )}
                          </div>
                        ))}
                      </div>
                      <div data-field="location.accessibilityDetails.additionalSupport">
                        <Field
                          spec={[
                            'location.accessibilityDetails.additionalSupport',
                            'Otros apoyos y condiciones de accesibilidad',
                          ]}
                          value={draft.location?.accessibilityDetails?.additionalSupport}
                          onChange={(v) =>
                            edit('location.accessibilityDetails.additionalSupport', v)
                          }
                        />
                      </div>
                      <label className="check-option">
                        <input
                          type="checkbox"
                          checked={
                            draft.privateFields?.accessibilityDetails ??
                            draft.privateFields?.accessibilityLevel ??
                            false
                          }
                          onChange={(e) =>
                            edit('privateFields.accessibilityDetails', e.target.checked)
                          }
                        />
                        Ocultar del perfil público este bloque de accesibilidad y apoyos
                      </label>
                    </fieldset>
                  )}{' '}
                  {section === 6 && (
                    <Repeated
                      kind="leaders"
                      value={draft.leadership?.otherLeaders}
                      onChange={(v) => edit('leadership.otherLeaders', v)}
                    />
                  )}{' '}
                  {section === 8 && (
                    <>
                      <section className="photo-upload" data-field="media">
                        <h3>Subir foto de la comunidad</h3>
                        <p>
                          JPEG, PNG o WebP; hasta 5 MB y diez fotos. Prepara el recorte antes de
                          subir. La publicación se administra por separado.
                        </p>
                        {!selected._id && (
                          <p>
                            Puedes preparar la foto ahora; guarda la nueva ficha como borrador antes
                            de subirla.
                          </p>
                        )}
                        <label className="manage-field">
                          Seleccionar foto
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            disabled={
                              !!pendingPhoto ||
                              (draft.media || []).filter((x) => x.type === 'image').length >= 10
                            }
                            onChange={uploadPhoto}
                          />
                        </label>
                        {pendingPhoto && (
                          <>
                            <label className="manage-field">
                              Presentación de la nueva foto
                              <select
                                aria-label="Presentación de la nueva foto"
                                value={uploadCategory}
                                onChange={(e) => {
                                  setUploadCategory(e.target.value);
                                  setUploadFrame(defaultFrame(e.target.value));
                                  setUploadLeader('');
                                }}
                              >
                                {Object.entries(mediaCategories).map(([key, label]) => (
                                  <option key={key} value={key}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="manage-field">
                              Marco de la nueva foto
                              <select
                                aria-label="Marco de la nueva foto"
                                value={uploadFrame}
                                onChange={(e) => setUploadFrame(e.target.value)}
                              >
                                {Object.entries(frames)
                                  .filter(([key]) => allowedFrames(uploadCategory).includes(key))
                                  .map(([key, f]) => (
                                    <option key={key} value={key}>
                                      {f.label}
                                    </option>
                                  ))}
                              </select>
                            </label>
                            {uploadCategory === 'representatives' && (
                              <label className="manage-field">
                                Representante de la foto
                                <select
                                  aria-label="Representante de la foto"
                                  value={uploadLeader}
                                  onChange={(e) => setUploadLeader(e.target.value)}
                                >
                                  <option value="">Selecciona un representante</option>
                                  {[
                                    draft.leadership?.mainLeader,
                                    ...(draft.leadership?.otherLeaders || []),
                                  ]
                                    .filter((l) => l?.name && l.id)
                                    .map((l) => (
                                      <option key={l.id} value={l.id}>
                                        {l.name} · {l.role}
                                      </option>
                                    ))}
                                </select>
                                <small>
                                  Si agregas una persona nueva, guarda sus datos en Liderazgo y
                                  contacto antes de subir su foto.
                                </small>
                              </label>
                            )}
                          </>
                        )}
                        {pendingPhoto && (
                          <ImageCropper
                            key={pendingPhoto.name + pendingPhoto.lastModified + uploadFrame}
                            frame={uploadFrame}
                            file={pendingPhoto}
                            onApply={uploadCrop}
                            onCancel={() => setPendingPhoto(null)}
                            busy={busy}
                          />
                        )}
                        <ActionFeedback error={error} />
                        <div className="uploaded-photos">
                          {(draft.media || [])
                            .filter((x) => x.type === 'image' && /^https?:/.test(x.url))
                            .map((x, i) => (
                              <img
                                key={x.url + i}
                                src={x.url}
                                alt={x.title || 'Foto de la comunidad'}
                                loading="lazy"
                              />
                            ))}
                        </div>
                      </section>
                      <section className="church-card-preview" aria-label="Vista previa de la tarjeta de búsqueda">
                        <h3>Así se verá en Buscar iglesias</h3>
                        <Card church={{...draft,metadata:selected.metadata}} preview />
                      </section>
                      <MediaEditor
                        leadership={draft.leadership}
                        value={draft.media}
                        onChange={(v) => edit('media', v)}
                        onRemove={removePhoto}
                      />
                    </>
                  )}
                </fieldset>
                <div className="settings-save">
                  <span>{dirty ? 'Cambios sin guardar' : 'Sin cambios pendientes'}</span>
                  <button
                    className="primary"
                    disabled={busy || selected.active === false || assignmentDirty}
                  >
                    {busy ? <Loading inline label="Guardando…" /> : 'Guardar ficha'}
                  </button>
                </div>
                <ActionFeedback error={error} />
                <p className="map-note">
                  Guardar conserva la visibilidad actual. Si estaba verificada, quedará publicada
                  hasta una nueva verificación.
                </p>
              </section>
            </div>
          </form>
          {!admin && selected._id && selected.active && (
            <section className="admin-actions">
              <h2>Publicación y verificación</h2>
              {selected.metadata.firstPublishedByAdminAt &&
                selected.metadata.dataStatus !== 'verified' &&
                (selected.publicationRequest?.status === 'pending' ? (
                  <p role="status">Solicitud de verificación pendiente.</p>
                ) : (
                  <button
                    className="secondary"
                    disabled={busy || dirty || assignmentDirty}
                    onClick={() => action('request', { verificationRequested: true })}
                  >
                    Solicitar verificación
                  </button>
                ))}
              {selected.metadata.firstPublishedByAdminAt ? (
                <>
                  <p>
                    Esta comunidad ya fue publicada por un administrador. Puedes gestionar su
                    visibilidad.
                  </p>
                  <button
                    className="secondary"
                    disabled={
                      busy || dirty || assignmentDirty || selected.metadata.dataStatus === 'draft'
                    }
                    onClick={() => action('status', { status: 'draft' })}
                  >
                    Pasar a borrador
                  </button>
                  <button
                    className="primary"
                    disabled={
                      busy ||
                      dirty ||
                      assignmentDirty ||
                      selected.metadata.dataStatus === 'published'
                    }
                    onClick={() => action('status', { status: 'published' })}
                  >
                    Publicar
                  </button>
                </>
              ) : (
                <>
                  <p>La primera publicación debe realizarla un administrador.</p>
                  {selected.publicationRequest?.status === 'pending' ? (
                    <p role="status">
                      Solicitud de publicación y verificación pendiente de revisión.
                    </p>
                  ) : (
                    <button
                      className="primary"
                      disabled={busy || dirty || assignmentDirty}
                      onClick={() => action('request', { verificationRequested: true })}
                    >
                      Solicitar publicación y verificación
                    </button>
                  )}
                  {dirty && <p>Guarda la ficha antes de solicitar su publicación.</p>}
                </>
              )}
              <ActionFeedback error={error} />
            </section>
          )}
        </div>
      </main>
    );
  return (
    <main className="manage-page">
      <div className="manage-title">
        <div>
          <span className="eyebrow">CUIDEMOS LA INFORMACIÓN</span>
          <h1>{admin ? 'Administrar comunidades' : 'Iglesias que administras'}</h1>
          <p>
            {admin
              ? entityType === 'church'
                ? 'Consulta, crea y administra todas las fichas de iglesia.'
                : 'Consulta las comunidades vinculadas y su iglesia de origen.'
              : 'Elige una iglesia para abrir las áreas permitidas por tu función.'}
          </p>
        </div>
        <div className="manage-title-actions">
          {manualDownload}
          {admin && entityType === 'church' && (
            <button
              className="primary"
              onClick={() => {
                adopt({
                  identification: { name: '' },
                  location: { commune: '' },
                  verification: { authorized: false },
                  active: true,
                });
                setSection(0);
                setDirty(true);
                setError('');
                setMessage('');
              }}
            >
              Crear iglesia
            </button>
          )}
        </div>
      </div>
      {admin && (
        <div
          className="manage-entity-switch"
          role="group"
          aria-label="Tipo de comunidad a administrar"
        >
          <button
            type="button"
            aria-pressed={entityType === 'church'}
            className={entityType === 'church' ? 'primary' : 'secondary'}
            onClick={() => switchEntityType('church')}
          >
            Iglesias
          </button>
          <button
            type="button"
            aria-pressed={entityType === 'linked'}
            className={entityType === 'linked' ? 'primary' : 'secondary'}
            onClick={() => switchEntityType('linked')}
          >
            Comunidades vinculadas
          </button>
        </div>
      )}
      {admin && entityType === 'linked' && (
        <p className="manage-entity-help">
          Para crear una comunidad vinculada, selecciona su iglesia en «Iglesias» y entra a
          «Comunidades vinculadas».
        </p>
      )}
      {admin && entityType === 'church' && (
        <PublicationRequests
          token={token}
          onShow={() => {
            const q = {
              q: '',
              commune: '',
              denomination: '',
              status: '',
              active: 'active',
              publicationRequest: 'pending',
            };
            setQuery(q);
            setApplied(q);
            setPage(1);
          }}
        />
      )}
      <details
        className="manage-filter-fold"
        open={filtersOpen ?? (admin || (rows?.pagination.total || 0) > 3)}
        onToggle={(e) => setFiltersOpen(e.currentTarget.open)}
      >
        <summary>
          {admin && entityType === 'linked'
            ? 'Buscar comunidades vinculadas'
            : admin
              ? 'Buscar y filtrar comunidades'
              : 'Buscar iglesias asignadas'}
        </summary>
        <form
          className="manage-filters"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setApplied({ ...query });
          }}
        >
          {admin && entityType === 'linked' ? (
            <>
              <Field
                spec={['q', 'Nombre de comunidad']}
                value={query.q}
                onChange={(v) => setQuery({ ...query, q: v })}
              />
              <label className="manage-field">
                Tipo de comunidad
                <select
                  aria-label="Tipo de comunidad"
                  value={query.type}
                  onChange={(e) => setQuery({ ...query, type: e.target.value })}
                >
                  <option value="">Todos los tipos</option>
                  {Object.entries(linkedCommunityTypes).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <Field
                emptyLabel="Todos los estados"
                spec={[
                  'status',
                  'Publicación',
                  'enum',
                  { draft: 'Borrador', published: 'Publicada', archived: 'Archivada' },
                ]}
                value={query.status}
                onChange={(v) => setQuery({ ...query, status: v })}
              />
            </>
          ) : (
            <>
              {[
                ['q', 'Nombre'],
                ['commune', 'Comuna'],
                ['denomination', 'Denominación'],
              ].map(([k, label]) => (
                <Field
                  key={k}
                  spec={[k, label]}
                  value={query[k]}
                  onChange={(v) => setQuery({ ...query, [k]: v })}
                />
              ))}
              <Field
                emptyLabel="Todos los estados de publicación"
                spec={['status', 'Publicación', 'enum', statuses]}
                value={query.status}
                onChange={(v) => setQuery({ ...query, status: v })}
              />
              <label className="manage-field">
                Estado
                <select
                  aria-label="Estado"
                  value={query.active}
                  onChange={(e) => setQuery({ ...query, active: e.target.value })}
                >
                  <option value="active">Activas</option>
                  <option value="inactive">Inactivas</option>
                  <option value="all">Todas</option>
                </select>
              </label>
              {admin && (
                <label className="check-option">
                  <input
                    type="checkbox"
                    checked={query.publicationRequest === 'pending'}
                    onChange={(e) =>
                      setQuery({ ...query, publicationRequest: e.target.checked ? 'pending' : '' })
                    }
                  />
                  Solo solicitudes de publicación y verificación
                </label>
              )}
            </>
          )}
          <button className="primary">
            {admin && entityType === 'linked'
              ? 'Buscar comunidades'
              : admin
                ? 'Buscar comunidades'
                : 'Buscar iglesias'}
          </button>
        </form>
      </details>
      <Notice error>{error}</Notice>
      <Notice>{message}</Notice>
      {loading ? (
        <Loading label="Cargando comunidades…" />
      ) : error ? (
        <button className="secondary" onClick={() => setRevision((v) => v + 1)}>
          Reintentar listado
        </button>
      ) : (
        <>
          <p role="status">
            {rows?.pagination.total || 0}{' '}
            {admin
              ? rows?.pagination.total === 1
                ? 'comunidad administrable'
                : 'comunidades administrables'
              : rows?.pagination.total === 1
                ? 'iglesia asignada'
                : 'iglesias asignadas'}
          </p>
          <div className="manage-list">
            {rows?.data.map((c) =>
              admin ? (
                entityType === 'church' ? (
                  <article key={c._id}>
                    <div>
                      <h2>{c.identification.name}</h2>
                      <p>
                        {c.location.commune} ·{' '}
                        {c.christianIdentity?.denomination || 'Denominación sin informar'}
                      </p>
                      <span className="status-pill">
                        {statuses[c.metadata.dataStatus]} · {c.active ? 'Activa' : 'Inactiva'}
                      </span>
                      {c.publicationRequest?.status === 'pending' && (
                        <p className="notice">
                          {c.publicationRequest.verificationRequested
                            ? 'Verificación solicitada'
                            : 'Publicación solicitada'}
                        </p>
                      )}
                    </div>
                    <button className="secondary" disabled={busy} onClick={() => open(c)}>
                      Administrar<span className="sr-only"> {c.identification.name}</span> →
                    </button>
                  </article>
                ) : (
                  <article className="linked-admin-list-card" key={c._id}>
                    <div>
                      <div className="linked-admin-card-heading">
                        <h2>{c.name}</h2>
                        <span className="status-pill">
                          {c.status === 'published'
                            ? 'Publicada'
                            : c.status === 'archived'
                              ? 'Archivada'
                              : 'Borrador'}
                        </span>
                      </div>
                      <p>
                        <strong>Iglesia de origen:</strong>{' '}
                        {c.church?.name || 'Iglesia no disponible'}
                      </p>
                      <p>
                        <strong>Tipo:</strong> {linkedCommunityTypes[c.type] || 'Otro'}
                      </p>
                    </div>
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() => openLinkedCommunity(c)}
                    >
                      Administrar
                      <span className="sr-only">
                        {' '}
                        {c.name} de {c.church?.name || 'iglesia'}
                      </span>{' '}
                      →
                    </button>
                  </article>
                )
              ) : (
                <RepresentativeAssignment
                  key={c._id}
                  church={c}
                  token={token}
                  onOpen={open}
                  onOpenArea={openArea}
                />
              ),
            )}
          </div>
          {!rows?.data.length && (
            <p>
              {admin
                ? 'No hay comunidades que coincidan con los filtros y tus permisos.'
                : 'No tienes iglesias asignadas que coincidan con estos filtros.'}
            </p>
          )}
          <div className="pagination" hidden={!rows || rows.pagination.pages <= 1}>
            <button
              className="secondary"
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Anterior
            </button>
            <span>
              Página {page} de {Math.max(1, rows?.pagination.pages || 0)}
            </span>
            <button
              className="secondary"
              disabled={!rows || page >= rows.pagination.pages}
              onClick={() => setPage((p) => p + 1)}
            >
              Siguiente
            </button>
          </div>
        </>
      )}
    </main>
  );
}

function PublicationRequests({ token, onShow }) {
  const [count, setCount] = useState(null),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    api('/churches/manage?publicationRequest=pending&limit=1', { token })
      .then((r) => {
        if (alive) {
          setCount(r.pagination.total);
          setError('');
        }
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [token, retry]);
  return (
    <aside className="notice" aria-label="Solicitudes de publicación y verificación">
      {error ? (
        <>
          <p role="alert">{error}</p>
          <button onClick={() => setRetry((n) => n + 1)}>Reintentar solicitudes</button>
        </>
      ) : (
        <button className="text-button" onClick={onShow}>
          Solicitudes de publicación y verificación: {count === null ? '…' : count}
        </button>
      )}
    </aside>
  );
}
