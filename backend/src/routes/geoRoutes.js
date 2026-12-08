const express = require('express');

const router = express.Router();

const {
  getRegions,
  getDistricts,
  getCommunes,
  getFokontany,
} = require('../controllers/geoController');

const {
  verifyToken,
  checkRole,
} = require('../middlewares/authMiddleware');

const roles = checkRole('ADMINISTRATEUR', 'AGENT', 'RESPONSABLE');

router.get('/regions', verifyToken, roles, getRegions);
router.get('/districts', verifyToken, roles, getDistricts);
router.get('/communes', verifyToken, roles, getCommunes);
router.get('/fokontany', verifyToken, roles, getFokontany);

module.exports = router;
