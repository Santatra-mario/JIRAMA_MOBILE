-- =========================================================
-- 020 — Un seul compteur ACTIF par abonné et par type
--
-- Règle métier : un abonné possède au plus un compteur d'eau
-- actif et un compteur d'électricité actif (deux au total).
-- Les compteurs remplacés restent en historique avec un statut
-- INACTIF / A_VERIFIER : l'index partiel ne les concerne pas.
--
-- Contrôle préalable (doit renvoyer 0 ligne) :
--   SELECT abonne_id, type, COUNT(*) FROM compteurs
--   WHERE statut = 'ACTIF' GROUP BY 1, 2 HAVING COUNT(*) > 1;
-- =========================================================

CREATE UNIQUE INDEX IF NOT EXISTS uniq_compteur_actif_par_type
  ON compteurs (abonne_id, type)
  WHERE statut = 'ACTIF';
