import React from 'react';
import { createRoot } from 'react-dom/client';
import Users from '../../src/Users';
import { ExperienceModeration } from '../../src/Experiences';
import Visits from '../../src/Visits';
import Collaborations from '../../src/Collaborations';
import SecurityMail from '../../src/SecurityMail';
import { SessionContext } from '../../src/Membership';
import '../../src/styles.css';
const user = { id: 'test', role: 'admin', name: 'Prueba' },
  kind = new URLSearchParams(location.search).get('kind');
createRoot(document.getElementById('root')).render(
  <SessionContext.Provider value={{ user, token: 'isolated' }}>
    {kind === 'users' ? (
      <Users user={user} token="isolated" />
    ) : kind === 'experiences' ? (
      <ExperienceModeration token="isolated" />
    ) : kind === 'visits' ? (
      <Visits manage />
    ) : kind === 'collaborations' ? (
      <Collaborations route="/colaboraciones" />
    ) : (
      <SecurityMail token="isolated" />
    )}
  </SessionContext.Provider>,
);
