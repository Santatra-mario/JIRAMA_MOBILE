const express = require('express');

const router = express.Router();

const {
  getAllReleves,
  getReleveById,
  createReleve,
  updateReleve,
  deleteReleve,
  getRelevesByCompteur,
} = require('../controllers/releveController');

const {
  verifyToken,
  checkRole,
} = require('../middlewares/authMiddleware');
const { getIndexFacturationMensuelle, validerIndexFacturationMensuelle, initialiserIndexFacturation } = require('../controllers/facturationIndexController');

/*
=========================================================
LECTURE
=========================================================
*/

router.get(
  '/',
  verifyToken,
  checkRole(
    'ADMINISTRATEUR',
    'AGENT',
    'RESPONSABLE'
  ),
  getAllReleves
);

router.get('/facturation', verifyToken, checkRole('ADMINISTRATEUR', 'RESPONSABLE'), getIndexFacturationMensuelle);
router.post('/facturation/initialiser', verifyToken, checkRole('RESPONSABLE'), initialiserIndexFacturation);
router.post('/facturation/valider', verifyToken, checkRole('RESPONSABLE'), validerIndexFacturationMensuelle);

/*
IMPORTANT :
Cette route doit être AVANT /:id
*/
router.get(
  '/compteur/:compteurId',
  verifyToken,
  checkRole(
    'ADMINISTRATEUR',
    'AGENT',
    'RESPONSABLE'
  ),
  getRelevesByCompteur
);

router.get(
  '/:id',
  verifyToken,
  checkRole(
    'ADMINISTRATEUR',
    'AGENT',
    'RESPONSABLE'
  ),
  getReleveById
);

/*
=========================================================
CRÉATION
=========================================================
*/

router.post(
  '/',
  verifyToken,
  checkRole(
    'AGENT',
    'RESPONSABLE'
  ),
  createReleve
);

/*
=========================================================
MODIFICATION
=========================================================
*/

router.put(
  '/:id',
  verifyToken,
  checkRole(
    'AGENT',
    'RESPONSABLE'
  ),
  updateReleve
);

/*
=========================================================
SUPPRESSION
=========================================================
*/

router.delete(
  '/:id',
  verifyToken,
  checkRole(
    'ADMINISTRATEUR'
  ),
  deleteReleve
);

module.exports = router;
