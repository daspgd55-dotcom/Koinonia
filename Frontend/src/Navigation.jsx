import ChatWidget from './ChatWidget';
import './Navigation.css';
import { useUnread } from './useUnread';
import React, { useEffect, useRef, useState } from 'react';
import Avatar from './Avatar';
import NotificationBell from './NotificationBell';
export default function Navigation({ route, token, user, logout, busy, children }) {
  const unread = useUnread(token);
  const [open, setOpen] = useState(false),
    [profileOpen, setProfileOpen] = useState(false),
    root = useRef(null),
    toggle = useRef(null),
    profile = useRef(null),
    profileToggle = useRef(null);
  useEffect(() => {
    setOpen(false);
    setProfileOpen(false);
  }, [route, user?.id]);
  useEffect(() => {
    const close = (e) => {
      if (!root.current?.contains(e.target)) setOpen(false);
      if (!profile.current?.contains(e.target)) setProfileOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
  const path = route.split('?')[0],
    current = (href, active = path === href) => (active ? 'page' : undefined);
  const closeProfile = () => setProfileOpen(false);
  const personalLink = (href, label, active) => (
    <a href={'#' + href} aria-current={current(href, active)} onClick={closeProfile}>
      {label}
    </a>
  );
  return (
    <header
      ref={root}
      className={'site-navigation' + (!user ? ' navigation-guest' : '')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          if (profileOpen) {
            e.stopPropagation();
            setProfileOpen(false);
            profileToggle.current?.focus();
          } else if (open) {
            setOpen(false);
            toggle.current?.focus();
          }
        }
      }}
    >
      <div className="nav-wrap compact-navigation">
        {children}
        <nav aria-label="Navegación principal">
          <div className="primary-navigation">
            <a
              href="#/explorar"
              aria-current={current(
                '/explorar',
                path === '/explorar' ||
                  path.startsWith('/iglesia/') ||
                  path.startsWith('/comunidad/') ||
                  path.startsWith('/experiencias/'),
              )}
            >
              Buscar iglesias
            </a>
            <a
              href="#/descubrir"
              aria-current={current('/descubrir', path.startsWith('/descubrir'))}
            >
              Para ti
            </a>
            <a
              href="#/eventos"
              aria-current={current('/eventos', path === '/eventos' || path.startsWith('/evento/'))}
            >
              Eventos
            </a>
          </div>
          <button
            ref={toggle}
            className="mobile-nav-toggle"
            aria-expanded={open}
            aria-controls="secondary-navigation"
            onClick={() => {
              setOpen((x) => !x);
              setProfileOpen(false);
            }}
          >
            Menú {open ? '−' : '+'}
          </button>
          <div
            id="secondary-navigation"
            className={'secondary-navigation' + (open ? ' is-open' : '')}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget) && e.relatedTarget !== toggle.current)
                setOpen(false);
            }}
          >
            <a href="#/" aria-current={current('/')}>
              Inicio
            </a>
            {user ? (
              ['admin', 'representative'].includes(user.role) && (
                <a
                  href="#/administracion"
                  aria-current={current('/administracion', path.startsWith('/administracion'))}
                >
                  Administración
                </a>
              )
            ) : (
              <a className="navigation-menu-login" href="#/login" aria-current={current('/login')}>
                Iniciar sesión
              </a>
            )}
          </div>
          <div className="navigation-account">
            {user && (
              <div className="nav-inbox-actions">
                <NotificationBell token={token} unread={unread} route={route} />
                <ChatWidget key={user.id} token={token} />
              </div>
            )}
            {user ? (
              <div
                ref={profile}
                className={'profile-navigation' + (profileOpen ? ' is-open' : '')}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') {
                    setProfileOpen(true);
                    setOpen(false);
                  }
                }}
                onPointerLeave={(e) => {
                  if (
                    e.pointerType === 'mouse' &&
                    !profile.current?.contains(document.activeElement)
                  )
                    setProfileOpen(false);
                }}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) setProfileOpen(false);
                }}
              >
                <button
                  ref={profileToggle}
                  className="profile-nav-toggle"
                  aria-expanded={profileOpen}
                  aria-controls="profile-navigation-actions"
                  onClick={(e) => {
                    setProfileOpen((x) => (e.nativeEvent.pointerType === 'mouse' ? true : !x));
                    setOpen(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setProfileOpen(true);
                      requestAnimationFrame(() =>
                        requestAnimationFrame(() => profile.current?.querySelector('a')?.focus()),
                      );
                    }
                  }}
                >
                  Mi perfil
                  <Avatar url={user.avatarUrl} decorative />
                </button>
                <div
                  id="profile-navigation-actions"
                  className="profile-nav-dropdown"
                  inert={!profileOpen}
                >
                  <div
                    className="profile-menu-group"
                    role="group"
                    aria-labelledby="profile-account-label"
                  >
                    <span id="profile-account-label" className="profile-menu-label">
                      Tu cuenta
                    </span>
                    {personalLink(
                      '/perfil',
                      'Configurar perfil',
                      ['/perfil', '/configuracion', '/cuenta', '/encuesta'].includes(path),
                    )}
                  </div>
                  <div
                    className="profile-menu-group"
                    role="group"
                    aria-labelledby="profile-activity-label"
                  >
                    <span id="profile-activity-label" className="profile-menu-label">
                      Tu actividad
                    </span>
                    {personalLink('/guardadas', 'Guardadas', path.startsWith('/guardadas'))}
                    {personalLink('/mis-eventos', 'Mis eventos')}
                    {personalLink('/visitas', 'Mis visitas', path.startsWith('/visitas'))}
                  </div>
                  <div
                    className="profile-menu-group"
                    role="group"
                    aria-labelledby="profile-connections-label"
                  >
                    <span id="profile-connections-label" className="profile-menu-label">
                      Tus conexiones
                    </span>
                    {personalLink('/amigos', 'Amigos', path.startsWith('/amigos'))}
                    {personalLink(
                      '/notificaciones',
                      <>Notificaciones{unread > 0 ? ` (${unread})` : ''}</>,
                    )}
                    {['admin', 'representative'].includes(user.role) &&
                      personalLink(
                        '/colaboraciones',
                        'Colaboraciones',
                        path.startsWith('/colaboraciones'),
                      )}
                  </div>
                  <button
                    disabled={busy}
                    onClick={() => {
                      setProfileOpen(false);
                      logout();
                    }}
                  >
                    Cerrar sesión
                  </button>
                </div>
              </div>
            ) : (
              <>
                <a
                  className="navigation-login navigation-mobile-login"
                  href="#/login"
                  aria-current={current('/login')}
                >
                  Iniciar sesión
                </a>
                <a
                  className="navigation-login nav-cta"
                  href="#/registro"
                  aria-current={current('/registro')}
                >
                  Crear cuenta
                </a>
              </>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
