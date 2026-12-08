/* =========================================================
   IMPORT DU RÉFÉRENTIEL GÉOGRAPHIQUE
   Exécution : npm run seed:geo (après npm run migrate:geo)

   - ordre : région → districts → communes → fokontany ;
   - upsert par (parent, nom) : réexécutable sans doublon ;
   - aucun abonné n'est supprimé ;
   - rattache les abonnés existants dont les libellés
     correspondent exactement au référentiel ;
   - affiche un rapport de contrôle.
========================================================= */

const pool = require('../src/config/db');
const { REGION, DISTRICTS, META } = require('../src/data/referentielVakinankaratra');

async function upsertRegion(client, nom) {
  const result = await client.query(
    `INSERT INTO regions (nom)
     VALUES ($1)
     ON CONFLICT (nom) DO UPDATE SET nom = EXCLUDED.nom
     RETURNING id`,
    [nom]
  );
  return result.rows[0].id;
}

async function upsertDistrict(client, regionId, nom) {
  const result = await client.query(
    `INSERT INTO districts (region_id, nom)
     VALUES ($1, $2)
     ON CONFLICT (region_id, nom) DO UPDATE SET nom = EXCLUDED.nom
     RETURNING id`,
    [regionId, nom]
  );
  return result.rows[0].id;
}

async function upsertCommune(client, districtId, nom) {
  const result = await client.query(
    `INSERT INTO communes (district_id, nom)
     VALUES ($1, $2)
     ON CONFLICT (district_id, nom) DO UPDATE SET nom = EXCLUDED.nom
     RETURNING id`,
    [districtId, nom]
  );
  return result.rows[0].id;
}

async function upsertFokontany(client, communeId, nom) {
  const result = await client.query(
    `INSERT INTO fokontany (commune_id, nom)
     VALUES ($1, $2)
     ON CONFLICT (commune_id, nom) DO UPDATE SET nom = EXCLUDED.nom
     RETURNING id`,
    [communeId, nom]
  );
  return result.rows[0].id;
}

