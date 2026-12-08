/* 015 — séparation des index de facturation mensuelle et des lectures terrain */
BEGIN;
CREATE TABLE IF NOT EXISTS index_facturation_mensuelle (
 id BIGSERIAL PRIMARY KEY,
 compteur_id INTEGER NOT NULL REFERENCES compteurs(id),
 periode DATE NOT NULL,
 releve_id INTEGER NOT NULL REFERENCES releves(id),
 index_precedent NUMERIC(18,3) NOT NULL,
 date_index_precedent DATE NOT NULL,
 index_final NUMERIC(18,3) NOT NULL,
 date_index_final DATE NOT NULL,
 consommation NUMERIC(18,3) NOT NULL,
 valide_par INTEGER NOT NULL REFERENCES users(id),
 valide_le TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT uq_index_facturation_compteur_periode UNIQUE(compteur_id,periode),
 CONSTRAINT chk_index_facturation_premier_jour CHECK(EXTRACT(DAY FROM periode)=1),
 CONSTRAINT chk_index_facturation_dates CHECK(date_index_precedent <= date_index_final),
 CONSTRAINT chk_index_facturation_valeurs CHECK(index_precedent>=0 AND index_final>=index_precedent AND consommation>=0)
);
CREATE INDEX IF NOT EXISTS idx_index_facturation_periode ON index_facturation_mensuelle(periode);
CREATE INDEX IF NOT EXISTS idx_index_facturation_compteur ON index_facturation_mensuelle(compteur_id,periode DESC);
COMMENT ON TABLE index_facturation_mensuelle IS 'Index mensuel validé distinct des relevés intermédiaires terrain.';
COMMIT;
