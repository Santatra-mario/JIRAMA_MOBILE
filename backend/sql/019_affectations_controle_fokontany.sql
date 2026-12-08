-- 019 — Fokontany réellement affecté dans la préparation du planning
--
-- Le Responsable n'affecte plus un « quartier » d'adresse : la localisation
-- d'affectation est le fokontany enregistré par l'Administrateur sur la fiche
-- de l'abonné. La colonne `quartier` de `affectations_controle` reste utilisée
-- (contrainte d'unicité et compatibilité des lecteurs existants) et reçoit le
-- même libellé ; `fokontany` conserve explicitement la provenance.
--
-- Migration strictement additive : aucune colonne, aucune contrainte et aucune
-- affectation existante n'est supprimée ou modifiée. Les anciennes lignes
-- gardent `fokontany = NULL` : leur ancienne valeur de quartier n'est jamais
-- réinterprétée comme un fokontany.

ALTER TABLE affectations_controle
  ADD COLUMN IF NOT EXISTS fokontany VARCHAR(160);

CREATE INDEX IF NOT EXISTS idx_affectations_controle_fokontany
  ON affectations_controle (fokontany);
