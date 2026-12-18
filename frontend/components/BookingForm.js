// Making or changing one booking, in core's Dialog over the page. `draft` is kept
// in page state by Dashboard.js, so a half-filled form survives leaving the page.
import React, { useState } from 'react';

function BookingForm({ coreApi, draft, equipment, isManager, saving, error, onChange, onSave, onCancelBooking, onClose }) {
  const { ui } = coreApi;
  const { Dialog, DateTimeInput, ProjectPicker, UserPicker, HelpTip, HelpIcon } = ui;
  const projects = coreApi.useProjectStatus();
  // Text in a date box that is not a date must not be saved as nothing.
  const [bad, setBad] = useState({});

  const bookable = equipment.filter(item => item.bookingNeeded);
  const set = changes => onChange({ ...draft, ...changes });
  const setDate = field => (value, info) => {
    setBad(current => ({ ...current, [field]: value === '' && Boolean(info.text.trim()) }));
    set({ [field]: value });
  };
  // A booking already started keeps its equipment and start; only managers can
  // still move or cancel it.
  const started = draft.id && draft.canMove === false;
  const ready = draft.equipmentKey && draft.start && draft.end && !bad.start && !bad.end;

  const actions = (
    <>
      <HelpIcon module="bookings" page="calendar" anchor="book" />
      {draft.id && !started && <button type="button" className="mff-btn mff-btn-danger" onClick={onCancelBooking} disabled={saving}>Cancel booking</button>}
      <button type="button" className="mff-btn" onClick={onClose}>Cancel</button>
      <button type="button" className="mff-btn mff-btn-primary" disabled={!ready || saving} onClick={onSave}>{draft.id ? 'Save' : 'Book'}</button>
    </>
  );

  return (
    <Dialog title={draft.id ? 'Change booking' : 'New booking'} onClose={onClose} actions={actions}>
      <form className="mff-form-grid" onSubmit={event => { event.preventDefault(); if (ready && !saving) onSave(); }}>
        <label className="mff-field">
          <span className="mff-label">Equipment</span>
          <select className="mff-input" value={draft.equipmentKey} disabled={started} onChange={event => set({ equipmentKey: event.target.value })}>
            {bookable.map(item => <option key={item.key} value={item.key}>{item.name}</option>)}
          </select>
        </label>
        <label className="mff-field">
          <span className="mff-label">Start</span>
          <DateTimeInput value={draft.start} disabled={started} onChange={setDate('start')} />
        </label>
        <label className="mff-field">
          <span className="mff-label">End</span>
          <DateTimeInput value={draft.end} onChange={setDate('end')} />
        </label>
        <label className="mff-field">
          <span className="mff-label"><HelpTip module="bookings" tab="calendar" tipKey="note">Note (optional)</HelpTip></span>
          <input className="mff-input" type="text" maxLength={500} value={draft.note} onChange={event => set({ note: event.target.value })} />
        </label>
        {projects.available && (
          <div className="mff-field">
            <span className="mff-label"><HelpTip module="bookings" tab="calendar" tipKey="project">Project (optional)</HelpTip></span>
            <ProjectPicker mode="single" requireWrite value={draft.projectId} onChange={id => set({ projectId: id || null })} />
          </div>
        )}
        {isManager && !draft.id && (
          <div className="mff-field">
            <span className="mff-label"><HelpTip module="bookings" tab="calendar" tipKey="booked_for">Booked for (empty: yourself)</HelpTip></span>
            <UserPicker mode="single" includeNoLogin value={draft.userId} onChange={id => set({ userId: id || null })} />
          </div>
        )}
        {draft.id && draft.userName && <p>Booked for {draft.userName}</p>}
        {error && <p className="mff-error">{error}</p>}
      </form>
    </Dialog>
  );
}

export default BookingForm;
