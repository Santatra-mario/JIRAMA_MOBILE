import type { AgentMission } from '../types/agent';

/**
 * Utilitaires de lecture des missions de contrôle.
 *
 * Aucun statut nouveau n'est inventé : les valeurs proviennent des colonnes
 * réellement renvoyées par le backend (`statut`, `statut_jour2`, `statut_jour3`,
 * `date_visite_reelle`, `date_finalisation_reelle`, `releve_id`,
 * `resultat_visite`).
 */

export const JIRAMA_TIME_ZONE = 'Indian/Antananarivo';

/* =========================================================
   DATES
========================================================= */

export function todayIso(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: JIRAMA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const values: Record<string, string> = {};
  parts.forEach((part) => {
    values[part.type] = part.value;
  });

  return `${values.year}-${values.month}-${values.day}`;
}

function dateOnly(value?: string | null): string {
  return String(value || '').slice(0, 10);
}

export function formatDateFr(value?: string | null): string {
  const iso = dateOnly(value);
  if (!iso) return 'Date non renseignée';

  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;

  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateHeureFr(value?: string | null): string {
  if (!value) return 'Non renseignée';
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 16).replace('T', ' ');

  return date.toLocaleString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatPeriode(
  debut?: string | null,
  fin?: string | null,
): string {
  if (!debut && !fin) return 'Période à confirmer';
  if (debut && fin) return `${formatDateFr(debut)} → ${formatDateFr(fin)}`;
  return formatDateFr(debut || fin);
}

/* =========================================================
   ÉTAT DU DOSSIER
========================================================= */

export type DossierState =
  | 'A_EFFECTUER'
  | 'CONTROLE_EFFECTUE'
  | 'A_FINALISER'
  | 'FINALISE'
  | 'A_REPRENDRE';

export const DOSSIER_STATE_LABEL: Record<DossierState, string> = {
  A_EFFECTUER: 'À effectuer',
  CONTROLE_EFFECTUE: 'Contrôle effectué',
  A_FINALISER: 'À finaliser',
  FINALISE: 'Finalisé',
  A_REPRENDRE: 'À reprendre',
};

export function isJour2Effectue(mission: AgentMission): boolean {
  return Boolean(mission.date_visite_reelle) || Boolean(mission.releve_id);
}

export function isDossierFinalise(mission: AgentMission): boolean {
  return (
    Boolean(mission.date_finalisation_reelle) ||
    String(mission.statut || '').toUpperCase() === 'TERMINEE'
  );
}

export function dossierState(mission: AgentMission): DossierState {
  if (isDossierFinalise(mission)) return 'FINALISE';

  const statut = String(mission.statut || '').toUpperCase();

  if (isJour2Effectue(mission)) {
    const jour3 = String(mission.statut_jour3 || '').toUpperCase();
    return jour3 === 'A_VENIR' ? 'CONTROLE_EFFECTUE' : 'A_FINALISER';
  }

  if (statut === 'A_REPROGRAMMER') return 'A_REPRENDRE';

  return 'A_EFFECTUER';
}

export function dossierStateTone(
  state: DossierState,
): 'blue' | 'orange' | 'green' | 'red' {
  switch (state) {
    case 'FINALISE':
      return 'green';
    case 'A_FINALISER':
      return 'blue';
    case 'CONTROLE_EFFECTUE':
      return 'orange';
    case 'A_REPRENDRE':
      return 'red';
    default:
      return 'orange';
  }
}

/* =========================================================
   SITUATION DE LA MISSION
========================================================= */

export type MissionSituation = 'A_VENIR' | 'EN_COURS' | 'EFFECTUE' | 'EN_RETARD';

export function missionSituation(mission: AgentMission): MissionSituation {
  if (isJour2Effectue(mission)) return 'EFFECTUE';

  const jour2 = String(mission.statut_jour2 || '').toUpperCase();
  if (jour2 === 'EN_RETARD') return 'EN_RETARD';
  if (jour2 === 'A_VENIR') return 'A_VENIR';
  if (jour2 === 'EN_COURS') return 'EN_COURS';
  if (jour2 === 'EFFECTUE') return 'EFFECTUE';

  const statut = String(mission.statut || '').toUpperCase();
  if (statut === 'EN_COURS') return 'EN_COURS';

  const dateJour2 = dateOnly(mission.date_jour2 || mission.date_prevue);
  if (!dateJour2) return 'A_VENIR';

  const today = todayIso();
  if (dateJour2 < today) return 'EN_RETARD';
  if (dateJour2 === today) return 'EN_COURS';
  return 'A_VENIR';
}

export const MISSION_SITUATION_LABEL: Record<MissionSituation, string> = {
  A_VENIR: 'À venir',
  EN_COURS: 'En cours',
  EFFECTUE: 'Effectuée',
  EN_RETARD: 'En retard',
};

export function isDossierEnRetard(mission: AgentMission): boolean {
  if (isDossierFinalise(mission)) return false;

  const jour2 = String(mission.statut_jour2 || '').toUpperCase();
  const jour3 = String(mission.statut_jour3 || '').toUpperCase();

  return jour2 === 'EN_RETARD' || jour3 === 'EN_RETARD';
}

/* =========================================================
   FILTRES
========================================================= */

export type MissionFilterKey =
  | 'TOUTES'
  | 'A_VENIR'
  | 'A_FAIRE'
  | 'EN_COURS'
  | 'A_FINALISER'
  | 'TERMINEES'
  | 'EN_RETARD';

export const MISSION_FILTERS: Array<{ value: MissionFilterKey; label: string }> = [
  { value: 'TOUTES', label: 'Toutes' },
  { value: 'A_VENIR', label: 'À venir' },
  { value: 'A_FAIRE', label: 'À effectuer' },
  { value: 'EN_COURS', label: 'En cours' },
  { value: 'A_FINALISER', label: 'À finaliser' },
  { value: 'TERMINEES', label: 'Terminées' },
  { value: 'EN_RETARD', label: 'En retard' },
];

export function matchesMissionFilter(
  mission: AgentMission,
  filter: MissionFilterKey,
): boolean {
  if (filter === 'TOUTES') return true;

  const situation = missionSituation(mission);
  const state = dossierState(mission);

  switch (filter) {
    case 'A_VENIR':
      return situation === 'A_VENIR';
    case 'A_FAIRE':
      return state === 'A_EFFECTUER' || state === 'A_REPRENDRE';
    case 'EN_COURS':
      return situation === 'EN_COURS' && !isJour2Effectue(mission);
    case 'A_FINALISER':
      return state === 'A_FINALISER' || state === 'CONTROLE_EFFECTUE';
    case 'TERMINEES':
      return state === 'FINALISE';
    case 'EN_RETARD':
      return isDossierEnRetard(mission);
    default:
      return true;
  }
}

/* =========================================================
   PROGRESSION
========================================================= */

export function progressionPercent(done: number, total: number): number {
  if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((done / total) * 100)));
}

