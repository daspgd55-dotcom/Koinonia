import React from 'react';
import { createRoot } from 'react-dom/client';
import Friends from '../../src/Friends';
import Saved from '../../src/Saved';
import Visits, { Notifications } from '../../src/Visits';
import MyEvents from '../../src/EventParticipation';
import { SessionContext } from '../../src/Membership';
import '../../src/styles.css';
import '../../src/PersonalPages.css';
const user = { id: 'test', name: 'Persona de prueba', username: 'persona', role: 'user' },
  kind = new URLSearchParams(location.search).get('kind');
createRoot(document.getElementById('root')).render(
  <SessionContext.Provider value={{ user, token: 'isolated', onUser: () => {} }}>
    {kind === 'friends' ? (
      <Friends route="/amigos" />
    ) : kind === 'saved' ? (
      <Saved route="/guardadas" user={user} token="isolated" />
    ) : kind === 'visits' ? (
      <Visits />
    ) : kind === 'notifications' ? (
      <Notifications />
    ) : (
      <MyEvents />
    )}
  </SessionContext.Provider>,
);
