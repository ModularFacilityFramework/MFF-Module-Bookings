// Module entry point. mff-core's auto-loader (App_backend/src/core/services/moduleLoader.js)
// requires this file and calls register(coreApi) once at startup - see docs/MFF-Core_module-core-api.md
// for the full coreApi contract. This file is the ONLY place this module talks to core.
const express = require('express');
const manifest = require('../module.manifest.json');
const createModulePool = require('./config/database');
const buildBookingRouter = require('./routes/bookingRoutes');
const dailyReport = require('./dailyReport');

module.exports = function register(coreApi) {
  const moduleApi = { ...coreApi, pool: createModulePool(coreApi) };
  const router = express.Router();
  router.use(buildBookingRouter(moduleApi));
  // Core before 0.1.379 has no daily report.
  if (coreApi.registerDailyReport) coreApi.registerDailyReport(dailyReport(moduleApi.pool), { area: 'people' });
  return {
    router,
    moduleId: manifest.id,
    label: manifest.label,
    version: manifest.version
  };
};
