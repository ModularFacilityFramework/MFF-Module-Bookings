// The component registered in frontend/index.js: core's project picker, the
// sub-tabs, the booking form and every change to a booking. Core shows this page only to users its Access
// page lets in.
import React, { useEffect, useState } from 'react';
import BookingForm from './BookingForm';
import CalendarView from './CalendarView';
import MyBookings from './MyBookings';
import { errorText } from '../calendar';

const TABS = [
  { key: 'week', label: 'Week' },
  { key: 'day', label: 'Day' },
  { key: 'my-bookings', label: 'My bookings' }
];

function Dashboard({ coreApi }) {
  const { api, usePageState, useModuleAccess, naturalCompare, dates } = coreApi;
  const { ProjectTabs } = coreApi.ui;
  const access = useModuleAccess('bookings');
  const canWrite = access.canWrite('calendar');
  const [tab, setTab] = usePageState('bookings.calendar.tab', 'week', TABS.map(t => t.key));
  const [draft, setDraft] = usePageState('bookings.form', null);
  // The project chosen in core's picker at the top, and whether My bookings
  // shows all of the person's projects.
  const [picked, setPicked] = useState(null);
  const [allProjects, setAllProjects] = usePageState('bookings.allProjects', true);
  // The one used last, for when no project is chosen at the top.
  const [lastProject, setLastProject] = usePageState('bookings.lastProject', null);
  const [source, setSource] = useState(null);
  // The projects this person may book for.
  const [projects, setProjects] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    Promise.all([api.get('/bookings/equipment'), api.get('/bookings/projects')])
      .then(([equipmentRes, projectsRes]) => { setSource(equipmentRes.data); setProjects(projectsRes.data); })
      .catch(err => setLoadError(errorText(err)));
  }, [api]);

  if (loadError) return <p className="mff-error">{loadError}</p>;
  if (!source || !projects) return <p className="mff-loading">Loading...</p>;

  const equipment = [...source.equipment].sort((a, b) => naturalCompare(a.name, b.name));

  // The project chosen at the top, if the person may book for it; with one
  // project that one; otherwise the one used last, if still allowed.
  function defaultProject() {
    const chosen = picked && picked.available ? picked.projectId : null;
    if (chosen && projects.some(p => p.id === chosen)) return chosen;
    if (projects.length === 1) return projects[0].id;
    return projects.some(p => p.id === lastProject) ? lastProject : null;
  }

  function open(booking) {
    setFormError('');
    setDraft({
      id: booking.id,
      userName: booking.userName,
      canMove: booking.canMove,
      equipmentKey: booking.equipmentKey,
      start: dates.toIsoDateTime(new Date(booking.startsAt)),
      end: dates.toIsoDateTime(new Date(booking.endsAt)),
      note: booking.note,
      projectId: booking.projectId || defaultProject(),
      projectLabel: booking.projectLabel
    });
  }

  function create(equipmentKey, start, end) {
    setFormError('');
    setDraft({
      equipmentKey,
      start: dates.toIsoDateTime(start),
      end: dates.toIsoDateTime(end),
      note: '',
      projectId: defaultProject(),
      userId: null
    });
  }

  // Every change goes through here: it happens on the click, and only the
  // server's refusal is reported.
  function send(request, onDone, onRefused) {
    setSaving(true);
    setNotice('');
    setFormError('');
    request
      .then(() => { onDone(); setVersion(v => v + 1); })
      .catch(err => onRefused(errorText(err)))
      .finally(() => setSaving(false));
  }

  function save() {
    const body = {
      equipmentKey: draft.equipmentKey,
      start: new Date(draft.start).toISOString(),
      end: new Date(draft.end).toISOString(),
      note: draft.note,
      projectId: draft.projectId,
      userId: draft.userId
    };
    const request = draft.id ? api.put(`/bookings/bookings/${draft.id}`, body) : api.post('/bookings/bookings', body);
    send(request, () => { setLastProject(draft.projectId); setDraft(null); }, setFormError);
  }

  function move(booking, equipmentKey, start, end) {
    const body = {
      equipmentKey,
      start: start.toISOString(),
      end: end.toISOString(),
      note: booking.note,
      projectId: booking.projectId
    };
    send(api.put(`/bookings/bookings/${booking.id}`, body), () => {
      // An open form for this booking would now hold its old times.
      setDraft(current => (current && current.id === booking.id ? null : current));
    }, setNotice);
  }

  function cancelBooking(id, onRefused) {
    send(api.delete(`/bookings/bookings/${id}`), () => {
      setDraft(current => (current && current.id === id ? null : current));
    }, onRefused);
  }

  const empty = equipment.length ? '' : 'You are not in any equipment group yet. Ask facility staff to add you to one.';

  // A saved form is dropped from view once its equipment can no longer be booked.
  const showForm = draft && canWrite && equipment.some(e => e.key === draft.equipmentKey && e.bookingNeeded);

  const myProject = !allProjects && picked && picked.available ? picked.projectId : null;

  return (
    <ProjectTabs rememberAs="bookings.main" moduleId="bookings" onChange={(id, selection) => setPicked(selection)}>
    <div>
      <div className="mff-tabs mff-subtabs" role="tablist">
        {TABS.map(t => (
          <button key={t.key} type="button" role="tab" className="mff-tab" aria-selected={t.key === tab} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'my-bookings' && picked && picked.available && (
        <label className="mff-field">
          <input type="checkbox" checked={allProjects} onChange={event => setAllProjects(event.target.checked)} /> All my projects
        </label>
      )}
      {notice && <p className="mff-error">{notice}</p>}
      {showForm && (
        <BookingForm
          coreApi={coreApi}
          draft={draft}
          equipment={equipment}
          projects={projects}
          isManager={source.isManager}
          saving={saving}
          error={formError}
          onChange={setDraft}
          onSave={save}
          onCancelBooking={() => cancelBooking(draft.id, setFormError)}
          onClose={() => setDraft(null)}
        />
      )}
      {tab === 'my-bookings' && (
        <MyBookings
          coreApi={coreApi}
          version={version}
          canWrite={canWrite}
          projectId={myProject}
          onOpen={open}
          onCancelBooking={booking => cancelBooking(booking.id, setNotice)}
        />
      )}
      {tab !== 'my-bookings' && (empty ? <p className="mff-empty">{empty}</p> : (
        <CalendarView
          coreApi={coreApi}
          mode={tab}
          equipment={equipment}
          version={version}
          canWrite={canWrite}
          onCreate={create}
          onMove={move}
          onOpen={open}
        />
      ))}
    </div>
    </ProjectTabs>
  );
}

export default Dashboard;