/* =========================================================
   REGROUPEMENTS
========================================================= */

export type QuartierGroup = {
  quartier: string;
  missions: AgentMission[];
  total: number;
  realisees: number;
  restantes: number;
  finalisees: number;
  aFinaliser: number;
  enRetard: number;
  dateControle: string | null;
  situation: MissionSituation | 'A_FINALISER' | 'TERMINEE';
  progression: number;
};

/* Localisation d'affectation : le fokontany enregistré sur la fiche de
   l'abonné. Le quartier reste l'adresse détaillée et n'est jamais utilisé
   comme regroupement de tournée. */
export function localisationMission(mission: AgentMission): string {
  return String(mission.fokontany || '').trim() || 'Fokontany non renseigné';
}

function pickDateControle(missions: AgentMission[]): string | null {
  const dates = missions
    .map((mission) => dateOnly(mission.date_jour2 || mission.date_prevue))
    .filter((value) => value.length > 0)
    .sort();

  return dates[0] || null;
}

export function groupMissionsByQuartier(missions: AgentMission[]): QuartierGroup[] {
  const groups = new Map<string, AgentMission[]>();

  missions.forEach((mission) => {
    const quartier = localisationMission(mission);
    const current = groups.get(quartier) || [];
    current.push(mission);
    groups.set(quartier, current);
  });

  return Array.from(groups.entries())
    .map(([quartier, items]) => {
      const total = items.length;
      const realisees = items.filter(isJour2Effectue).length;
      const finalisees = items.filter(isDossierFinalise).length;
      const aFinaliser = items.filter(
        (mission) =>
          isJour2Effectue(mission) && !isDossierFinalise(mission),
      ).length;
      const enRetard = items.filter(isDossierEnRetard).length;

      let situation: QuartierGroup['situation'] = 'A_VENIR';
      if (finalisees === total && total > 0) situation = 'TERMINEE';
      else if (enRetard > 0) situation = 'EN_RETARD';
      else if (aFinaliser > 0) situation = 'A_FINALISER';
      else if (items.some((mission) => missionSituation(mission) === 'EN_COURS')) situation = 'EN_COURS';
      else if (realisees > 0) situation = 'A_FINALISER';

      return {
        quartier,
        missions: items,
        total,
        realisees,
        restantes: Math.max(0, total - realisees),
        finalisees,
        aFinaliser,
        enRetard,
        dateControle: pickDateControle(items),
        situation,
        progression: progressionPercent(realisees, total),
      };
    })
    .sort((a, b) => a.quartier.localeCompare(b.quartier, 'fr'));
}

