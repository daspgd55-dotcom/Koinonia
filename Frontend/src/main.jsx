import Auth from './Auth';
import AdminArea from './AdminArea';
import Notice from './Notice';
import Landscape from './Landscape';
import VersionNotice from './VersionNotice';
import AppRecovery, { RenderBoundary } from './RenderBoundary';
import ChurchOutreachMember from './ChurchOutreachMember';
import ChurchOutreachAdmin from './ChurchOutreachAdmin';
import ChurchOutreach from './ChurchOutreach';
import ChurchRegistration from './ChurchRegistration';
import Home, { SiteFooter } from './Home';
import PreferenceGroups from './PreferenceGroups';
import './ProfileSettings.css';
import Loading, { RequestActivity } from './Loading';
import Captcha from './Captcha';
import FormValidation from './FormValidation';
import ActionFeedback from './ActionFeedback';
import { prepareAddress } from './prepareAddress';
import PageMotion from './PageMotion';
import Navigation from './Navigation';
import { SessionContext } from './Membership';
import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, storage, renewSession, stopRenewal, clearLocalSession, localSessionMarker } from './api';
import {
  fields,
  steps,
  profileSections,
  fromUser,
  restoreDraft,
  hasValue,
  patchFromDraft,
  asksDenomination,
} from './profile';
import Question from './Question';
const Friends = lazy(() => import('./Friends'));
const Collaborations = lazy(() => import('./Collaborations'));
const MyEvents = lazy(() => import('./EventParticipation'));
const PublicEvents = lazy(() => import('./PublicEvents'));
const PublicEvent = lazy(() => import('./PublicEvents').then((m) => ({ default: m.PublicEvent })));
const PublicCommunity = lazy(() => import('./PublicCommunity'));
const Visits = lazy(() => import('./Visits'));
const Notifications = lazy(() =>
  import('./Visits').then((module) => ({ default: module.Notifications })),
);
const ProfileHome = lazy(() => import('./ProfileHome'));
const Experiences = lazy(() => import('./Experiences'));
const Saved = lazy(() => import('./Saved'));
const VerifyEmail = lazy(() => import('./VerifyEmail'));
const Account = lazy(() => import('./Account'));
const Explore = lazy(() => import('./Explore'));
const Discover = lazy(() => import('./Discover'));
import './styles.css';

