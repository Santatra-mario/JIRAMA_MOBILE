/* =========================================================
   RETOUR ARRIÈRE DE LA MIGRATION 017
   ---------------------------------------------------------
   Supprime uniquement les colonnes ajoutées et les tables du
   référentiel. Les abonnés, leurs adresses texte et toutes les
   autres tables restent intacts.
========================================================= */

BEGIN;

ALTER TABLE abonnes
  DROP COLUMN IF EXISTS fokontany_id,
  DROP COLUMN IF EXISTS commune_id,
  DROP COLUMN IF EXISTS district_id,
  DROP COLUMN IF EXISTS region_id;

DROP TABLE IF EXISTS fokontany;
DROP TABLE IF EXISTS communes;
DROP TABLE IF EXISTS districts;
DROP TABLE IF EXISTS regions;

COMMIT;
