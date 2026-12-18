// Calendar arithmetic, with no React in it. Positions are wall-clock minutes of
// the browser's day, so a clock change does not shift the grid.
export const DAY_MINUTES = 1440;
export const STEP_MINUTES = 15;
export const CLICK_MINUTES = 60;

export const atMinute = (day, minute) =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minute);

export const addDays = (day, count) =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate() + count);

// Weeks start on Monday.
export const startOfWeek = day => addDays(day, -((day.getDay() + 6) % 7));

// "2026-12-17" (a stored value) as local midnight; null when it is not a date.
export function parseDay(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
}

export const snapDown = minute => Math.floor(minute / STEP_MINUTES) * STEP_MINUTES;

// The part of a booking that falls on `day`, in minutes, or null.
export function segmentOn(booking, day) {
  const start = new Date(booking.startsAt);
  const end = new Date(booking.endsAt);
  const next = addDays(day, 1);
  if (end <= day || start >= next) return null;
  const minutes = date => date.getHours() * 60 + date.getMinutes();
  return {
    from: start <= day ? 0 : minutes(start),
    to: end >= next ? DAY_MINUTES : minutes(end)
  };
}

// The times chosen by pressing at one minute and releasing at another. A press
// and release in the same place is a click: one hour.
export function selection(day, from, to) {
  const first = snapDown(Math.min(from, to));
  const last = snapDown(Math.max(from, to));
  const end = last > first ? last + STEP_MINUTES : first + CLICK_MINUTES;
  return { start: atMinute(day, first), end: atMinute(day, Math.min(end, DAY_MINUTES)) };
}

// Where a dragged booking lands: the point grabbed stays under the pointer and
// the length is unchanged.
export function moved(booking, day, minute, grabbed) {
  const length = new Date(booking.endsAt) - new Date(booking.startsAt);
  const raw = atMinute(day, Math.round(minute - grabbed));
  const start = new Date(raw.getTime());
  start.setMinutes(Math.round(raw.getMinutes() / STEP_MINUTES) * STEP_MINUTES, 0, 0);
  return { start, end: new Date(start.getTime() + length) };
}

// Columns of the "My bookings" tables. Raw values: core's sorter does the rest.
export const bookingColumns = {
  equipment: booking => booking.equipmentName,
  start: { value: booking => booking.startsAt, type: 'date' },
  end: { value: booking => booking.endsAt, type: 'date' },
  note: booking => booking.note,
  project: booking => booking.projectLabel
};

// Columns of the staff table of bookings that an unavailable period covers.
export const affectedColumns = {
  equipment: booking => booking.equipmentName,
  person: booking => booking.userName,
  start: { value: booking => booking.startsAt, type: 'date' },
  end: { value: booking => booking.endsAt, type: 'date' },
  note: booking => booking.note
};

export const comingAndPast = (bookings, now) => ({
  coming: bookings.filter(b => new Date(b.endsAt) > now),
  past: bookings.filter(b => new Date(b.endsAt) <= now)
});

export const errorText = err =>
  (err.response && err.response.data && err.response.data.error) || err.message;
