// The week view (one piece of equipment, seven days) and the day view (every
// piece of equipment the person can use, side by side).
import React, { useEffect, useState } from 'react';
import CalendarGrid from './CalendarGrid';
import { addDays, errorText, parseDay, startOfWeek } from '../calendar';
import styles from '../styles/Bookings.module.css';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function CalendarView({ coreApi, mode, equipment, version, canWrite, onCreate, onMove, onOpen }) {
  const { api, usePageState, dates, ui } = coreApi;
  const { DateInput, HelpIcon } = ui;
  const [savedDay, setSavedDay] = usePageState('bookings.calendar.day', '');
  const [savedKey, setSavedKey] = usePageState('bookings.week.equipment', '');
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState('');

  const today = new Date();
  const day = parseDay(savedDay) || new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const week = mode === 'week';
  const first = week ? startOfWeek(day) : day;
  const length = week ? 7 : 1;
  // Equipment a person no longer has falls back to the first one.
  const chosen = equipment.find(e => e.key === savedKey) || equipment[0];

  const from = first.toISOString();
  const to = addDays(first, length).toISOString();

  useEffect(() => {
    let current = true;
    api.get('/bookings/bookings', { params: { from, to } })
      .then(res => { if (current) { setBookings(res.data); setError(''); } })
      .catch(err => { if (current) setError(errorText(err)); });
    return () => { current = false; };
  }, [api, from, to, version]);

  const columns = week
    ? WEEKDAYS.map((name, index) => {
      const date = addDays(first, index);
      return { id: `${chosen.key}|${index}`, title: `${name} ${dates.formatDate(date)}`, day: date, equipment: chosen };
    })
    : equipment.map(item => ({ id: item.key, title: item.name, day: first, equipment: item }));

  const show = date => setSavedDay(dates.toIsoDate(date));
  const period = week
    ? `${dates.formatDate(first)} – ${dates.formatDate(addDays(first, 6))}`
    : `${WEEKDAYS[(first.getDay() + 6) % 7]} ${dates.formatDate(first)}`;

  return (
    <div>
      <div className={styles.toolbar}>
        {week && (
          <select value={chosen.key} onChange={event => setSavedKey(event.target.value)} aria-label="Equipment">
            {equipment.map(item => <option key={item.key} value={item.key}>{item.name}</option>)}
          </select>
        )}
        <button type="button" onClick={() => show(addDays(day, -length))}>Previous</button>
        <button type="button" onClick={() => setSavedDay('')}>Today</button>
        <button type="button" onClick={() => show(addDays(day, length))}>Next</button>
        <DateInput value={dates.toIsoDate(day)} onChange={value => { if (value) setSavedDay(value); }} aria-label="Go to date" />
        <span>{period}</span>
        <HelpIcon module="bookings" page={mode} />
      </div>
      {error && <p className={styles.error}>{error}</p>}
      {week && !chosen.bookingNeeded ? (
        <p className={styles.empty}>No booking needed</p>
      ) : (
        <CalendarGrid
          key={mode}
          coreApi={coreApi}
          columns={columns}
          bookings={bookings}
          canWrite={canWrite}
          onCreate={onCreate}
          onMove={onMove}
          onOpen={onOpen}
        />
      )}
    </div>
  );
}

export default CalendarView;
