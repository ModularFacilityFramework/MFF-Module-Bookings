// This module's line in core's daily report: how many bookings fall in the day.
// A count only, so it names nobody. Bookings cannot overlap, so there are no
// clashes to report.
module.exports = function dailyReport(pool) {
  return async function build({ from, to }) {
    const sql = moment => new Date(moment).toISOString().slice(0, 19).replace('T', ' ');
    const conn = await pool.getConnection();
    let count;
    try {
      const [row] = await conn.query(
        `SELECT COUNT(*) AS bookings FROM bookings_bookings
         WHERE kind = 'booking' AND cancelled_at IS NULL AND starts_at < ? AND ends_at > ?`,
        [sql(to), sql(from)]
      );
      count = Number(row.bookings);
    } finally {
      conn.release();
    }
    const sentence = count === 0 ? 'No bookings today' : `${count} booking${count === 1 ? '' : 's'} today`;
    return { light: 'ok', sentence, needs: [], figures: [], links: [] };
  };
};
