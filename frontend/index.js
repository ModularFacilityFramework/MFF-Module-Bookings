// Module entry point. mff-core's auto-loader (App_frontend/src/core/moduleLoader.js)
// finds this file and calls register(coreApi) once at app startup - see
// docs/MFF-Core_module-core-api.md for the full coreApi contract. This file is the ONLY place
// this module's frontend talks to core.
//
// The dashboard tab and the left-menu entry are one and the same page: keep their
// key, label, icon and component identical. The menu registration also gives the
// page its own path. `pageKey` is the page declared in module.manifest.json: core
// shows the entry only to users its Access page lets in.
import Dashboard from './components/Dashboard';
import manifest from '../module.manifest.json';

export function register(coreApi) {
  const page = {
    key: manifest.id,
    label: manifest.label,
    icon: 'Bk',
    pageKey: 'overview',
    component: () => <Dashboard coreApi={coreApi} />
  };

  coreApi.registerDashboardTab(manifest.id, page);
  coreApi.registerMenuPage(manifest.id, { ...page, path: `/${manifest.id}` });
}
