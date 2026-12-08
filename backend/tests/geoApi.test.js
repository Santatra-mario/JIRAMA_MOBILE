/* =========================================================
   TEST D’INTÉGRATION — RÉFÉRENTIEL GÉOGRAPHIQUE
   ---------------------------------------------------------
   Prérequis :
     npm run migrate:geo
     npm run seed:geo
     serveur backend démarré sur le port 5000

   Exécution :
     node tests/geoApi.test.js
========================================================= */

require('dotenv').config();

const jwt = require('jsonwebtoken');
const { Pool } = require('pg');

const BASE = process.env.TEST_API_URL || 'http://localhost:5000';

let echecs = 0;

function verifier(nom, condition, detail = '') {
  console.log(`${condition ? 'PASS' : 'FAIL'} | ${nom}${detail ? ` | ${detail}` : ''}`);
  if (!condition) echecs += 1;
}

async function attendreServeur() {
  for (let i = 0; i < 20; i += 1) {
    try {
      const reponse = await fetch(`${BASE}/api/health`);
      if (reponse.ok) return;
    } catch (_) {
      // le serveur démarre encore
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('Le serveur backend ne répond pas sur ' + BASE);
}

async function main() {
  const pool = new Pool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  const admin = await pool.query(
    `SELECT id FROM users
     WHERE UPPER(TRIM(role)) = 'ADMINISTRATEUR'
       AND LOWER(TRIM(statut)) = 'actif'
     ORDER BY id LIMIT 1`
  );

  if (admin.rows.length === 0) {
    throw new Error('Aucun administrateur actif : impossible de tester les routes protégées.');
  }

  const token = jwt.sign(
    { id: admin.rows[0].id, role: 'ADMINISTRATEUR' },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );

  const existants = await pool.query('SELECT id, fokontany FROM abonnes ORDER BY id');

  async function appel(method, path, body, avecToken = true) {
    const headers = { 'Content-Type': 'application/json' };
    if (avecToken) headers.Authorization = `Bearer ${token}`;
    const reponse = await fetch(BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let data = null;
    try {
      data = await reponse.json();
    } catch (_) {
      // réponse sans JSON
    }
    return { status: reponse.status, data };
  }

  await attendreServeur();

  const sansToken = await appel('GET', '/api/regions', undefined, false);
  verifier('Routes géographiques protégées sans token', sansToken.status === 401, `HTTP ${sansToken.status}`);

  const regions = await appel('GET', '/api/regions');
  verifier(
    'GET /api/regions renvoie la région',
    regions.status === 200 && regions.data.regions?.length === 1,
    `HTTP ${regions.status}, ${regions.data.regions?.length} région(s)`
  );
  const region = regions.data.regions[0];

  const districts = await appel('GET', `/api/districts?regionId=${region.id}`);
  const listeDistricts = districts.data.districts || [];
  verifier(
    'GET /api/districts renvoie les 7 districts',
    districts.status === 200 && listeDistricts.length === 7,
    `${listeDistricts.length} district(s)`
  );
  const districtParNom = Object.fromEntries(listeDistricts.map((d) => [d.nom, d]));

  const communesA2 = await appel('GET', `/api/communes?districtId=${districtParNom['Antsirabe II'].id}`);
  const listeCommunesA2 = communesA2.data.communes || [];
  verifier(
    'Antsirabe II contient 20 communes',
    communesA2.status === 200 && listeCommunesA2.length === 20,
    `${listeCommunesA2.length} commune(s)`
  );
  const andranomanelatra = listeCommunesA2.find((c) => c.nom === 'Andranomanelatra');
  verifier('Andranomanelatra est présente', Boolean(andranomanelatra));

  const fokA2 = await appel('GET', `/api/fokontany?communeId=${andranomanelatra.id}`);
  const listeFokA2 = fokA2.data.fokontany || [];
  verifier(
    'Andranomanelatra contient 14 fokontany',
    fokA2.status === 200 && listeFokA2.length === 14,
    `${listeFokA2.length} fokontany`
  );
  verifier(
    'Tous les fokontany appartiennent à Andranomanelatra',
    listeFokA2.every((f) => f.commune_id === andranomanelatra.id && f.nom)
  );

  const communesA1 = await appel('GET', `/api/communes?districtId=${districtParNom['Antsirabe I'].id}`);
  const cuAntsirabe = (communesA1.data.communes || []).find((c) => c.nom === 'CU Antsirabe');
  const fokA1 = await appel('GET', `/api/fokontany?communeId=${cuAntsirabe.id}`);
  const listeFokA1 = fokA1.data.fokontany || [];
  verifier(
    'CU Antsirabe contient 60 fokontany',
    fokA1.status === 200 && listeFokA1.length === 60,
    `${listeFokA1.length} fokontany`
  );

  const communesBetafo = await appel('GET', `/api/communes?districtId=${districtParNom['Betafo'].id}`);
  verifier(
    'Betafo contient 18 communes',
    communesBetafo.status === 200 && (communesBetafo.data.communes || []).length === 18,
    `${(communesBetafo.data.communes || []).length} commune(s)`
  );

  const sansParametre = await appel('GET', '/api/communes');
  verifier('Paramètre districtId manquant rejeté', sansParametre.status === 400, `HTTP ${sansParametre.status}`);

  const parametreInvalide = await appel('GET', '/api/fokontany?communeId=abc');
  verifier('Paramètre communeId invalide rejeté', parametreInvalide.status === 400, `HTTP ${parametreInvalide.status}`);

  const numero = `TEST-GEO-${Date.now()}`;
  const base = {
    numero_abonne: numero,
    nom: 'Test',
    prenom: 'Géographique',
    adresse: 'Portail test',
    quartier: 'Test',
    telephone: '',
  };

  const incoherent = await appel('POST', '/api/abonnes', {
    ...base,
    region_id: region.id,
    district_id: districtParNom['Antsirabe II'].id,
    commune_id: andranomanelatra.id,
    fokontany_id: listeFokA1[0].id,
  });
  verifier(
    'Fokontany d’une autre commune rejeté',
    incoherent.status === 400 && /incohérente/i.test(incoherent.data?.message || ''),
    `HTTP ${incoherent.status} : ${incoherent.data?.message || ''}`
  );

  const mauvaisDistrict = await appel('POST', '/api/abonnes', {
    ...base,
    numero_abonne: `${numero}-2`,
    region_id: region.id,
    district_id: districtParNom['Betafo'].id,
    commune_id: andranomanelatra.id,
    fokontany_id: listeFokA2[0].id,
  });
  verifier('Commune d’un autre district rejetée', mauvaisDistrict.status === 400, `HTTP ${mauvaisDistrict.status}`);

  const sansIds = await appel('POST', '/api/abonnes', {
    ...base,
    numero_abonne: `${numero}-3`,
    region: 'Vakinankaratra',
    commune: 'Andranomanelatra',
    fokontany: 'Amberobe',
  });
  verifier(
    'Création sans identifiants géographiques rejetée',
    sansIds.status === 400,
    `HTTP ${sansIds.status} : ${sansIds.data?.message || ''}`
  );

  const creation = await appel('POST', '/api/abonnes', {
    ...base,
    region_id: region.id,
    district_id: districtParNom['Antsirabe II'].id,
    commune_id: andranomanelatra.id,
    fokontany_id: listeFokA2[0].id,
  });
  verifier(
    'Création avec localisation valide',
    creation.status === 201,
    `HTTP ${creation.status} : ${creation.data?.message || ''}`
  );
  const cree = creation.data?.abonne;

  verifier(
    'Références géographiques enregistrées',
    Boolean(cree) &&
      cree.region_id === region.id &&
      cree.district_id === districtParNom['Antsirabe II'].id &&
      cree.commune_id === andranomanelatra.id &&
      cree.fokontany_id === listeFokA2[0].id
  );
  verifier(
    'Libellés officiels enregistrés',
    cree?.region === 'Vakinankaratra' &&
      cree?.commune === 'Andranomanelatra' &&
      cree?.fokontany === listeFokA2[0].nom,
    `${cree?.region} / ${cree?.commune} / ${cree?.fokontany}`
  );

  const liste = await appel('GET', '/api/abonnes');
  const retrouve = (liste.data.abonnes || []).find((a) => a.numero_abonne === numero);
  verifier('Abonné visible dans la liste', Boolean(retrouve) && retrouve.fokontany_id === cree.fokontany_id);

  const detail = await appel('GET', `/api/abonnes/${cree.id}`);
  verifier(
    'Détail de l’abonné accessible',
    detail.status === 200 && detail.data.abonne?.commune === 'Andranomanelatra'
  );

  const maj = await appel('PUT', `/api/abonnes/${cree.id}`, {
    ...base,
    commune: 'Andranomanelatra',
    region: 'Vakinankaratra',
    fokontany: listeFokA2[1].nom,
    region_id: region.id,
    district_id: districtParNom['Antsirabe II'].id,
    commune_id: andranomanelatra.id,
    fokontany_id: listeFokA2[1].id,
  });
  verifier(
    'Modification avec un autre fokontany valide',
    maj.status === 200 && maj.data.abonne?.fokontany_id === listeFokA2[1].id,
    `HTTP ${maj.status}`
  );

  const majInvalide = await appel('PUT', `/api/abonnes/${cree.id}`, {
    ...base,
    region_id: region.id,
    district_id: districtParNom['Antsirabe II'].id,
    commune_id: andranomanelatra.id,
    fokontany_id: listeFokA1[0].id,
  });
  verifier('Modification incohérente rejetée', majInvalide.status === 400, `HTTP ${majInvalide.status}`);

  for (const existant of existants.rows) {
    const reponse = await appel('GET', `/api/abonnes/${existant.id}`);
    verifier(
      `Abonné existant ${existant.id} toujours accessible`,
      reponse.status === 200 && reponse.data.abonne?.fokontany === existant.fokontany,
      `HTTP ${reponse.status}`
    );
  }

  const suppression = await appel('DELETE', `/api/abonnes/${cree.id}`);
  verifier(
    'Suppression de l’abonné de test',
    suppression.status === 200 && suppression.data.deleted === true,
    `HTTP ${suppression.status}`
  );
  const apres = await appel('GET', `/api/abonnes/${cree.id}`);
  verifier('Abonné de test bien supprimé', apres.status === 404, `HTTP ${apres.status}`);

  const stats = await pool.query(`
    SELECT
      (SELECT COUNT(*)::int FROM regions) AS regions,
      (SELECT COUNT(*)::int FROM districts) AS districts,
      (SELECT COUNT(*)::int FROM communes) AS communes,
      (SELECT COUNT(*)::int FROM fokontany) AS fokontany
  `);
  console.log('BASE :', JSON.stringify(stats.rows[0]));
  verifier(
    'Effectifs du référentiel en base',
    stats.rows[0].regions === 1 &&
      stats.rows[0].districts === 7 &&
      stats.rows[0].communes === 90 &&
      stats.rows[0].fokontany === 998
  );

  await pool.end();

  console.log(echecs === 0 ? '\nTOUS LES TESTS PASSENT' : `\n${echecs} TEST(S) EN ÉCHEC`);
  process.exitCode = echecs === 0 ? 0 : 1;
}

main().catch((error) => {
  console.error('ERREUR TEST :', error);
  process.exit(1);
});
