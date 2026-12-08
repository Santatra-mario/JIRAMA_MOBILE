/* =========================================================
   RÉFÉRENTIEL ADMINISTRATIF — RÉGION VAKINANKARATRA
   Migration additive et réversible (voir 017_..._down.sql).

   Aucune donnée d'abonné n'est supprimée ni réécrite ici.
   Les colonnes de rattachement sont nullables pour conserver
   les abonnés existants qui n'ont pas encore d'identifiants.
========================================================= */

BEGIN;

CREATE TABLE IF NOT EXISTS regions (
  id SERIAL PRIMARY KEY,
  nom VARCHAR(120) NOT NULL,
  code VARCHAR(40),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT regions_nom_unique UNIQUE (nom),
  CONSTRAINT regions_code_unique UNIQUE (code)
);

CREATE TABLE IF NOT EXISTS districts (
  id SERIAL PRIMARY KEY,
  region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  nom VARCHAR(120) NOT NULL,
  code VARCHAR(60),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT districts_region_nom_unique UNIQUE (region_id, nom),
  CONSTRAINT districts_code_unique UNIQUE (code)
);

CREATE TABLE IF NOT EXISTS communes (
  id SERIAL PRIMARY KEY,
  district_id INTEGER NOT NULL REFERENCES districts(id) ON DELETE RESTRICT,
  nom VARCHAR(120) NOT NULL,
  code VARCHAR(80),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT communes_district_nom_unique UNIQUE (district_id, nom),
  CONSTRAINT communes_code_unique UNIQUE (code)
);

CREATE TABLE IF NOT EXISTS fokontany (
  id SERIAL PRIMARY KEY,
  commune_id INTEGER NOT NULL REFERENCES communes(id) ON DELETE RESTRICT,
  nom VARCHAR(160) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fokontany_commune_nom_unique UNIQUE (commune_id, nom)
);

CREATE INDEX IF NOT EXISTS idx_districts_region
  ON districts(region_id);

CREATE INDEX IF NOT EXISTS idx_communes_district
  ON communes(district_id);

CREATE INDEX IF NOT EXISTS idx_fokontany_commune
  ON fokontany(commune_id);

ALTER TABLE abonnes
  ADD COLUMN IF NOT EXISTS region_id INTEGER REFERENCES regions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS district_id INTEGER REFERENCES districts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS commune_id INTEGER REFERENCES communes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS fokontany_id INTEGER REFERENCES fokontany(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_abonnes_region
  ON abonnes(region_id);

CREATE INDEX IF NOT EXISTS idx_abonnes_district
  ON abonnes(district_id);

CREATE INDEX IF NOT EXISTS idx_abonnes_commune
  ON abonnes(commune_id);

CREATE INDEX IF NOT EXISTS idx_abonnes_fokontany
  ON abonnes(fokontany_id);

COMMIT;
