-- =========================================================
-- 021 — Statuts d'anomalie : ajout de TRAITEE et REFUSEE
--
-- Le code (contrôleur, pages Admin / Responsable / Agent) enregistre
-- les décisions finales de l'Administrateur avec les statuts
-- TRAITEE et REFUSEE. La contrainte d'origine n'autorisait que
-- NOUVELLE, EN_COURS, VERIFIEE et RESOLUE : tout PATCH
-- /api/anomalies/:id/statut répondait 500 (code 23514).
--
-- Cette migration aligne la contrainte sur le code. Aucune donnée
-- n'est modifiée.
-- =========================================================

ALTER TABLE anomalies
  DROP CONSTRAINT IF EXISTS anomalies_statut_check;

ALTER TABLE anomalies
  ADD CONSTRAINT anomalies_statut_check
  CHECK (
    statut IN (
      'NOUVELLE',
      'EN_COURS',
      'VERIFIEE',
      'RESOLUE',
      'TRAITEE',
      'REFUSEE'
    )
  );
