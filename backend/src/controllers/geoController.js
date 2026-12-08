const pool = require('../config/db');

/* =========================================================
   RÉFÉRENTIEL GÉOGRAPHIQUE
   GET /api/regions
   GET /api/districts?regionId=...
   GET /api/communes?districtId=...
   GET /api/fokontany?communeId=...
========================================================= */

function identifiantValide(valeur) {
  const id = Number(valeur);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function erreurParametre(res, nom) {
  return res.status(400).json({
    status: 'error',
    message: `Le paramètre ${nom} doit être un identifiant entier positif.`,
  });
}

async function getRegions(req, res) {
  try {
    const result = await pool.query(
      `SELECT id, nom, code
       FROM regions
       ORDER BY nom ASC`
    );

    return res.status(200).json({
      status: 'success',
      regions: result.rows,
    });
  } catch (error) {
    console.error('Erreur récupération régions :', error);
    return res.status(500).json({
      status: 'error',
      message: 'Erreur serveur lors de la récupération des régions.',
    });
  }
}

async function getDistricts(req, res) {
  const regionId = identifiantValide(req.query.regionId);
  if (!regionId) return erreurParametre(res, 'regionId');

  try {
    const region = await pool.query('SELECT id FROM regions WHERE id = $1', [regionId]);
    if (region.rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Région introuvable.',
      });
    }

    const result = await pool.query(
      `SELECT id, region_id, nom, code
       FROM districts
       WHERE region_id = $1
       ORDER BY nom ASC`,
      [regionId]
    );

    return res.status(200).json({
      status: 'success',
      districts: result.rows,
    });
  } catch (error) {
    console.error('Erreur récupération districts :', error);
    return res.status(500).json({
      status: 'error',
      message: 'Erreur serveur lors de la récupération des districts.',
    });
  }
}

async function getCommunes(req, res) {
  const districtId = identifiantValide(req.query.districtId);
  if (!districtId) return erreurParametre(res, 'districtId');

  try {
    const district = await pool.query('SELECT id FROM districts WHERE id = $1', [districtId]);
    if (district.rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'District introuvable.',
      });
    }

    const result = await pool.query(
      `SELECT id, district_id, nom, code
       FROM communes
       WHERE district_id = $1
       ORDER BY nom ASC`,
      [districtId]
    );

    return res.status(200).json({
      status: 'success',
      communes: result.rows,
    });
  } catch (error) {
    console.error('Erreur récupération communes :', error);
    return res.status(500).json({
      status: 'error',
      message: 'Erreur serveur lors de la récupération des communes.',
    });
  }
}

async function getFokontany(req, res) {
  const communeId = identifiantValide(req.query.communeId);
  if (!communeId) return erreurParametre(res, 'communeId');

  try {
    const commune = await pool.query('SELECT id FROM communes WHERE id = $1', [communeId]);
    if (commune.rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Commune introuvable.',
      });
    }

    const result = await pool.query(
      `SELECT id, commune_id, nom
       FROM fokontany
       WHERE commune_id = $1
       ORDER BY nom ASC`,
      [communeId]
    );

    return res.status(200).json({
      status: 'success',
      fokontany: result.rows,
    });
  } catch (error) {
    console.error('Erreur récupération fokontany :', error);
    return res.status(500).json({
      status: 'error',
      message: 'Erreur serveur lors de la récupération des fokontany.',
    });
  }
}

module.exports = {
  getRegions,
  getDistricts,
  getCommunes,
  getFokontany,
};
