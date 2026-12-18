// Bookings. Who may open the page is decided on core's Access page (requirePage);
// which equipment a person may book is decided by core's equipment groups.
const express = require('express');
const equipmentFor = require('../equipment');

const PAGE = 'calendar';
const NOTE_MAX = 500;
const REASONS = ['Maintenance', 'Training', 'Malfunctioning', 'Calibration', 'Repair', 'Other'];
const EQUIPMENT_KEY = /^[a-z]+:\d+$/;
const RANGE_MAX_DAYS = 62;
const DEADLOCK = 1213;
const STEP_MS = 15 * 60000;
const ISO_MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

// Times are stored in UTC and go out with their Z.
const COLUMNS = `id, kind, reason, equipment_key, equipment_name, user_id, user_name, note, project_id,
  DATE_FORMAT(starts_at, '%Y-%m-%dT%H:%i:00Z') AS starts_at,
  DATE_FORMAT(ends_at, '%Y-%m-%dT%H:%i:00Z') AS ends_at`;

// An answer for the person, as opposed to a fault.
class Refusal extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// A moment sent by the browser, to the minute. Returns null when it is not one.
function parseMoment(value) {
  if (typeof value !== 'string' || !ISO_MOMENT.test(value)) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  if (date.getUTCFullYear() < 2000 || date.getUTCFullYear() > 2100) return null;
  date.setUTCSeconds(0, 0);
  return date;
}

const toSql = date => date.toISOString().slice(0, 19).replace('T', ' ');

// People cannot book in the past. The quarter hour now running can still be
// booked, as the calendar counts in quarters.
const thisQuarter = () => new Date(Math.floor(Date.now() / STEP_MS) * STEP_MS);

// What someone other than a manager may do to a booking they already have.
function checkChange(row, booking) {
  const startsAt = new Date(row.starts_at);
  if (new Date(row.ends_at) <= new Date()) throw new Refusal(400, 'This booking is over and can no longer be changed');
  if (startsAt > new Date()) {
    if (booking.startsAt < thisQuarter()) throw new Refusal(400, 'You cannot move a booking into the past');
    return;
  }
  // Running: it can be ended early (or later), nothing that has passed changes.
  if (booking.equipmentKey !== row.equipment_key || booking.startsAt.getTime() !== startsAt.getTime()) {
    throw new Refusal(400, 'This booking has started: only its end can change');
  }
  if (booking.endsAt < thisQuarter()) throw new Refusal(400, 'The end cannot be in the past');
}

function positiveId(value) {
  if (value === undefined || value === null || value === '') return null;
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new Refusal(400, 'Not a valid id');
  return id;
}

function readBooking(body) {
  const { equipmentKey, start, end, note, projectId } = body || {};
  if (typeof equipmentKey !== 'string' || !equipmentKey || equipmentKey.length > 64) {
    throw new Refusal(400, 'Choose the equipment');
  }
  const startsAt = parseMoment(start);
  const endsAt = parseMoment(end);
  if (!startsAt || !endsAt) throw new Refusal(400, 'Give a start and an end');
  if (endsAt <= startsAt) throw new Refusal(400, 'The end must be after the start');
  if (note !== undefined && note !== null && (typeof note !== 'string' || note.length > NOTE_MAX)) {
    throw new Refusal(400, `The note can be at most ${NOTE_MAX} characters`);
  }
  return { equipmentKey, startsAt, endsAt, note: (note || '').trim() || null, projectId: positiveId(projectId) };
}

// A period of unavailability sent by Lab.
function readPeriod(body) {
  const { equipmentKey, equipmentName, start, end, reason, note } = body || {};
  if (typeof equipmentKey !== 'string' || !EQUIPMENT_KEY.test(equipmentKey) || equipmentKey.length > 64) {
    throw new Refusal(400, 'Give the equipment');
  }
  const startsAt = parseMoment(start);
  const endsAt = parseMoment(end);
  if (!startsAt || !endsAt) throw new Refusal(400, 'Give a start and an end');
  if (endsAt <= startsAt) throw new Refusal(400, 'The end must be after the start');
  if (!REASONS.includes(reason)) throw new Refusal(400, `Choose a reason: ${REASONS.join(', ')}`);
  if (note !== undefined && note !== null && (typeof note !== 'string' || note.length > NOTE_MAX)) {
    throw new Refusal(400, `The note can be at most ${NOTE_MAX} characters`);
  }
  const text = (note || '').trim() || null;
  if (reason === 'Other' && !text) throw new Refusal(400, 'Other needs a note');
  const given = typeof equipmentName === 'string' ? equipmentName.trim().slice(0, 255) : '';
  return { equipmentKey, equipmentName: given, startsAt, endsAt, reason, note: text };
}

