// The component registered in frontend/index.js. Core applies the page padding
// and background, and shows this page only to users granted the `overview` page
// on its Access page, so there is no access check here. When a second page is
// added, give this component a sub-tab bar (docs/MFF-Core_module-ui-guide.md).
import React from 'react';
import OverviewTab from './OverviewTab';

const helpStyle = { display: 'flex', justifyContent: 'flex-end' };

// For a core without the help components.
function NoHelpIcon() {
  return null;
}

function Dashboard({ coreApi }) {
  const HelpIcon = (coreApi.ui && coreApi.ui.HelpIcon) || NoHelpIcon;

  return (
    <div>
      <div style={helpStyle}>
        <HelpIcon module="bookings" page="overview" anchor="overview-tab" />
      </div>
      <OverviewTab coreApi={coreApi} />
    </div>
  );
}

export default Dashboard;
