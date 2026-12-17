// Making or changing one booking. `draft` is kept in page state by Dashboard.js,
// so a half-filled form survives leaving the page.
import React, { useState } from 'react';
import styles from '../styles/Bookings.module.css';

// For a core with no project status (there is then no project to pick).
function useNoProjects() {
  return { available: false };
}

function BookingForm({ coreApi, draft, equipment, isManager, saving, error, onChange, onSave, onCancelBooking, onClose }) {
  const { ui } = coreApi;
  const { DateTimeInput, ProjectPicker, UserPicker, HelpTip, HelpIcon } = ui;
  const useProjectStatus = coreApi.useProjectStatus || useNoProjects;
  const projects = useProjectStatus();
  // Text in a date box that is not a date must not be saved as nothing.
  const [bad, setBad] = useState({});

  const bookable = equipment.filter(item => item.bookingNeeded);
  const set = changes => onChange({ ...draft, ...changes });
  const setDate = field => (value, info) => {
    setBad(current => ({ ...current, [field]: value === '' && Boolean(info && info.text.trim()) }));
    set({ [field]: value });
  };
  // A booking already started keeps its equipment and start; only managers can
  // still move or cancel it.
  const started = draft.id && draft.canMove === false;
  const ready = draft.equipmentKey && draft.start && draft.end && !bad.start && !bad.end;

  return (
    <form className={styles.form} onSubmit={event => { event.preventDefault(); if (ready) onSave(); }}>
      <label>
        Equipment
        <select value={draft.equipmentKey} disabled={started} onChange={event => set({ equipmentKey: event.target.value })}>
          {bookable.map(item => <option key={item.key} value={item.key}>{item.name}</option>)}
        </select>
      </label>
      <label>
        Start
        <DateTimeInput value={draft.start} disabled={started} onChange={setDate('start')} />
      </label>
      <label>
        End
        <DateTimeInput value={draft.end} onChange={setDate('end')} />
      </label>
      <label>
        <HelpTip module="bookings" tab="calendar" tipKey="note">Note (optional)</HelpTip>
        <input type="text" maxLength={500} value={draft.note} onChange={event => set({ note: event.target.value })} />
      </label>
      {projects.available && (
        <div>
          <HelpTip module="bookings" tab="calendar" tipKey="project">Project (optional)</HelpTip>
          <ProjectPicker mode="single" requireWrite value={draft.projectId} onChange={id => set({ projectId: id || null })} />
        </div>
      )}
      {isManager && !draft.id && (
        <div>
          <HelpTip module="bookings" tab="calendar" tipKey="booked_for">Booked for (empty: yourself)</HelpTip>
          <UserPicker mode="single" includeNoLogin value={draft.userId} onChange={id => set({ userId: id || null })} />
        </div>
      )}
      {draft.id && draft.userName && <p>Booked for {draft.userName}</p>}
      {error && <p className={styles.error}>{error}</p>}
      <div className={styles.actions}>
        <button type="submit" disabled={!ready || saving}>{draft.id ? 'Save' : 'Book'}</button>
        {draft.id && !started && <button type="button" onClick={onCancelBooking} disabled={saving}>Cancel booking</button>}
        <button type="button" onClick={onClose}>Close</button>
        <HelpIcon module="bookings" page="calendar" anchor="book" />
      </div>
    </form>
  );
}

export default BookingForm;
