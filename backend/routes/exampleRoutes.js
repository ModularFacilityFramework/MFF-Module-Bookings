// Example route file - delete/replace once this module has its own real routes.
// Everything this module needs from core comes through coreApi (passed into
// register() in ../index.js and down to here) - never via a relative require
// into an mff-core checkout. See docs/MFF-Core_module-core-api.md for the full contract.
const express = require('express');

// The same people the frontend shows the Overview tab to: facility staff, and
// the roles ticked for it in Page Access.
const STAFF_ROLES = ['developer', 'administrator', 'facility_manager', 'facility_staff'];

async function mayOpenOverview(conn, roles) {
  if (roles.some(role => STAFF_ROLES.includes(role))) return true;
  const rows = await conn.query('SELECT role FROM bookings_page_access WHERE page_key = ?', ['overview']);
  return rows.some(row => roles.includes(row.role));
}

module.exports = function buildRouter(coreApi) {
  const router = express.Router();

  // GET /api/bookings/things - the caller's own rows, for users who may open Overview
  router.get('/things', coreApi.authenticateToken, async (req, res) => {
    let conn;
    try {
      conn = await coreApi.pool.getConnection();
      if (!(await mayOpenOverview(conn, req.user.roles || []))) {
        return res.status(403).json({ error: 'You do not have access to this tab' });
      }
      const rows = await conn.query(
        'SELECT id, name, owner_id, created_at FROM bookings_things WHERE owner_id = ? ORDER BY created_at DESC',
        [req.user.id]
      );
      res.json(rows);
    } catch (err) {
      console.error('[bookings] Failed to fetch things:', err);
      res.status(500).json({ error: 'Failed to fetch things' });
    } finally {
      if (conn) conn.release();
    }
  });

  // POST /api/bookings/things - staff-only example (checkRole gate)
  router.post('/things', coreApi.authenticateToken, coreApi.checkRole(['developer', 'administrator']), async (req, res) => {
    const { name } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || name.length > 255) {
      return res.status(400).json({ error: 'name is required, at most 255 characters' });
    }

    let conn;
    try {
      conn = await coreApi.pool.getConnection();
      const result = await conn.query(
        'INSERT INTO bookings_things (name, owner_id) VALUES (?, ?)',
        [name, req.user.id]
      );
      // coreApi.pool is created with bigIntAsNumber/insertIdAsNumber (matching
      // core's own pool config) - result.insertId is already a plain Number.
      res.status(201).json({ id: result.insertId, name, owner_id: req.user.id });
    } catch (err) {
      console.error('[bookings] Failed to create thing:', err);
      res.status(500).json({ error: 'Failed to create thing' });
    } finally {
      if (conn) conn.release();
    }
  });

  return router;
};
