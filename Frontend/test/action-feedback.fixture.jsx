import React from 'react';
import { createRoot } from 'react-dom/client';
import Feedback from '../src/ActionFeedback.jsx';
import Validation from '../src/FormValidation.jsx';
import Bell from '../src/NotificationBell.jsx';
const h = React.createElement;
function App() {
  const [error, setError] = React.useState('');
  return h(
    'main',
    null,
    h(Validation),
    h(Bell, { token: 'isolated', unread: 0, route: '/test' }),
    h(
      'form',
      {
        onSubmit: (e) => {
          e.preventDefault();
          setError('Error de prueba: revisa la información.');
        },
      },
      h(
        'details',
        null,
        h('summary', null, 'Datos secundarios'),
        h('label', null, 'Nombre', h('input', { required: true, name: 'name' })),
      ),
      h('div', { style: { height: 1400 } }),
      h('button', null, 'Guardar'),
      h(Feedback, { error }),
    ),
  );
}
createRoot(document.getElementById('root')).render(h(App));