export type TourneeGroup = {
  key: string;
  campagneId: number;
  quartier: string;
  periode: string;
  dateDebut: string | null;
  dateFin: string | null;
  missions: AgentMission[];
  total: number;
  realisees: number;
  finalisees: number;
  aFinaliser: number;
  enRetard: number;
  progression: number;
  situation: MissionSituation | 'A_FINALISER' | 'TERMINEE';
};

export function groupMissionsByCampagneQuartier(
  missions: AgentMission[],
): TourneeGroup[] {
  const groups = new Map<string, AgentMission[]>();

  missions.forEach((mission) => {
    const quartier = localisationMission(mission);
    const key = `${mission.campagne_id}::${quartier}`;
    const current = groups.get(key) || [];
    current.push(mission);
    groups.set(key, current);
  });

  return Array.from(groups.entries())
    .map(([key, items]) => {
      const first = items[0];
      const total = items.length;
      const realisees = items.filter(isJour2Effectue).length;
      const finalisees = items.filter(isDossierFinalise).length;
      const aFinaliser = items.filter(
        (mission) => isJour2Effectue(mission) && !isDossierFinalise(mission),
      ).length;
      const enRetard = items.filter(isDossierEnRetard).length;

      let situation: TourneeGroup['situation'] = 'A_VENIR';
      if (finalisees === total && total > 0) situation = 'TERMINEE';
      else if (enRetard > 0) situation = 'EN_RETARD';
      else if (aFinaliser > 0) situation = 'A_FINALISER';
      else if (items.some((mission) => missionSituation(mission) === 'EN_COURS')) situation = 'EN_COURS';

      return {
        key,
        campagneId: Number(first?.campagne_id) || 0,
        quartier: localisationMission(first),
        periode: formatPeriode(first?.date_debut, first?.date_fin),
        dateDebut: first?.date_debut || null,
        dateFin: first?.date_fin || null,
        missions: items,
        total,
        realisees,
        finalisees,
        aFinaliser,
        enRetard,
        progression: progressionPercent(realisees, total),
        situation,
      };
    })
    .sort((a, b) => {
      const dateA = a.dateDebut || '';
      const dateB = b.dateDebut || '';
      if (dateA !== dateB) return dateB.localeCompare(dateA);
      return a.quartier.localeCompare(b.quartier, 'fr');
    });
}

/* =========================================================
   LIBELLÉS MÉTIER
========================================================= */

