// This module's top-level content - the component actually passed to
// registerDashboardTab/registerMenuPage in frontend/index.js. Renders inside
// core's own Dashboard content wrapper (registerDashboardTab case) or inside
// the persistent shell (registerMenuPage case) - either way core already
// applies the outer page padding/background, so this component starts
// directly with its own sub-tab bar, no full-page wrapper of its own. See
// docs/MFF-Core_module-ui-guide.md ("Theme and layout", sub-tabs use the same
// rules as the tab row) for where these style values come from. Colours are
// core's theme variables, never hex, so dark mode works.
//
// Add a new tab here for every real page/section this module grows -
// OverviewTab is this template's one example tab, PageAccessTab is a
// genuinely reusable pattern (gate this module's own tabs by role), not
// template filler - keep it as new tabs get added.
import React, { useEffect, useState } from 'react';
import OverviewTab from './OverviewTab';
import PageAccessTab from './PageAccessTab';

// 'page-access' is deliberately not in here - it's staff-only by the same
// canManageUsers check that gates editing it in PageAccessTab.js, not
// something the access list itself can grant/revoke.
const TABS = [
  { key: 'overview', label: 'Overview', component: OverviewTab, helpAnchor: 'overview-tab' }
];

const tabBarStyle = {
  display: 'flex',
  borderBottom: '1px solid var(--line)',
  backgroundColor: 'var(--surface-alt)'
};

function tabStyle(isActive) {
  return {
    padding: '6px 14px',
    cursor: 'pointer',
    backgroundColor: isActive ? 'var(--surface)' : 'transparent',
    borderBottom: isActive ? '2px solid var(--brand)' : '2px solid transparent',
    color: isActive ? 'var(--brand)' : 'var(--ink)',
    fontWeight: isActive ? 600 : 'normal',
    fontSize: '13px'
  };
}

// No padding of its own: core already pads the page (8 px).
const contentPanelStyle = {
  backgroundColor: 'var(--surface)'
};

const loadingStyle = { textAlign: 'center', padding: '20px' };
const helpStyle = { alignSelf: 'center', marginLeft: '8px' };

// For a core too old to provide coreApi.usePageState.
function useStateFallback(key, defaultValue) {
  return useState(defaultValue);
}

// For a core without the help components.
function NoHelpIcon() {
  return null;
}

function Dashboard({ coreApi }) {
  // Each tab's help page in docs/help/bookings/ is named after its key.
  const HelpIcon = (coreApi.ui && coreApi.ui.HelpIcon) || NoHelpIcon;
  const { api, useAuth, useRoles } = coreApi;
  const { userData } = useAuth();
  const { canManageUsers, roles: userRoles } = useRoles(userData);

  // PageAccessTab.js writes this same config - staff always see every tab
  // (same as elsewhere in this module), everyone else only sees a tab once
  // one of their roles has been explicitly granted it there.
  const [access, setAccess] = useState(null);
  // A saved tab that is no longer visible falls back to the first one below.
  const usePageState = coreApi.usePageState || useStateFallback;
  const [activeTab, setActiveTab] = usePageState('bookings.dashboard.tab', null);

  useEffect(() => {
    api.get('/bookings/page-access')
      .then(res => setAccess(res.data.access))
      .catch(() => setAccess({}));
  }, [api]);

  if (access === null) return <div style={loadingStyle}>Loading...</div>;

  const visibleTabs = TABS.filter(
    tab => canManageUsers || (access[tab.key] || []).some(role => userRoles.includes(role))
  );
  if (canManageUsers) visibleTabs.push({ key: 'page-access', label: 'Page Access', component: PageAccessTab });

  const currentTab = visibleTabs.find(t => t.key === activeTab) || visibleTabs[0];
  if (!currentTab) {
    return (
      <div style={loadingStyle}>
        You don't have access to any tab in this module. <HelpIcon module="bookings" page="overview" anchor="tabs" />
      </div>
    );
  }
  const ActiveComponent = currentTab.component;

  return (
    <div>
      <div style={tabBarStyle}>
        {visibleTabs.map(tab => (
          <div
            key={tab.key}
            style={tabStyle(tab.key === currentTab.key)}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </div>
        ))}
        <span style={helpStyle}>
          <HelpIcon module="bookings" page={currentTab.key} anchor={currentTab.helpAnchor} />
        </span>
      </div>
      <div style={contentPanelStyle}>
        <ActiveComponent coreApi={coreApi} />
      </div>
    </div>
  );
}

export default Dashboard;
