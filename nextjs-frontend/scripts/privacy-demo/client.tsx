import { createRoot } from 'react-dom/client';

import { PrivateNote } from '@/components/chat/private-note';

const root = document.getElementById('root');
if (!root) throw new Error('Missing demo container');

createRoot(root).render(
  <PrivateNote vocabularyUrl="./public-phenotypes.json" />,
);
