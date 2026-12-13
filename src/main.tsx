import React from 'react';
import ReactDOM from 'react-dom/client';
import { Workspace } from './workspace/Workspace';

const rootEl = document.getElementById('root');
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <Workspace />
    </React.StrictMode>
  );
}
