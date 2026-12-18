// The hour grid of both calendar views. A column is one day on one piece of
// equipment: { id, title, day, equipment }. Drag or click empty space to book;
// drag a booking you may change to move it; click it to open it.
import React, { useEffect, useRef, useState } from 'react';
import { DAY_MINUTES, moved, segmentOn, selection } from '../calendar';
import styles from '../styles/Bookings.module.css';

const HOUR_PIXELS = 36;
const FIRST_HOUR_SHOWN = 7;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const percent = minutes => `${(minutes / DAY_MINUTES) * 100}%`;

function minuteAt(element, clientY) {
  const box = element.getBoundingClientRect();
  return Math.max(0, Math.min(DAY_MINUTES - 1, ((clientY - box.top) / box.height) * DAY_MINUTES));
}

function CalendarGrid({ coreApi, columns, bookings, canWrite, onCreate, onMove, onOpen }) {
  const { formatDateTime } = coreApi.dates;
  const scroller = useRef(null);
  const bodies = useRef({});
  const [drag, setDrag] = useState(null);

  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = FIRST_HOUR_SHOWN * HOUR_PIXELS;
  }, []);

  const takesBookings = column => canWrite && column.equipment.bookingNeeded;

  // The column under the pointer, if it can take a booking.
  function columnAt(event) {
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    const body = hit && hit.closest('[data-column]');
    const column = body && columns.find(c => c.id === body.getAttribute('data-column'));
    return column && takesBookings(column) ? column : null;
  }

  function landing(column, event) {
    return moved(drag.booking, column.day, minuteAt(bodies.current[column.id], event.clientY), drag.grabbed);
  }

  useEffect(() => {
    if (!drag) return undefined;
    function move(event) {
      if (drag.booking) {
        const column = columnAt(event);
        if (column) setDrag(d => ({ ...d, over: column.id, times: landing(column, event) }));
      } else {
        const to = minuteAt(bodies.current[drag.column.id], event.clientY);
        setDrag(d => ({ ...d, to }));
      }
    }
    function up(event) {
      setDrag(null);
      if (!drag.booking) {
        const times = selection(drag.column.day, drag.from, minuteAt(bodies.current[drag.column.id], event.clientY));
        onCreate(drag.column.equipment.key, times.start, times.end);
        return;
      }
      const column = columnAt(event);
      if (!column) return;
      const times = landing(column, event);
      const unchanged = column.equipment.key === drag.booking.equipmentKey
        && times.start.getTime() === new Date(drag.booking.startsAt).getTime();
      if (unchanged) onOpen(drag.booking);
      else onMove(drag.booking, column.equipment.key, times.start, times.end);
    }
    const cancel = () => setDrag(null);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  });

  function startNew(event, column) {
    if (event.button !== 0 || !takesBookings(column)) return;
    const minute = minuteAt(event.currentTarget, event.clientY);
    setDrag({ column, from: minute, to: minute });
  }

  function startMove(event, column, booking) {
    event.stopPropagation();
    if (event.button !== 0 || !booking.canMove || !takesBookings(column)) return;
    const pointer = minuteAt(bodies.current[column.id], event.clientY);
    const grabbedAt = new Date(column.day.getFullYear(), column.day.getMonth(), column.day.getDate(), 0, pointer);
    const grabbed = (grabbedAt - new Date(booking.startsAt)) / 60000;
    setDrag({ booking, grabbed, over: column.id, times: null });
  }

  // Bookings that cannot be dragged still open by a click.
  function click(event, column, booking) {
    if (!booking.canChange) return;
    if (event.detail === 0 || !booking.canMove || !takesBookings(column)) onOpen(booking);
  }

  function ghost(column) {
    if (!drag) return null;
    let segment = null;
    if (drag.booking) {
      if (drag.over !== column.id || !drag.times) return null;
      segment = segmentOn({ startsAt: drag.times.start, endsAt: drag.times.end }, column.day);
    } else if (drag.column.id === column.id) {
      const times = selection(column.day, drag.from, drag.to);
      segment = segmentOn({ startsAt: times.start, endsAt: times.end }, column.day);
    }
    if (!segment) return null;
    return <div className={styles.ghost} style={{ top: percent(segment.from), height: percent(segment.to - segment.from) }} />;
  }

  return (
    <div className={styles.scroller} ref={scroller}>
      <div className={styles.grid}>
        <div className={styles.gutter}>
          <div className={styles.columnHead} />
          <div style={{ height: 24 * HOUR_PIXELS }}>
            {HOURS.map(hour => (
              <div key={hour} className={styles.hour} style={{ height: HOUR_PIXELS }}>{String(hour).padStart(2, '0')}:00</div>
            ))}
          </div>
        </div>
        {columns.map(column => (
          <div key={column.id} className={styles.column}>
            <div className={styles.columnHead} title={column.title}>{column.title}</div>
            <div
              className={takesBookings(column) ? styles.body : styles.bodyReadOnly}
              style={{ height: 24 * HOUR_PIXELS, backgroundSize: `100% ${HOUR_PIXELS}px` }}
              data-column={column.id}
              ref={element => { bodies.current[column.id] = element; }}
              onPointerDown={event => startNew(event, column)}
            >
              {!column.equipment.bookingNeeded && <div className={styles.noBooking}>No booking needed</div>}
              {bookings.filter(b => b.equipmentKey === column.equipment.key).map(booking => {
                const segment = segmentOn(booking, column.day);
                if (!segment) return null;
                const when = `${formatDateTime(booking.startsAt)} – ${formatDateTime(booking.endsAt)}`;
                const place = { top: percent(segment.from), height: percent(segment.to - segment.from) };
                if (booking.kind === 'unavailable') {
                  return (
                    <div
                      key={booking.id}
                      className={styles.unavailable}
                      style={place}
                      title={[booking.userName, when, booking.note].filter(Boolean).join('\n')}
                      onPointerDown={event => event.stopPropagation()}
                    >
                      <strong>{booking.userName}</strong>
                      {booking.note && <div>{booking.note}</div>}
                    </div>
                  );
                }
                return (
                  <div
                    key={booking.id}
                    className={`${booking.mine ? styles.mine : styles.booked} ${booking.clash ? styles.clashing : ''}`}
                    style={place}
                    title={[booking.userName, booking.projectLabel, when, booking.note, booking.clash].filter(Boolean).join('\n')}
                    role={booking.canChange ? 'button' : undefined}
                    tabIndex={booking.canChange ? 0 : undefined}
                    onPointerDown={event => startMove(event, column, booking)}
                    onClick={event => click(event, column, booking)}
                    onKeyDown={event => { if (event.key === 'Enter' && booking.canChange) onOpen(booking); }}
                  >
                    <strong>{booking.userName}</strong>
                    {booking.clash && <div><strong>{booking.clash}</strong></div>}
                    {booking.projectLabel && <div>{booking.projectLabel}</div>}
                    {booking.note && <div>{booking.note}</div>}
                  </div>
                );
              })}
              {ghost(column)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default CalendarGrid;
