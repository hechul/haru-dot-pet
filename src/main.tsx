import { createRoot } from 'react-dom/client';

const container = document.getElementById('root');

if (!container) {
  throw new Error('Missing app root');
}

createRoot(container).render(
  <main>
    <h1>하루도트펫</h1>
  </main>,
);
