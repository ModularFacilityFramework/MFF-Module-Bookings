// The component registered in frontend/index.js: the sub-tabs, the booking form
// and every change to a booking. Core shows this page only to users its Access
// page lets in.
import React, { useEffect, useState } from 'react';
import BookingForm from './BookingForm';
import AffectedBookings from './AffectedBookings';
import CalendarView from './CalendarView';
import MyBookings from './MyBookings';
import { errorText } from '../calendar';
import styles from '../styles/Bookings.module.css';

const TABS = [
  { key: 'week', label: 'Week' },
  { key: 'day', label: 'Day' },
  { key: 'my-bookings', label: 'My bookings' },
  { key: 'affected', label: 'Affected bookings' }
];

function Dashboard({ coreApi }) {
  const { api, usePageState, useModuleAccess, naturalCompare, dates } = coreApi;
  const access = useModuleAccess('bookings');
  const canWrite = access.canWrite ? access.canWrite('calendar') : true;
  const [tab, setTab] = usePageState('bookings.calendar.tab', 'week', TABS.map(t => t.key));
  const [draft, setDraft] = usePageState('bookings.form', null);
  const [source, setSource] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    api.get('/bookings/equipment')
      .then(res => setSource(res.data))
      .catch(err => setLoadError(errorText(err)));
  }, [api]);

  if (loadError) return <p className={styles.error}>{loadError}</p>;
  if (!source) return <p className={styles.empty}>Loading...</p>;

  const equipment = [...source.equipment].sort((a, b) => naturalCompare(a.name, b.name));
  // Staff only; a saved choice that is no longer there falls back to the week.
  const tabs = source.isManager ? TABS : TABS.filter(t => t.key !== 'affected');
  const shown = tabs.some(t => t.key === tab) ? tab : 'week';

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
      projectId: booking.projectId
    });
  }

  function create(equipmentKey, start, end) {
    setFormError('');
    setDraft({
      equipmentKey,
      start: dates.toIsoDateTime(start),
      end: dates.toIsoDateTime(end),
      note: '',
      projectId: null,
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
    send(request, () => setDraft(null), setFormError);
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

  let empty = '';
  if (!source.available) empty = 'Booking is not available yet: this version of MFF has no equipment groups.';
  else if (!equipment.length) empty = 'You are not in any equipment group yet. Ask facility staff to add you to one.';

  // A saved form is dropped from view once its equipment can no longer be booked.
  const showForm = draft && canWrite && equipment.some(e => e.key === draft.equipmentKey && e.bookingNeeded);

  return (
    <div>
      <div className={styles.tabs}>
        {tabs.map(t => (
          <button key={t.key} type="button" className={t.key === shown ? styles.activeTab : styles.tab} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      {notice && <p className={styles.error}>{notice}</p>}
      {showForm && (
        <BookingForm
          coreApi={coreApi}
          draft={draft}
          equipment={equipment}
          isManager={source.isManager}
          saving={saving}
          error={formError}
          onChange={setDraft}
          onSave={save}
          onCancelBooking={() => cancelBooking(draft.id, setFormError)}
          onClose={() => setDraft(null)}
        />
      )}
      {shown === 'affected' && <AffectedBookings coreApi={coreApi} version={version} onOpen={open} />}
      {shown === 'my-bookings' && (
        <MyBookings
          coreApi={coreApi}
          version={version}
          canWrite={canWrite}
          onOpen={open}
          onCancelBooking={booking => cancelBooking(booking.id, setNotice)}
        />
      )}
      {(shown === 'week' || shown === 'day') && (empty ? <p className={styles.empty}>{empty}</p> : (
        <CalendarView
          coreApi={coreApi}
          mode={shown}
          equipment={equipment}
          version={version}
          canWrite={canWrite}
          onCreate={create}
          onMove={move}
          onOpen={open}
        />
      ))}
    </div>
  );
}

export default Dashboard;
