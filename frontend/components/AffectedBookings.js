// For staff: coming and running bookings that an unavailable period now covers.
// They are not deleted; staff talk to the people and cancel them.
import React, { useEffect, useState } from 'react';
import { affectedColumns, errorText } from '../calendar';
import styles from '../styles/Bookings.module.css';

const HEADINGS = [
  ['equipment', 'Equipment'],
  ['person', 'Booked for'],
  ['start', 'Start'],
  ['end', 'End'],
  ['note', 'Note']
];

function AffectedBookings({ coreApi, version, onOpen }) {
  const { api, useSortedRows, dates, ui } = coreApi;
  const { SortHeader, HelpIcon } = ui;
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/bookings/bookings/affected')
      .then(res => { setBookings(res.data); setError(''); })
      .catch(err => setError(errorText(err)));
  }, [api, version]);

  const table = useSortedRows(bookings || [], affectedColumns,
    { rememberAs: 'bookings.affected', defaultSort: { column: 'start', direction: 'asc' } });

  if (error) return <p className={styles.error}>{error}</p>;
  if (bookings === null) return <p className={styles.empty}>Loading...</p>;

  return (
    <div>
      <h3 className={styles.heading}>Bookings in an unavailable period <HelpIcon module="bookings" page="affected" /></h3>
      {bookings.length === 0 ? <p className={styles.empty}>No booking is covered by an unavailable period.</p> : (
        <table className={styles.table}>
          <thead>
            <tr>
              {HEADINGS.map(([column, label]) => (
                <SortHeader key={column} table={table} column={column} label={label}>{label}</SortHeader>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {table.rows.map(booking => (
              <tr key={booking.id}>
                <td>{booking.equipmentName}</td>
                <td>{booking.userName}</td>
                <td>{dates.formatDateTime(booking.startsAt)}</td>
                <td>{dates.formatDateTime(booking.endsAt)}</td>
                <td>{booking.note}</td>
                <td><button type="button" onClick={() => onOpen(booking)}>Change</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default AffectedBookings;
