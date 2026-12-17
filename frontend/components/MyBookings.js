// The person's own bookings, coming and past.
import React, { useEffect, useState } from 'react';
import { bookingColumns, comingAndPast, errorText } from '../calendar';
import styles from '../styles/Bookings.module.css';

const HEADINGS = [
  ['equipment', 'Equipment'],
  ['start', 'Start'],
  ['end', 'End'],
  ['note', 'Note'],
  ['project', 'Project']
];

function BookingTable({ coreApi, table, actions }) {
  const { formatDateTime } = coreApi.dates;
  const { SortHeader } = coreApi.ui;

  return (
    <table className={styles.table}>
      <thead>
        <tr>
          {HEADINGS.map(([column, label]) => (
            <SortHeader key={column} table={table} column={column} label={label}>{label}</SortHeader>
          ))}
          {actions && <th />}
        </tr>
      </thead>
      <tbody>
        {table.rows.map(booking => (
          <tr key={booking.id}>
            <td>{booking.equipmentName}</td>
            <td>{formatDateTime(booking.startsAt)}</td>
            <td>{formatDateTime(booking.endsAt)}</td>
            <td>{booking.note}</td>
            <td>{booking.projectLabel}</td>
            {actions && <td>{actions(booking)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function MyBookings({ coreApi, version, canWrite, onOpen, onCancelBooking }) {
  const { api, useSortedRows, ui } = coreApi;
  const { HelpIcon } = ui;
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/bookings/bookings/mine')
      .then(res => { setBookings(res.data); setError(''); })
      .catch(err => setError(errorText(err)));
  }, [api, version]);

  const { coming, past } = comingAndPast(bookings || [], new Date());
  const comingTable = useSortedRows(coming, bookingColumns,
    { rememberAs: 'bookings.mine.coming', defaultSort: { column: 'start', direction: 'asc' } });
  const pastTable = useSortedRows(past, bookingColumns,
    { rememberAs: 'bookings.mine.past', defaultSort: { column: 'start', direction: 'desc' } });

  if (error) return <p className={styles.error}>{error}</p>;
  if (bookings === null) return <p className={styles.empty}>Loading...</p>;

  return (
    <div>
      <h3 className={styles.heading}>Coming <HelpIcon module="bookings" page="my-bookings" /></h3>
      {coming.length === 0 ? <p className={styles.empty}>No coming bookings.</p> : (
        <BookingTable
          coreApi={coreApi}
          table={comingTable}
          actions={canWrite ? booking => (
            <span className={styles.actions}>
              <button type="button" onClick={() => onOpen(booking)}>Change</button>
              {booking.canMove && <button type="button" onClick={() => onCancelBooking(booking)}>Cancel booking</button>}
            </span>
          ) : null}
        />
      )}
      <h3 className={styles.heading}>Past</h3>
      {past.length === 0 ? <p className={styles.empty}>No past bookings.</p> : <BookingTable coreApi={coreApi} table={pastTable} />}
    </div>
  );
}

export default MyBookings;
