import React, { useEffect, useState } from 'react';

const wrapperStyle = { border: '1px solid var(--line)', borderRadius: '4px', overflow: 'auto' };
const tableStyle = { width: '100%', borderCollapse: 'collapse' };
const theadStyle = { backgroundColor: 'var(--surface-alt)' };
const thStyle = { padding: '12px', textAlign: 'left', borderBottom: '1px solid var(--line)', fontSize: '13px' };
const tdStyle = { padding: '12px', textAlign: 'left', borderBottom: '1px solid var(--line)', fontSize: '13px' };
const loadingStyle = { textAlign: 'center', padding: '20px' };
const errorStyle = { textAlign: 'center', padding: '20px', color: 'var(--danger)', backgroundColor: 'var(--surface-alt)', border: '1px solid var(--danger)', borderRadius: '4px' };
const hintStyle = { fontSize: '12px', color: 'var(--ink)', backgroundColor: 'var(--surface-alt)', border: '1px solid var(--status-warn)', borderRadius: '4px', padding: '8px 12px', display: 'inline-block', marginBottom: '12px' };
const saveButtonStyle = { padding: '5px 10px', color: 'var(--on-chrome)', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '12px', backgroundColor: 'var(--brand)', marginTop: '12px' };
const savedChipStyle = { display: 'inline-block', padding: '2px 6px', margin: '0 0 0 10px', borderRadius: '3px', fontSize: '11px', color: 'var(--on-chrome)', backgroundColor: 'var(--status-ok)' };

// For a core without coreApi.useHoldReload (it does not reload pages itself).
function useNoHoldReload() {}

// For a core without the help components.
function NoHelpIcon() {
  return null;
}
function NoHelpTip({ children }) {
  return children;
}

function PageAccessTab({ coreApi }) {
  const { api } = coreApi;
  // null until the server has said whether this user may save.
  const [canSave, setCanSave] = useState(null);
  const [pages, setPages] = useState([]);
  const [roles, setRoles] = useState([]);
  const [access, setAccess] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [unsaved, setUnsaved] = useState(null);

  // Unsaved ticks are not in page state, so core must not reload over them.
  // After an error this tab only shows the message, so there is nothing to keep.
  const useHoldReload = coreApi.useHoldReload || useNoHoldReload;
  useHoldReload(unsaved !== null && !error, 'Unsaved page access changes');

  // Role columns sort on whether the page is ticked for that role.
  const sortColumns = { page: (p) => p.label };
  roles.forEach(role => {
    sortColumns[`role:${role}`] = (p) => (access[p.key] || []).includes(role);
  });
  const { useSortedRows } = coreApi;
  const { SortHeader } = coreApi.ui;
  const HelpIcon = coreApi.ui.HelpIcon || NoHelpIcon;
  const HelpTip = coreApi.ui.HelpTip || NoHelpTip;
  const table = useSortedRows(pages, sortColumns, { rememberAs: 'bookings.pageAccess.table' });

  useEffect(() => {
    api.get('/bookings/page-access')
      .then(res => { setPages(res.data.pages); setRoles(res.data.roles); setAccess(res.data.access); })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [api]);

  useEffect(() => {
    api.get('/bookings/page-access/can-save')
      .then(() => setCanSave(true))
      .catch(() => setCanSave(false));
  }, [api]);

  function toggleRole(pageKey, role) {
    if (!canSave) return;
    setSaved(false);
    const current = access[pageKey] || [];
    const next = current.includes(role) ? current.filter(r => r !== role) : [...current, role];
    const changed = { ...access, [pageKey]: next };
    setAccess(changed);
    setUnsaved(changed);
  }

  function handleSave() {
    setSaving(true);
    setError('');
    api.put('/bookings/page-access', { access })
      .then(() => {
        setSaved(true);
        // Keep holding if a box was ticked while this save was in flight.
        setUnsaved(latest => (latest === access ? null : latest));
      })
      .catch(err => setError(err.message))
      .finally(() => setSaving(false));
  }

  if (loading || canSave === null) return <div style={loadingStyle}>Loading...</div>;
  if (error) return <div style={errorStyle}>{error}</div>;

  return (
    <div>
      {!canSave && (
        <p style={hintStyle}>
          Read-only - you cannot change page access. <HelpIcon module="bookings" page="page-access" anchor="before-you-start" />
        </p>
      )}
      <div style={wrapperStyle}>
        <table style={tableStyle}>
          <thead style={theadStyle}>
            <tr>
              <SortHeader table={table} column="page" label="Page" style={thStyle}>
                <HelpTip module="bookings" tab="page-access" tipKey="page">Page</HelpTip>
              </SortHeader>
              {roles.map(role => (
                <SortHeader key={role} table={table} column={`role:${role}`} label={role} style={thStyle}>
                  <HelpTip module="bookings" tab="page-access" tipKey="role">{role}</HelpTip>
                </SortHeader>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map(page => (
              <tr key={page.key}>
                <td style={tdStyle}>{page.label}</td>
                {roles.map(role => (
                  <td key={role} style={tdStyle}>
                    <input type="checkbox" checked={(access[page.key] || []).includes(role)} disabled={!canSave} onChange={() => toggleRole(page.key, role)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canSave && (
        <div>
          <button style={saveButtonStyle} onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>{' '}
          <HelpIcon module="bookings" page="page-access" anchor="set-access" />
          {saved && <span style={savedChipStyle}>Saved</span>}
        </div>
      )}
    </div>
  );
}
export default PageAccessTab;