const fullName = user => `${[user.first_name, user.last_name].filter(Boolean).join(' ')} (${user.username})`.trim();

module.exports = function buildRouter(coreApi) {
  const router = express.Router();
  const page = coreApi.requirePage(PAGE);

  // The equipment to book, or a Refusal saying why this person cannot.
  function bookable(source, key) {
    const item = source.equipment.find(e => e.key === key);
    if (!item) throw new Refusal(403, 'You cannot use this equipment');
    if (!item.bookingNeeded) throw new Refusal(400, 'No booking is needed for this equipment');
    return item;
  }

  async function checkProject(user, projectId) {
    const projects = coreApi.projects;
    if (!projects.available()) throw new Refusal(400, 'Projects are not available');
    const answer = await projects.access(user, projectId);
    if (!answer.ok || !answer.can_write) throw new Refusal(403, 'You cannot book for this project');
    const project = answer.project;
    if (project && (project.archived || project.is_template)) {
      throw new Refusal(400, 'This project cannot take new bookings. Choose another project');
    }
  }

  // The projects this person may book for: the ones they can write to (every
  // project for an administrator or developer), as core's projects module says.
  async function writableProjects(user, isManager) {
    const scopes = isManager ? ['all'] : ['mine', 'shared'];
    const lists = await Promise.all(scopes.map(scope => coreApi.projects.list(user, { scope })));
    const found = new Map();
    for (const project of lists.flat()) {
      if (project.can_write && !project.archived && !project.is_template) {
        found.set(project.id, {
          id: project.id,
          label: [project.is_personal ? '' : project.number, project.title].filter(Boolean).join(' ')
        });
      }
    }
    return [...found.values()];
  }

  async function withConnection(work) {
    const conn = await coreApi.pool.getConnection();
    try {
      return await work(conn);
    } finally {
      conn.release();
    }
  }

  async function inTransaction(work) {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await withConnection(async conn => {
          await conn.beginTransaction();
          try {
            const result = await work(conn);
            await conn.commit();
            return result;
          } catch (err) {
            await conn.rollback().catch(() => {});
            throw err;
          }
        });
      } catch (err) {
        if (err.errno !== DEADLOCK || attempt >= 3) throw err;
      }
    }
  }

  // Two bookings never overlap on the same equipment. Everyone writing a booking
  // for one piece of equipment first takes its lock row, held until the
  // transaction ends, so the overlap check cannot be passed by two at once.
  function lockEquipment(conn, equipmentKey) {
    return conn.query(
      `INSERT INTO bookings_equipment_locks (equipment_key) VALUES (?)
       ON DUPLICATE KEY UPDATE equipment_key = VALUES(equipment_key)`,
      [equipmentKey]
    );
  }

  async function claimTime(conn, booking, ownId) {
    await lockEquipment(conn, booking.equipmentKey);
    const clashes = await conn.query(
      `SELECT kind FROM bookings_bookings
       WHERE equipment_key = ? AND cancelled_at IS NULL AND starts_at < ? AND ends_at > ? AND id <> ?
       ORDER BY kind DESC
       LIMIT 1`,
      [booking.equipmentKey, toSql(booking.endsAt), toSql(booking.startsAt), ownId]
    );
    if (clashes.length) {
      throw new Refusal(409, clashes[0].kind === 'unavailable'
        ? 'The equipment is not available then'
        : 'That time overlaps another booking');
    }
  }

  // A live booking the caller may change: their own, or any for a manager.
  async function changeable(conn, id, user, source, lock = '') {
    const [row] = await conn.query(
      `SELECT ${COLUMNS} FROM bookings_bookings WHERE id = ? AND kind = 'booking' AND cancelled_at IS NULL ${lock}`,
      [id]
    );
    if (!row) throw new Refusal(404, 'This booking no longer exists');
    if (row.user_id !== user.id && !source.isManager) {
      throw new Refusal(403, 'You can only change your own bookings');
    }
    return row;
  }

  // The running and coming unavailable periods of some equipment.
  async function unavailablePeriods(keys) {
    if (!keys.length) return [];
    return withConnection(conn => conn.query(
      `SELECT ${COLUMNS} FROM bookings_bookings
       WHERE kind = 'unavailable' AND cancelled_at IS NULL AND ends_at > UTC_TIMESTAMP()
         AND equipment_key IN (${[...new Set(keys)].map(() => '?').join(', ')})`,
      [...new Set(keys)]
    ));
  }

  // Rows as the browser gets them. Names follow core; the copy kept on the
  // booking is for accounts that have since been deleted. The project is shown
  // only to the person the booking is for and to managers.
  async function present(rows, user, source) {
    if (!rows.length) return [];
    const users = new Map((await coreApi.listUsers()).map(u => [u.id, fullName(u)]));
    const names = new Map(source.equipment.map(e => [e.key, e.name]));
    const titles = new Map();
    const periods = await unavailablePeriods(rows.filter(row => row.kind === 'booking').map(row => row.equipment_key));
    const result = [];
    for (const row of rows) {
      if (row.kind === 'unavailable') {
        // Everyone who can see the equipment sees why it is not available.
        result.push({
          id: row.id,
          kind: row.kind,
          equipmentKey: row.equipment_key,
          equipmentName: names.get(row.equipment_key) || row.equipment_name,
          userName: 'Unavailable',
          startsAt: row.starts_at,
          endsAt: row.ends_at,
          note: [row.reason, row.note].filter(Boolean).join(': '),
          projectId: null,
          projectLabel: '',
          mine: false,
          canChange: false,
          canMove: false
        });
        continue;
      }
      const mine = row.user_id === user.id;
      const canChange = mine || source.isManager;
      const reasons = [...new Set(periods
        .filter(p => p.equipment_key === row.equipment_key
          && new Date(p.starts_at) < new Date(row.ends_at) && new Date(p.ends_at) > new Date(row.starts_at))
        .map(p => p.reason))];
      const projectId = canChange ? row.project_id : null;
      if (projectId && !titles.has(projectId)) {
        const project = await coreApi.projects.get(user, projectId);
        titles.set(projectId, project
          ? [project.is_personal ? '' : project.number, project.title].filter(Boolean).join(' ')
          : 'A project you cannot open');
      }
      // Once started, only managers can move or cancel it.
      const canMove = source.isManager || (mine && new Date(row.starts_at) > new Date());
      result.push({
        id: row.id,
        kind: row.kind,
        equipmentKey: row.equipment_key,
        equipmentName: names.get(row.equipment_key) || row.equipment_name,
        userName: users.get(row.user_id) || row.user_name,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        note: row.note || '',
        projectId,
        projectLabel: !canChange ? '' : projectId ? titles.get(projectId) : 'No project',
        clash: canChange && reasons.length ? `Equipment unavailable: ${reasons.join(', ')}` : '',
        mine,
        canChange: source.isManager || (mine && new Date(row.ends_at) > new Date()),
        canMove
      });
    }
    return result;
  }

  // Every route: signed in, allowed on the page, errors turned into answers.
  function route(method, path, handler) {
    router[method](path, coreApi.authenticateToken, page, async (req, res) => {
      try {
        const source = await equipmentFor(coreApi, req.user);
        const { status = 200, body } = await handler(req, source);
        res.status(status).json(body);
      } catch (err) {
        if (err instanceof Refusal) return res.status(err.status).json({ error: err.message });
        console.error(`[bookings] ${method.toUpperCase()} ${path} failed:`, err);
        res.status(500).json({ error: 'Something went wrong' });
      }
    });
  }

  route('get', '/equipment', async (req, source) => ({ body: source }));

  route('get', '/projects', async (req, source) => ({ body: await writableProjects(req.user, source.isManager) }));

  // Everyone's bookings between two moments, on the equipment the caller may use.
  route('get', '/bookings', async (req, source) => {
    const from = parseMoment(req.query.from);
    const to = parseMoment(req.query.to);
    if (!from || !to || to <= from || to - from > RANGE_MAX_DAYS * 86400000) {
      throw new Refusal(400, 'Give a period to show');
    }
    const keys = source.equipment.map(e => e.key);
    if (!keys.length) return { body: [] };
    const rows = await withConnection(conn => conn.query(
      `SELECT ${COLUMNS} FROM bookings_bookings
       WHERE cancelled_at IS NULL AND starts_at < ? AND ends_at > ?
         AND equipment_key IN (${keys.map(() => '?').join(', ')})
       ORDER BY bookings_bookings.starts_at`,
      [toSql(to), toSql(from), ...keys]
    ));
    return { body: await present(rows, req.user, source) };
  });

  route('get', '/bookings/mine', async (req, source) => {
    const projectId = positiveId(req.query.projectId);
    const rows = await withConnection(conn => conn.query(
      `SELECT ${COLUMNS} FROM bookings_bookings
       WHERE user_id = ? AND kind = 'booking' AND cancelled_at IS NULL${projectId ? ' AND project_id = ?' : ''}
       ORDER BY bookings_bookings.starts_at`,
      projectId ? [req.user.id, projectId] : [req.user.id]
    ));
    return { body: await present(rows, req.user, source) };
  });

  route('post', '/bookings', async (req, source) => {
    const booking = readBooking(req.body);
    const item = bookable(source, booking.equipmentKey);
    const userId = positiveId(req.body.userId) || req.user.id;
    if (userId !== req.user.id && !source.isManager) {
      throw new Refusal(403, 'Only an administrator can book for someone else');
    }
    if (!source.isManager && booking.startsAt < thisQuarter()) {
      throw new Refusal(400, 'You cannot book a time in the past');
    }
    const person = (await coreApi.listUsers()).find(u => u.id === userId);
    if (!person || person.status === 'inactive' || person.registration_pending) {
      throw new Refusal(400, 'That person cannot be booked for');
    }
    if (!booking.projectId) throw new Refusal(400, 'Choose a project for this booking');
    await checkProject(req.user, booking.projectId);

    const id = await inTransaction(async conn => {
      await claimTime(conn, booking, 0);
      const result = await conn.query(
        `INSERT INTO bookings_bookings
           (equipment_key, equipment_name, user_id, user_name, created_by, starts_at, ends_at, note, project_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [item.key, item.name, userId, fullName(person), req.user.id,
          toSql(booking.startsAt), toSql(booking.endsAt), booking.note, booking.projectId]
      );
      return result.insertId;
    });
    return { status: 201, body: { id } };
  });

  // Move or edit. Who the booking is for does not change.
  route('put', '/bookings/:id', async (req, source) => {
    const id = positiveId(req.params.id);
    const booking = readBooking(req.body);
    const item = bookable(source, booking.equipmentKey);
    const current = await withConnection(conn => changeable(conn, id, req.user, source));
    // A booking made before projects were required may stay without one.
    if (!booking.projectId && current.project_id) throw new Refusal(400, 'Choose a project for this booking');
    if (booking.projectId && booking.projectId !== current.project_id) {
      await checkProject(req.user, booking.projectId);
    }

    await inTransaction(async conn => {
      await claimTime(conn, booking, id);
      // Read again, locked: it may have been cancelled meanwhile.
      const row = await changeable(conn, id, req.user, source, 'FOR UPDATE');
      if (!source.isManager) checkChange(row, booking);
      await conn.query(
        `UPDATE bookings_bookings
         SET equipment_key = ?, equipment_name = ?, starts_at = ?, ends_at = ?, note = ?, project_id = ?
         WHERE id = ?`,
        [item.key, item.name, toSql(booking.startsAt), toSql(booking.endsAt), booking.note, booking.projectId, id]
      );
    });
    return { body: { id } };
  });

  // Cancelling keeps the row, so nothing is permanently deleted.
  route('delete', '/bookings/:id', async (req, source) => {
    const id = positiveId(req.params.id);
    await withConnection(async conn => {
      const row = await changeable(conn, id, req.user, source);
      if (!source.isManager && new Date(row.starts_at) <= new Date()) {
        throw new Refusal(400, 'This booking has started and can no longer be cancelled');
      }
      await conn.query(
        `UPDATE bookings_bookings SET cancelled_at = UTC_TIMESTAMP(), cancelled_by = ?
         WHERE id = ? AND cancelled_at IS NULL`,
        [req.user.id, id]
      );
    });
    return { body: { id } };
  });

  // ---- Unavailable periods, made from Lab's equipment card ----
  // Lab has already checked that the person may change equipment, and reaches
  // these routes through coreApi.callModule (req.delegatedFrom). Anyone else
  // must be an administrator or developer.
  const fromLabOrAdministrator = (req, res, next) => (
    req.delegatedFrom === 'lab' || coreApi.isAdministrator(req.user)
      ? next()
      : res.status(403).json({ error: 'You are not allowed to do this' })
  );

  function external(method, path, handler) {
    router[method](path, coreApi.authenticateToken, fromLabOrAdministrator, async (req, res) => {
      try {
        const { status = 200, body } = await handler(req);
        res.status(status).json(body);
      } catch (err) {
        if (err instanceof Refusal) return res.status(err.status).json({ error: err.message });
        console.error(`[bookings] ${method.toUpperCase()} ${path} failed:`, err);
        res.status(500).json({ error: 'Something went wrong' });
      }
    });
  }

  // The name core knows the equipment by, else the one Lab sent.
  async function equipmentName(key, given) {
    try {
      const group = (await coreApi.equipment.groups()).find(g => g.key === key);
      if (group && (group.equipmentName || group.name)) return group.equipmentName || group.name;
    } catch (err) {
      console.error('[bookings] equipment groups unavailable:', err.message);
    }
    return given || key;
  }

  // Make equipment unavailable for a period, whether or not it needs booking.
  // Bookings already in the period stay; they come back in `affected`, with the
  // names of the people, so Lab can say so.
  external('post', '/external/unavailable', async req => {
    const period = readPeriod(req.body);
    const name = await equipmentName(period.equipmentKey, period.equipmentName);
    const users = await coreApi.listUsers();
    const staff = users.find(u => u.id === req.user.id);
    const staffName = staff ? fullName(staff) : String(req.user.username || req.user.id);

    const { id, covered } = await inTransaction(async conn => {
      await lockEquipment(conn, period.equipmentKey);
      const result = await conn.query(
        `INSERT INTO bookings_bookings
           (kind, reason, equipment_key, equipment_name, user_id, user_name, created_by, starts_at, ends_at, note)
         VALUES ('unavailable', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [period.reason, period.equipmentKey, name, req.user.id, staffName, req.user.id,
          toSql(period.startsAt), toSql(period.endsAt), period.note]
      );
      const rows = await conn.query(
        `SELECT ${COLUMNS} FROM bookings_bookings
         WHERE kind = 'booking' AND cancelled_at IS NULL AND equipment_key = ? AND starts_at < ? AND ends_at > ?
         ORDER BY bookings_bookings.starts_at`,
        [period.equipmentKey, toSql(period.endsAt), toSql(period.startsAt)]
      );
      return { id: result.insertId, covered: rows };
    });

    const names = new Map(users.map(u => [u.id, fullName(u)]));
    const affected = covered.map(row => ({
      id: row.id,
      userName: names.get(row.user_id) || row.user_name,
      startsAt: row.starts_at,
      endsAt: row.ends_at
    }));
    return { status: 201, body: { id, affected } };
  });

  // The periods of one piece of equipment that are running or still to come.
  external('get', '/external/unavailable', async req => {
    const key = req.query.equipmentKey;
    if (typeof key !== 'string' || !EQUIPMENT_KEY.test(key)) throw new Refusal(400, 'Give the equipment');
    const rows = await withConnection(conn => conn.query(
      `SELECT ${COLUMNS} FROM bookings_bookings
       WHERE kind = 'unavailable' AND cancelled_at IS NULL AND equipment_key = ? AND ends_at > UTC_TIMESTAMP()
       ORDER BY bookings_bookings.starts_at`,
      [key]
    ));
    return {
      body: rows.map(row => ({
        id: row.id,
        equipmentKey: row.equipment_key,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        reason: row.reason,
        note: row.note || '',
        madeBy: row.user_name
      }))
    };
  });

  // Cancelling keeps the row.
  external('delete', '/external/unavailable/:id', async req => {
    const id = positiveId(req.params.id);
    const result = await withConnection(conn => conn.query(
      `UPDATE bookings_bookings SET cancelled_at = UTC_TIMESTAMP(), cancelled_by = ?
       WHERE id = ? AND kind = 'unavailable' AND cancelled_at IS NULL`,
      [req.user.id, id]
    ));
    if (!result.affectedRows) throw new Refusal(404, 'This period no longer exists');
    return { body: { id } };
  });

  return router;
};