async function main() {
  const client = await pool.connect();
  let transactionOuverte = false;

  try {
    await client.query('BEGIN');
    transactionOuverte = true;

    const regionId = await upsertRegion(client, REGION);

    let nbDistricts = 0;
    let nbCommunes = 0;
    let nbFokontany = 0;

    for (const district of DISTRICTS) {
      const districtId = await upsertDistrict(client, regionId, district.nom);
      nbDistricts += 1;

      for (const commune of district.communes) {
        const communeId = await upsertCommune(client, districtId, commune.nom);
        nbCommunes += 1;

        for (const nom of commune.fokontany) {
          await upsertFokontany(client, communeId, nom);
          nbFokontany += 1;
        }
      }
    }

    /* Rattachement des abonnés existants par correspondance exacte
       des libellés. Un abonné non reconnu conserve ses textes et
       ses identifiants restent NULL : aucune donnée n'est effacée. */
    const rattachement = await client.query(`
      WITH correspondances AS (
        SELECT
          a.id,
          f.id AS fokontany_id,
          c.id AS commune_id,
          d.id AS district_id,
          r.id AS region_id
        FROM abonnes a
        INNER JOIN fokontany f
          ON LOWER(TRIM(f.nom)) = LOWER(TRIM(a.fokontany))
        INNER JOIN communes c
          ON c.id = f.commune_id
        INNER JOIN districts d
          ON d.id = c.district_id
        INNER JOIN regions r
          ON r.id = d.region_id
         AND LOWER(TRIM(r.nom)) = LOWER(TRIM(a.region))
        WHERE a.fokontany_id IS NULL
      ),
      uniques AS (
        SELECT id, fokontany_id, commune_id, district_id, region_id
        FROM (
          SELECT
            correspondances.*,
            COUNT(*) OVER (PARTITION BY id) AS nb_correspondances
          FROM correspondances
        ) comptees
        WHERE nb_correspondances = 1
      )
      UPDATE abonnes a
      SET
        fokontany_id = m.fokontany_id,
        commune_id = m.commune_id,
        district_id = m.district_id,
        region_id = m.region_id,
        updated_at = CURRENT_TIMESTAMP
      FROM uniques m
      WHERE a.id = m.id
    `);

    await client.query('COMMIT');
    transactionOuverte = false;

    const controle = await client.query(`
      SELECT
        (SELECT COUNT(*)::int FROM regions) AS regions,
        (SELECT COUNT(*)::int FROM districts) AS districts,
        (SELECT COUNT(*)::int FROM communes) AS communes,
        (SELECT COUNT(*)::int FROM fokontany) AS fokontany,
        (SELECT COUNT(*)::int FROM communes c
           LEFT JOIN districts d ON d.id = c.district_id
          WHERE d.id IS NULL) AS communes_sans_district,
        (SELECT COUNT(*)::int FROM fokontany f
           LEFT JOIN communes c ON c.id = f.commune_id
          WHERE c.id IS NULL) AS fokontany_sans_commune,
        (SELECT COUNT(*)::int FROM abonnes
          WHERE fokontany_id IS NOT NULL) AS abonnes_rattaches,
        (SELECT COUNT(*)::int FROM abonnes
          WHERE fokontany_id IS NULL) AS abonnes_non_rattaches
    `);

    const stats = controle.rows[0];

    console.log('');
    console.log('=========================================================');
    console.log('  RAPPORT D’IMPORT DU RÉFÉRENTIEL GÉOGRAPHIQUE');
    console.log('=========================================================');
    console.log(`Source                : ${META.source} (${META.pages})`);
    console.log(`Région                : ${REGION}`);
    console.log(`Districts importés    : ${nbDistricts}`);
    console.log(`Communes importées    : ${nbCommunes}`);
    console.log(`Fokontany importés    : ${nbFokontany}`);
    console.log(`Entrées source lues   : ${META.entreesFokontanyLues}`);
    console.log(`Doublons source       : ${META.doublonsSource.length}`);
    for (const doublon of META.doublonsSource) {
      console.log(`  - ${doublon.district} / ${doublon.commune} : « ${doublon.nom} »`);
    }
    console.log('');
    console.log('--- CONTRÔLES EN BASE ---');
    console.log(`Régions               : ${stats.regions} (attendu 1)`);
    console.log(`Districts             : ${stats.districts} (attendu 7)`);
    console.log(`Communes              : ${stats.communes} (attendu ${META.totalCommunes})`);
    console.log(`Fokontany             : ${stats.fokontany} (attendu ${META.totalFokontany})`);
    console.log(`Communes sans district: ${stats.communes_sans_district}`);
    console.log(`Fokontany sans commune: ${stats.fokontany_sans_commune}`);
    console.log(`Abonnés rattachés     : ${stats.abonnes_rattaches}`);
    console.log(`Abonnés non rattachés : ${stats.abonnes_non_rattaches}`);
    console.log('=========================================================');
    console.log('');
    console.log('Écarts documentés avec le tableau de contrôle :');
    for (const ecart of META.divergences) {
      console.log(
        `  - ${ecart.district} : annexe ${ecart.annexe}, tableau ${ecart.controle}`
      );
    }

    const attendus =
      stats.regions === 1 &&
      stats.districts === 7 &&
      stats.communes === META.totalCommunes &&
      stats.fokontany === META.totalFokontany &&
      stats.communes_sans_district === 0 &&
      stats.fokontany_sans_commune === 0;

    if (!attendus) {
      console.error('RAPPORT INCOMPLET : un contrôle ci-dessus ne correspond pas.');
      process.exitCode = 1;
    }
  } catch (error) {
    if (transactionOuverte) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Échec du rollback :', rollbackError.message);
      }
    }
    console.error('Échec de l’import :', error.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
