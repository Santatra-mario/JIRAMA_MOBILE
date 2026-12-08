/* =========================================================
   MIGRATION DU RÉFÉRENTIEL GÉOGRAPHIQUE
   Exécution : npm run migrate:geo
========================================================= */

const fs = require('fs');
const path = require('path');

const pool = require('../src/config/db');

async function main() {
  const fichier = path.join(__dirname, '..', 'sql', '017_referentiel_geo.sql');
  const sql = fs.readFileSync(fichier, 'utf8');

  console.log(`Application de ${path.basename(fichier)}…`);

  await pool.query(sql);

  const tables = await pool.query(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name IN ('regions', 'districts', 'communes', 'fokontany')
    ORDER BY table_name
  `);

  const colonnes = await pool.query(`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'abonnes'
      AND column_name IN ('region_id', 'district_id', 'commune_id', 'fokontany_id')
    ORDER BY column_name
  `);

  console.log('Tables présentes :', tables.rows.map((r) => r.table_name).join(', '));
  console.log('Colonnes abonnes :', colonnes.rows.map((r) => r.column_name).join(', '));
  console.log('Migration terminée.');
}

main()
  .catch((error) => {
    console.error('Échec de la migration :', error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
