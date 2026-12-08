// Example route file - delete/replace once this module has its own real routes.
// Everything this module needs from core comes through coreApi (passed into
// register() in ../index.js and down to here) - never via a relative require
// into an mff-core checkout. See docs/MFF-Core_module-core-api.md for the full contract.
const express = require('express');

module.exports = function buildRouter(coreApi) {
  const router = express.Router();

  // Who may open a page is decided on core's Access page only. The keys are the
  // "pages" declared in module.manifest.json.
  const overviewPage = coreApi.requirePage('overview');

  // GET /api/bookings/things - the caller's own rows
  router.get('/things', coreApi.authenticateToken, overviewPage, async (req, res) => {
    let conn;
    try {
      conn = await coreApi.pool.getConnection();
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

  // POST /api/bookings/things - writing is further limited within the page
  router.post('/things', coreApi.authenticateToken, overviewPage, coreApi.checkRole(['developer', 'administrator']), async (req, res) => {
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
