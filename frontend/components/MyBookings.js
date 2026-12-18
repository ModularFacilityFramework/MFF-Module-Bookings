// The person's own bookings, coming and past.
import React, { useEffect, useState } from 'react';
import { bookingColumns, comingAndPast, errorText } from '../calendar';

const HEADINGS = [
  ['equipment', 'Equipment'],
  ['start', 'Start'],
  ['end', 'End'],
  ['note', 'Note'],
  ['project', 'Project']
];

function BookingTable({ coreApi, table, search, actions }) {
  const { formatDateTime } = coreApi.dates;
  const { SortHeader, SearchBox } = coreApi.ui;

  return (
    <div>
      <SearchBox search={search} placeholder="Search bookings" />
    <div className="mff-table-wrap">
      <table className="mff-table">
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
    </div>
    </div>
  );
}

function MyBookings({ coreApi, version, canWrite, projectId, onOpen, onCancelBooking }) {
  const { api, useSortedRows, useSearchedRows, ui } = coreApi;
  const { HelpIcon } = ui;
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/bookings/bookings/mine', { params: projectId ? { projectId } : {} })
      .then(res => { setBookings(res.data); setError(''); })
      .catch(err => setError(errorText(err)));
  }, [api, version, projectId]);

  const { coming, past } = comingAndPast(bookings || [], new Date());
  const comingSearch = useSearchedRows(coming, { rememberAs: 'bookings.mine.coming' });
  const pastSearch = useSearchedRows(past, { rememberAs: 'bookings.mine.past' });
  const comingTable = useSortedRows(comingSearch.rows, bookingColumns,
    { rememberAs: 'bookings.mine.coming', defaultSort: { column: 'start', direction: 'asc' } });
  const pastTable = useSortedRows(pastSearch.rows, bookingColumns,
    { rememberAs: 'bookings.mine.past', defaultSort: { column: 'start', direction: 'desc' } });

  if (error) return <p className="mff-error">{error}</p>;
  if (bookings === null) return <p className="mff-loading">Loading...</p>;

  return (
    <div>
      <h3>Coming <HelpIcon module="bookings" page="my-bookings" /></h3>
      {coming.length === 0 ? <p className="mff-empty">No coming bookings.</p> : (
        <BookingTable
          coreApi={coreApi}
          table={comingTable}
          search={comingSearch}
          actions={canWrite ? booking => (
            <span className="mff-toolbar">
              <button type="button" className="mff-btn mff-btn-small" onClick={() => onOpen(booking)}>Change</button>
              {booking.canMove && <button type="button" className="mff-btn mff-btn-small mff-btn-danger" onClick={() => onCancelBooking(booking)}>Cancel booking</button>}
            </span>
          ) : null}
        />
      )}
      <h3>Past</h3>
      {past.length === 0 ? <p className="mff-empty">No past bookings.</p> : <BookingTable coreApi={coreApi} table={pastTable} search={pastSearch} />}
    </div>
  );
}

export default MyBookings;