export const RESULTATS_VISITE_MOBILE: Array<{ value: string; label: string }> = [
  { value: 'CONTROLE_EFFECTUE', label: 'Contrôle effectué' },
  { value: 'ABONNE_ABSENT', label: 'Abonné absent' },
  { value: 'COMPTEUR_INACCESSIBLE', label: 'Compteur inaccessible' },
  { value: 'INDEX_ILLISIBLE', label: 'Index illisible' },
  { value: 'COMPTEUR_A_INTERVENIR', label: 'Compteur endommagé / intervention' },
  { value: 'AUTRE', label: 'Accès refusé / autre situation' },
];

export function resultatVisiteLabel(value?: string | null): string {
  const code = String(value || '').toUpperCase();
  if (!code) return 'Résultat non renseigné';
  if (code === 'RELEVE_ENREGISTRE') return 'Relevé enregistré';

  const found = RESULTATS_VISITE_MOBILE.find((item) => item.value === code);
  return found ? found.label : code.replace(/_/g, ' ');
}

export function uniteCompteur(type?: string | null): string {
  const value = String(type || '').toUpperCase();
  if (value === 'EAU') return 'm³';
  if (value === 'ELECTRICITE') return 'kWh';
  return '';
}

export function typeCompteurLabel(type?: string | null): string {
  const value = String(type || '').toUpperCase();
  if (value === 'EAU') return 'Eau';
  if (value === 'ELECTRICITE') return 'Électricité';
  return type || 'Type non précisé';
}

export function nomAbonne(mission: AgentMission): string {
  return (
    [mission.abonne_prenom, mission.abonne_nom].filter(Boolean).join(' ') ||
    'Abonné'
  );
}

export function formatIndex(
  value?: number | string | null,
  type?: string | null,
): string {
  if (value === null || value === undefined || value === '') {
    return 'Index initial';
  }

  const numeric = Number(String(value).replace(',', '.'));
  const unite = uniteCompteur(type);

  if (!Number.isFinite(numeric)) {
    return `${value}${unite ? ` ${unite}` : ''}`;
  }

  return `${numeric.toLocaleString('fr-FR')}${unite ? ` ${unite}` : ''}`;
}

/* =========================================================
   RÈGLES D'ACTION
========================================================= */

export function canStartDescente(mission: AgentMission): boolean {
  if (isJour2Effectue(mission)) return false;

  const statut = String(mission.statut || '').toUpperCase();
  if (!['PLANIFIEE', 'EN_COURS'].includes(statut)) return false;

  const jour2 = String(mission.statut_jour2 || '').toUpperCase();
  if (['A_VENIR'].includes(jour2)) return false;

  return jour2 === 'EN_COURS' || jour2 === 'EN_RETARD';
}

export function canFinaliserDossier(mission: AgentMission): boolean {
  if (!isJour2Effectue(mission)) return false;
  if (isDossierFinalise(mission)) return false;

  // Garde-fou d'affichage aligné sur le fuseau Indian/Antananarivo.
  // Le backend reste la référence : il revérifie la date avant toute écriture.
  const dateJour3 = dateOnly(mission.date_jour3);
  if (dateJour3 && dateJour3 > todayIso()) return false;

  const jour3 = String(mission.statut_jour3 || '').toUpperCase();
  return jour3 === 'EN_COURS' || jour3 === 'EN_RETARD' || jour3 === 'EFFECTUE';
}

export function dossierIncompletRaisons(mission: AgentMission): string[] {
  const raisons: string[] = [];

  if (!isJour2Effectue(mission)) {
    raisons.push('Le résultat de la descente du Jour 2 n’est pas enregistré.');
  }

  const resultat = String(mission.resultat_visite || '').toUpperCase();
  const releveEnregistre = Boolean(mission.releve_id);

  if (
    resultat &&
    resultat !== 'RELEVE_ENREGISTRE' &&
    !releveEnregistre &&
    !String(mission.motif_reprogrammation || '').trim()
  ) {
    raisons.push('Aucune observation ne justifie la visite sans relevé.');
  }

  if (releveEnregistre && !String(mission.index_releve ?? '').length) {
    raisons.push('Le nouvel index du relevé est absent.');
  }

  if (!mission.numero_compteur) {
    raisons.push('Le numéro de compteur n’est pas renseigné.');
  }

  return raisons;
}
