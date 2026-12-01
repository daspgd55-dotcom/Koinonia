import SectionOrderEditor from '../../src/SectionOrderEditor';
import React from 'react';
import { createRoot } from 'react-dom/client';
import ChurchPresentation from '../../src/ChurchPresentation';
import PublicCommunity from '../../src/PublicCommunity';
import '../../src/styles.css';
import '../../src/PublicProfiles.css';
const church = {
  _id: 'church1',
  identification: {
    name: 'Iglesia de prueba con nombre largo para comprobar su presentación en un dispositivo pequeño',
  },
  media: [
    {
      type: 'image',
      category: 'banner',
      section: 'banner',
      frame: 'wide',
      url: 'https://images.test/banner.svg',
    },
    { type: 'image', category: 'logo', frame: 'square', url: 'https://images.test/logo.svg' },
    {
      type: 'image',
      category: 'logo',
      section: 'meetings',
      frame: 'square',
      title: 'Logo ubicado en reuniones',
      url: 'https://images.test/meeting.svg',
    },
    {
      type: 'image',
      category: 'facilities',
      section: 'recommendation',
      title: 'Solo recomendación',
      url: 'https://images.test/card.svg',
    },
  ],
  location: { address: 'Calle de prueba 123', commune: 'Santiago' },
  metadata: { dataStatus: 'verified' },
  firstVisit: { instructions: 'Consulta la bienvenida al llegar.' },
  contact: { website: 'https://example.test' },
  meetings: [{ type: 'Culto', schedule: [{ day: 'Domingo', startTime: '11:00' }] }],
};
function OrderPreview() {
  const [order, setOrder] = React.useState();
  return (
    <main className="church-detail">
      <SectionOrderEditor value={order} onChange={setOrder} />
      <ChurchPresentation c={{ ...church, sectionOrder: order }} />
    </main>
  );
}
createRoot(document.getElementById('root')).render(
  location.search.includes('order') ? (
    <OrderPreview />
  ) : location.search.includes('linked') ? (
    <PublicCommunity id="community1" />
  ) : (
    <main className="church-detail">
      <ChurchPresentation
        c={
          location.search.includes('empty')
            ? { _id: 'church1', identification: { name: 'Ficha mínima' } }
            : church
        }
      />
    </main>
  ),
);
