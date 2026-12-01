import React from 'react';
import { createRoot } from 'react-dom/client';
import Home, { SiteFooter } from '../../src/Home';
import '../../src/styles.css';
createRoot(document.getElementById('root')).render(
  <>
    <Home
      token={location.search.includes('personal') ? 'isolated' : undefined}
      user={
        location.search.includes('personal')
          ? { id: 'test', role: 'user' }
          : location.search.includes('admin')
            ? { role: 'admin' }
            : null
      }
    />
    <SiteFooter />
  </>,
);