const go = (route) => {
  location.hash = route;
};
const draftKey = (id) => 'koinonia-draft-' + id;
function Brand() {
  return (
    <a className="brand" href="#/" aria-label="Koinonía, inicio">
      <img src="/logo.webp" alt="" width="45" height="45" decoding="async" />
      <span>
        Koinonía<small>COMUNIDADES CRISTIANAS</small>
      </span>
    </a>
  );
}
function App() {
  const [route, setRoute] = useState(location.hash.slice(1) || '/'),
    [token, setToken] = useState(storage.get('koinonia-session') || ''),
    [user, setUser] = useState(null);
  const discoveryRoute = route.startsWith('/descubrir'),
    exploreRoute = route === '/explorar' || route.startsWith('/iglesia/');
  const [discoveryMounted, setDiscoveryMounted] = useState(discoveryRoute),
    [exploreMounted, setExploreMounted] = useState(exploreRoute);
  function remembered(){try{return localStorage.getItem('koinonia-remembered');}catch{return null;}}
  function remember(id){try{if(id)localStorage.setItem('koinonia-remembered',id);else localStorage.removeItem('koinonia-remembered');}catch{}}
  const [loading, setLoading] = useState(!!token||!!remembered()),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  const [draft, setDraft] = useState(null),
    [conflict, setConflict] = useState(false),
    [section, setSection] = useState(0);
  const titleRef = useRef(null);
  const logoutPending = useRef(false);
  const sessionGeneration = useRef(0);
  const [locationPending, setLocationPending] = useState(false);
  useEffect(() => {
    const handle = () => {
      setRoute(location.hash.slice(1) || '/');
      setError('');
    };
    window.addEventListener('hashchange', handle);
    return () => window.removeEventListener('hashchange', handle);
  }, []);
  useEffect(() => {
    if (discoveryRoute) setDiscoveryMounted(true);
    if (exploreRoute) setExploreMounted(true);
  }, [discoveryRoute, exploreRoute]);
  useEffect(() => {
    if (user && draft) storage.set(draftKey(user.id), draft);
  }, [user, draft]);
  useEffect(() => {
    const handle = (e) => {
      if (draft?.dirty.length) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handle);
    return () => window.removeEventListener('beforeunload', handle);
  }, [draft]);
  useEffect(() => {
    titleRef.current?.focus();
  }, [route, draft?.step, section]);
  function adopt(profile) {
    setUser(profile);
    setDraft(restoreDraft(profile, storage.get(draftKey(profile.id))));
  }
  async function restore() {
    setLoading(true);
    setError('');
    const requestedToken=token,logoutMarker=localSessionMarker(),generation=sessionGeneration.current;
    try {
      const profile=(await api('/users/me', { token: requestedToken })).data;
      if(!requestedToken||storage.get('koinonia-session')!==requestedToken||localSessionMarker()!==logoutMarker||sessionGeneration.current!==generation)return;
      adopt(profile);
    } catch (e) {
      if(!requestedToken||storage.get('koinonia-session')!==requestedToken||localSessionMarker()!==logoutMarker||sessionGeneration.current!==generation)return;
      if (
        (e.status === 401 || e.code === 'EMAIL_VERIFICATION_REQUIRED') &&
        ['/verificar-correo', '/aceptar-invitacion', '/restablecer', '/invitacion-equipo'].some(
          (p) => route.startsWith(p),
        )
      ) {
        storage.remove('koinonia-session');
        setToken('');
        setUser(null);
        setError('');
      } else if (e.status === 401) expire();
      else if (e.code === 'EMAIL_VERIFICATION_REQUIRED') {
        storage.remove('koinonia-session');
        setToken('');
        setUser(null);
        setError('');
        go('/verificar-correo');
      } else setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    const update=e=>setToken(e.detail);
    const ended=()=>{sessionGeneration.current++;logoutPending.current=true;setToken('');setUser(null);setDraft(null);setMessage('');setLoading(false);};
    window.addEventListener('session-renewed',update);
    window.addEventListener('session-logout-local',ended);
    if(token)restore();
    else if(remembered())renewSession(remembered()).then(r=>adopt(r.data)).catch(e=>{if(e.status===401)remember(null);else setError(e.message);}).finally(()=>setLoading(false));
    return ()=>{window.removeEventListener('session-renewed',update);window.removeEventListener('session-logout-local',ended);};
  }, []);
  function expire(destination = '/login') {
    sessionGeneration.current++;
    storage.remove('koinonia-session');
    setToken('');
    setUser(null);
    setDraft(null);
    setMessage('Tu sesión terminó. Inicia sesión para recuperar tus respuestas.');
    go(typeof destination === 'string' ? destination : '/login');
  }
  function session(result, created = false) {
    sessionGeneration.current++;
    logoutPending.current=false;
    stopRenewal();remember(result.remember?result.data.id:null);
    storage.set('koinonia-session', result.token);
    setToken(result.token);
    adopt(result.data);
    if (created && result.data?.id) {
      try {
        localStorage.setItem('koinonia-actions-help-pending-' + result.data.id, '1');
      } catch {}
    }
    setMessage('');
    go(
      result.mfaEnrollmentRequired
        ? '/cuenta'
        : /^[a-f0-9]{64}$/.test(new URLSearchParams(route.split('?')[1] || '').get('equipo') || '')
          ? '/invitacion-equipo?token=' + new URLSearchParams(route.split('?')[1]).get('equipo')
          : /^[a-f0-9]{24}$/.test(
                new URLSearchParams(route.split('?')[1] || '').get('iglesia') || '',
              )
            ? '/administracion?iglesia=' + new URLSearchParams(route.split('?')[1]).get('iglesia')
            : /^[a-f0-9]{64}$/.test(
                  new URLSearchParams(route.split('?')[1] || '').get('inscripcion') || '',
                )
              ? '/inscribe-tu-iglesia?invite=' +
                new URLSearchParams(route.split('?')[1]).get('inscripcion')
              : created
                ? '/encuesta'
                : route.startsWith('/guardadas')
                  ? '/guardadas'
                  : route.startsWith('/colaboraciones') || route.startsWith('/amigos')
                    ? route
                    : route.startsWith('/login?evento=')
                      ? '/evento/' + route.split('=')[1]
                      : route.startsWith('/login?visita=')
                        ? '/iglesia/' + route.split('=')[1]
                        : route.startsWith('/login?experiencias=')
                          ? '/experiencias/' + route.split('=')[1]
                          : '/descubrir',
    );
  }
  async function logout() {
    logoutPending.current=true;
    sessionGeneration.current++;
    if(draft?.dirty.length)void save('stay');
    clearLocalSession();
    if (user) storage.remove(draftKey(user.id));
    setToken('');
    setUser(null);
    setDraft(null);
    setMessage('');
    go('/');
    try{await api('/auth/logout',{method:'POST',body:{}});}catch{if(logoutPending.current)setMessage('Sesión cerrada en este dispositivo. No se pudo confirmar la revocación en el servidor.');}
  }
  function change(key, { value, state, mode }) {
    setError('');
    setMessage('');
    setDraft((previous) => ({
      ...previous,
      values: {
        ...previous.values,
        ...(value !== undefined ? { [key]: value } : {}),
        ...(['address', 'commune'].includes(key) &&
        value !== undefined &&
        value !== previous.values[key]
          ? { addressSelection: null }
          : {}),
      },
      states: { ...previous.states, ...(state ? { [key]: state } : {}) },
      modes: {
        ...previous.modes,
        ...(mode
          ? { [key]: mode }
          : value !== undefined && hasValue(value) && previous.modes[key] === 'disabled'
            ? { [key]: 'preferred' }
            : {}),
      },
      dirty: [...new Set([...previous.dirty, key])],
    }));
  }
  async function save(action = 'next') {
    const generation=sessionGeneration.current;
    if (locationPending) return false;
    setError('');
    setMessage('');
    setBusy(true);
    const nextStep = action === 'next' ? Math.min(draft.step + 1, 2) : draft.step;
    const status =
      action === 'complete'
        ? 'completed'
        : action === 'later'
          ? 'skipped'
          : user.onboarding?.status === 'completed'
            ? 'completed'
            : 'pending';
    const onboarding = ['settings', 'stay'].includes(action)
      ? undefined
      : { version: 3, status, lastStep: action === 'complete' ? 3 : nextStep };
    try {
      const prepared = await prepareAddress(draft, (body) =>
        api('/users/me/address/resolve', { token, method: 'POST', body }),
      );
      const result = await api('/users/me', {
        token,
        method: 'PATCH',
        body: patchFromDraft(prepared, onboarding),
      });
      if(logoutPending.current||sessionGeneration.current!==generation)return true;
      setUser(result.data);
      setDraft({ ...fromUser(result.data), step: nextStep });
      setConflict(false);
      if (action === 'complete' || action === 'later') {
        setMessage(
          action === 'complete'
            ? 'Tu perfil inicial está listo. Puedes ajustar tus preferencias de búsqueda desde Mi perfil.'
            : 'Guardamos tus respuestas. Puedes continuar cuando quieras.',
        );
        go('/descubrir');
      } else setMessage(action === 'settings' ? 'Configuración guardada.' : 'Avance guardado.');
      if (prepared.addressNotice) setMessage(prepared.addressNotice);
      return true;
    } catch (e) {
      if(logoutPending.current||sessionGeneration.current!==generation)return false;
      if (e.status === 401) expire();
      else {
        setError(e.message);
        if (e.status === 409) setConflict(true);
      }
      return false;
    } finally {
      if(!logoutPending.current)setBusy(false);
    }
  }
  async function reconcile() {
    setBusy(true);
    setError('');
    try {
      const remote = (await api('/users/me', { token })).data,
        merged = fromUser(remote);
      for (const key of draft.dirty) {
        merged.values[key] = draft.values[key];
        merged.states[key] = draft.states[key];
        merged.modes[key] = draft.modes[key];
      }
      setUser(remote);
      setDraft({ ...merged, dirty: draft.dirty, step: draft.step });
      setConflict(false);
      setMessage(
        'Cargamos los cambios recientes y conservamos tus ediciones pendientes. Revísalas antes de volver a guardar.',
      );
    } catch (e) {
      if (e.status === 401) expire();
      else setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function openSettings(index = 0) {
    setSection(index);
    // En la nueva interfaz una casilla desmarcada significa preferencia. Conserva los valores legados.
    setDraft((previous) => {
      const next = { ...previous, modes: { ...previous.modes }, dirty: [...previous.dirty] };
      for (const key of Object.keys(fields))
        if (
          hasValue(previous.values[key]) &&
          previous.states[key] === 'answered' &&
          previous.modes[key] === 'disabled' &&
          !fields[key].context &&
          !fields[key].location
        ) {
          next.modes[key] = 'preferred';
          next.dirty.push(key);
        }
      return { ...next, dirty: [...new Set(next.dirty)] };
    });
    go('/configuracion?volver=perfil');
  }
  function identitySaved(profile, revision) {
    setUser(profile);
    setDraft((d) => (d?.revision === revision ? { ...d, revision: profile.profileRevision } : d));
  }
  async function discardPreferences() {
    if (
      !window.confirm(
        '¿Descartar las respuestas de preferencias que aún no has guardado? Los datos guardados se conservarán.',
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      const profile = (await api('/users/me', { token })).data;
      setUser(profile);
      setDraft(fromUser(profile));
      storage.remove(draftKey(profile.id));
      setConflict(false);
      setMessage('Cambios locales de preferencias descartados.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const survey = route === '/encuesta' && user && draft,
    settings = route.startsWith('/configuracion') && user && draft,
    settingsReturnToDiscover =
      new URLSearchParams(route.split('?')[1] || '').get('volver') === 'descubrir';
  const notices = (
    <>
      <Notice error>{error}</Notice>
      <Notice>{message}</Notice>
      {conflict && (
        <button className="secondary" onClick={reconcile} disabled={busy || locationPending}>
          Recargar y conservar mis ediciones
        </button>
      )}
    </>
  );
  return (
    <SessionContext.Provider value={{ user, token, onUser: setUser }}>
      <FormValidation />
      <Navigation
        route={route}
        token={token}
        user={user}
        logout={logout}
        busy={busy || locationPending}
      >
        <Brand />
      </Navigation>
      <RenderBoundary resetKey={route}>
        <Suspense
          fallback={
            <main className="loading">
              <Loading page label="Cargando…" />
            </main>
          }
        >
          <PageMotion route={route}>
            {discoveryMounted && (
              <div hidden={!discoveryRoute}>
                <Discover route={route} user={user} token={token} />
              </div>
            )}
            {exploreMounted && (
              <div hidden={!exploreRoute}>
                <Explore route={route} user={user} />
              </div>
            )}
            {route.startsWith('/invitacion-equipo') ? (
              <ChurchOutreachMember
                key={route}
                route={route}
                token={token}
                user={user}
                onRelogin={(id) => expire('/login?iglesia=' + id)}
                onSwitchAccount={(raw) => expire('/login?equipo=' + encodeURIComponent(raw))}
              />
            ) : route.startsWith('/administracion?iglesia=') && user ? (
              <AdminArea key={user.id + route} route={route} token={token} user={user} />
            ) : route === '/administracion/invitaciones' ? (
              <ChurchOutreachAdmin key={user?.id || 'guest'} token={token} user={user} />
            ) : route.startsWith('/invitacion-iglesia') ? (
              <ChurchOutreach key={route} route={route} />
            ) : route.startsWith('/inscribe-tu-iglesia') ? (
              <ChurchRegistration key={route} route={route} token={token} user={user} />
            ) : route === '/administracion/inscripciones' ? (
              <ChurchRegistration route={route} token={token} user={user} manage />
            ) : route.startsWith('/verificar-correo') || route.startsWith('/aceptar-invitacion') ? (
              <VerifyEmail key={route} route={route} />
            ) : route === '/eventos' || route.startsWith('/eventos?') ? (
              <PublicEvents route={route} />
            ) : route.startsWith('/evento/') ? (
              <PublicEvent key={route} route={route} />
            ) : route.startsWith('/comunidad/') ? (
              <PublicCommunity key={route} id={route.slice('/comunidad/'.length)} />
            ) : route.startsWith('/experiencias/') ? (
              <Experiences
                key={user?.id + '-' + route}
                id={route.split('/')[2]}
                token={token}
                user={user}
              />
            ) : route === '/recuperar' ||
              route.startsWith('/restablecer') ||
              (route === '/cuenta' && user) ? (
              <Account
                user={user}
                onMfaChanged={() => {
                  expire();
                  setMessage('Seguridad actualizada. Inicia sesión de nuevo.');
                }}
                key={route}
                route={route}
                token={route === '/cuenta' ? token : undefined}
                onChanged={() => {
                  expire();
                  setMessage('Contraseña actualizada. Inicia sesión con tu nueva contraseña.');
                }}
              />
            ) : route.startsWith('/descubrir') ||
              route === '/explorar' ||
              route.startsWith('/iglesia/') ? null : [
                '/administracion',
                '/administracion/seguridad',
                '/administracion/usuarios',
                '/administracion/experiencias',
                '/administracion/visitas',
                '/administracion/visitas/historial',
              ].includes(route) &&
              !loading &&
              user ? (
              ['admin', 'representative'].includes(user.role) ? (
                <AdminArea key={user.id} route={route} token={token} user={user} />
              ) : (
                <main className="narrow">
                  <h1>Acceso restringido</h1>
                  <p>Esta sección requiere un rol de representante o administrador.</p>
                  <a href="#/explorar">Volver a explorar</a>
                </main>
              )
            ) : loading ? (
              <main className="loading">
                <Loading page label="Recuperando tu perfil…" />
              </main>
            ) : token && !user ? (
              <main className="narrow">
                <Notice error>{error}</Notice>
                <button className="primary" onClick={restore}>
                  Reintentar conexión
                </button>
                <button className="text-button" onClick={logout}>
                  Volver al inicio
                </button>
              </main>
            ) : !user &&
              (route.startsWith('/amigos') ||
                route.startsWith('/colaboraciones') ||
                route === '/mis-eventos' ||
                route.startsWith('/login?equipo=') ||
                route.startsWith('/registro?equipo=') ||
                route.startsWith('/login?iglesia=') ||
                route.startsWith('/login?inscripcion=') ||
                route.startsWith('/registro?inscripcion=') ||
                route.startsWith('/login?evento=') ||
                route.startsWith('/login?visita=') ||
                route.startsWith('/login?experiencias=') ||
                route.startsWith('/guardadas') ||
                route.startsWith('/configuracion') ||
                [
                  '/visitas',
                  '/visitas/historial',
                  '/notificaciones',
                  '/login',
                  '/registro',
                  '/encuesta',
                  '/perfil',
                  '/configuracion',
                  '/cuenta',
                  '/administracion',
                  '/administracion/usuarios',
                  '/administracion/experiencias',
                  '/administracion/visitas',
                  '/administracion/visitas/historial',
                ].includes(route)) ? (
              <Auth
                key={route}
                register={
                  route === '/registro' ||
                  route.startsWith('/registro?inscripcion=') ||
                  route.startsWith('/registro?equipo=')
                }
                teamReturn={new URLSearchParams(route.split('?')[1] || '').get('equipo') || ''}
                registrationReturn={
                  new URLSearchParams(route.split('?')[1] || '').get('inscripcion') || ''
                }
                onSession={session}
                message={message}
              />
            ) : user && route.startsWith('/amigos') ? (
              <Friends key={user.id} route={route} />
            ) : user && route.startsWith('/colaboraciones') ? (
              <Collaborations route={route} />
            ) : user && route === '/mis-eventos' ? (
              <MyEvents key={user.id} />
            ) : user && ['/visitas', '/visitas/historial'].includes(route) ? (
              <Visits key={user.id + route} history={route.endsWith('/historial')} />
            ) : user && route === '/notificaciones' ? (
              <Notifications key={user.id} />
            ) : user && route.startsWith('/guardadas') ? (
              <Saved key={user.id} user={user} token={token} route={route} />
            ) : survey ? (
              <main className="survey-layout compact-survey">
                <aside className="steps-sidebar">
                  <span className="eyebrow">SOLO LO ESENCIAL</span>
                  <h2>
                    Un primer paso.
                    <br />A tu manera.
                  </h2>
                  <p>
                    Tres fases para empezar.
                    <br />
                    El resto puede esperar.
                  </p>
                  <ol>
                    {steps.map((s, i) => (
                      <li key={s.title}>
                        <button
                          disabled={busy || locationPending}
                          aria-current={draft.step === i ? 'step' : undefined}
                          onClick={() => {
                            setDraft({ ...draft, step: i });
                            setError('');
                          }}
                        >
                          <span>{i + 1}</span>
                          {s.title}
                        </button>
                      </li>
                    ))}
                  </ol>
                  <div className="sidebar-note">
                    Más adelante podrás añadir intereses, actividades y otros detalles desde tu
                    perfil.
                  </div>
                </aside>
                <section className="survey-main">
                  <div className="step-meta">
                    <span>PASO {draft.step + 1} DE 3</span>
                    <span>{draft.dirty.length ? 'Cambios sin guardar' : 'Avance guardado'}</span>
                  </div>
                  <div
                    className="progress"
                    role="progressbar"
                    aria-label="Avance de la encuesta"
                    aria-valuemin={0}
                    aria-valuemax={3}
                    aria-valuenow={draft.step + 1}
                  >
                    <span style={{ width: `${((draft.step + 1) / 3) * 100}%` }} />
                  </div>
                  <h1 ref={titleRef} tabIndex={-1}>
                    {steps[draft.step].heading}
                  </h1>
                  <p className="intro">{steps[draft.step].description}</p>
                  {notices}
                  <div className="question-card">
                    {steps[draft.step].fields
                      .filter(
                        (key) => key !== 'denominations' || asksDenomination(draft.values.branches),
                      )
                      .map((key) => (
                        <Question
                          key={key}
                          fieldKey={key}
                          draft={draft}
                          change={change}
                          busy={busy}
                          onLocationPending={setLocationPending}
                        />
                      ))}
                  </div>
                  <div className="survey-actions">
                    <button
                      className="secondary"
                      disabled={busy || locationPending || draft.step === 0}
                      onClick={() => setDraft({ ...draft, step: draft.step - 1 })}
                    >
                      ← Atrás
                    </button>
                    <button
                      className="primary"
                      disabled={busy || locationPending || conflict}
                      onClick={() => save(draft.step === 2 ? 'complete' : 'next')}
                    >
                      {busy ? (
                        <Loading inline label="Guardando…" />
                      ) : draft.step === 2 ? (
                        '¡Empecemos!'
                      ) : (
                        'Guardar y continuar →'
                      )}
                    </button>
                  </div>
                  <ActionFeedback error={error} />
                  <button
                    className="text-button postpone"
                    disabled={busy || locationPending || conflict}
                    onClick={() => save('later')}
                  >
                    Guardar y completar después
                  </button>
                </section>
              </main>
            ) : settings ? (
              <main className="settings-page">
                <div className="settings-heading">
                  <a href={settingsReturnToDiscover ? '#/descubrir' : '#/perfil'}>
                    ← {settingsReturnToDiscover ? 'Volver' : 'Volver a mi perfil'}
                  </a>
                  <span className="eyebrow">A TU RITMO, CON MÁS DETALLE</span>
                  <h1 ref={titleRef} tabIndex={-1}>
                    Preferencias de búsqueda
                  </h1>
                  <p>
                    Ajusta lo que te gustaría encontrar. Marca una opción como indispensable solo si
                    debe cumplirse.
                  </p>
                </div>
                {notices}
                <div className="settings-layout">
                  <nav className="settings-nav" aria-label="Secciones del perfil">
                    {profileSections.map((s, i) => (
                      <button
                        key={s.title}
                        type="button"
                        disabled={busy || locationPending}
                        aria-current={section === i ? 'page' : undefined}
                        onClick={() => setSection(i)}
                      >
                        {s.title}
                      </button>
                    ))}
                  </nav>
                  <section className="settings-body">
                    <h2>{profileSections[section].title}</h2>
                    <PreferenceGroups
                      key={section}
                      section={section}
                      draft={draft}
                      renderQuestion={(key) => (
                        <Question
                          key={key}
                          fieldKey={key}
                          draft={draft}
                          change={change}
                          busy={busy}
                          settings
                          onLocationPending={setLocationPending}
                        />
                      )}
                    />
                    <div className="settings-save">
                      {draft.dirty.length > 0 && (
                        <button
                          type="button"
                          className="secondary"
                          disabled={busy || locationPending}
                          onClick={discardPreferences}
                        >
                          Descartar cambios
                        </button>
                      )}
                      <span role="status">
                        {draft.dirty.length ? 'Tienes cambios sin guardar' : 'Todo guardado'}
                      </span>
                      <button
                        className="primary"
                        disabled={busy || locationPending || conflict || !draft.dirty.length}
                        onClick={() => save('settings')}
                      >
                        {busy ? <Loading inline label="Guardando…" /> : 'Guardar configuración'}
                      </button>
                    </div>
                    <ActionFeedback error={error} />
                  </section>
                </div>
              </main>
            ) : user && route === '/perfil' ? (
              <ProfileHome
                key={user.id}
                user={user}
                token={token}
                titleRef={titleRef}
                notices={notices}
                draft={draft}
                onSaved={identitySaved}
                onRefresh={setUser}
                openSettings={openSettings}
              />
            ) : (
              <Home user={user} token={token} art={<Landscape />} />
            )}
          </PageMotion>
        </Suspense>
      </RenderBoundary>
      <SiteFooter />
    </SessionContext.Provider>
  );
}
createRoot(document.getElementById('root')).render(
  <AppRecovery>
    <VersionNotice />
    <App />
    <Captcha />
    <RequestActivity />
  </AppRecovery>,
);
