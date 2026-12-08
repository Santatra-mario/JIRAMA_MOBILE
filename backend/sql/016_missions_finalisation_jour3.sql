-- JIRAMA : mémorisation de la date réelle de finalisation (Jour 3).
-- Migration additive et idempotente : aucune donnée existante n'est supprimée.
BEGIN;

ALTER TABLE public.missions_controle
  ADD COLUMN IF NOT EXISTS date_finalisation_reelle date;

CREATE INDEX IF NOT EXISTS idx_missions_agent_echeance_finalisation
  ON public.missions_controle (agent_id, date_limite, date_finalisation_reelle)
  WHERE statut <> 'ANNULEE';

COMMIT;
