export type AgentUser = {
  id: number;
  nom: string;
  prenom: string;
  identifiant: string;
  email?: string | null;
  role: 'AGENT';
  statut: string;
};

export type AgentMission = {
  id: number;
  campagne_id: number;
  abonne_id: number;
  compteur_id: number;
  agent_id?: number;
  date_prevue: string | null;
  date_limite?: string | null;
  date_visite_reelle?: string | null;
  date_finalisation_reelle?: string | null;
  date_jour2?: string | null;
  date_jour3?: string | null;
  statut_jour2?: 'A_VENIR' | 'EN_COURS' | 'EFFECTUE' | 'EN_RETARD' | string;
  statut_jour3?: 'A_VENIR' | 'EN_COURS' | 'EFFECTUE' | 'EN_RETARD' | string;
  jour2_effectue?: boolean;
  jour3_effectue?: boolean;
  suivi_periodique?: boolean;
  observations?: string | null;
  statut: string;
  priorite?: string | null;
  nouvelle_visite?: boolean;
  motif_reprogrammation?: string | null;
  releve_id?: number | null;
  resultat_visite?: string | null;
  date_debut?: string | null;
  date_fin?: string | null;
  statut_campagne?: string;
  numero_abonne?: string | null;
  abonne_nom?: string | null;
  abonne_prenom?: string | null;
  statut_abonne?: string;
  adresse?: string | null;
  quartier?: string | null;
  fokontany?: string | null;
  commune?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  numero_compteur?: string | null;
  type_compteur?: 'EAU' | 'ELECTRICITE' | string;
  date_releve_realisee?: string | null;
  type_releve?: string | null;
  index_releve?: number | string | null;
  consommation_releve?: number | string | null;
  releve_exploitable?: boolean;
  dernier_releve?: string | null;
  dernier_index?: number | string | null;
};

export type AgentReleve = {
  id: number;
  compteur_id: number;
  numero_compteur: string;
  type_compteur: string;
  numero_abonne?: string;
  abonne_nom?: string;
  abonne_prenom?: string;
  date_releve: string;
  date_ancien_releve?: string | null;
  nouvel_index: number | string;
  ancien_index?: number | string | null;
  consommation?: number | string | null;
  type_releve?: string;
  observation?: string | null;
  unite?: string;
  created_by?: number | string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export type AgentAnomalie = {
  id: number;
  releve_id?: number | null;
  compteur_id?: number | null;
  type_anomalie?: string | null;
  niveau?: 'ATTENTION' | 'SUSPECTE' | 'CRITIQUE' | string | null;
  direction?: string | null;
  valeur?: number | string | null;
  valeur_reference?: number | string | null;
  variation?: number | string | null;
  unite?: string | null;
  statut?: 'NOUVELLE' | 'EN_COURS' | 'VERIFIEE' | 'RESOLUE' | string | null;
  description?: string | null;
  commentaire?: string | null;
  date_detection?: string | null;
  date_releve?: string | null;
  ancien_index?: number | string | null;
  nouvel_index?: number | string | null;
  numero_compteur?: string | null;
  type_compteur?: 'EAU' | 'ELECTRICITE' | string | null;
  numero_abonne?: string | null;
  abonne_nom?: string | null;
  abonne_prenom?: string | null;
  abonne_adresse?: string | null;
};

export type AgentDashboardReleve = {
  id: number;
  date_releve?: string | null;
  nouvel_index?: number | string | null;
  consommation?: number | string | null;
  compteur_id?: number | null;
  numero_compteur?: string | null;
  type_compteur?: string | null;
  numero_abonne?: string | null;
  abonne_nom?: string | null;
  abonne_prenom?: string | null;
};

export type AgentDashboardData = {
  status?: string;
  stats?: {
    compteurs?: number;
    compteursActifs?: number;
    abonnes?: number;
    abonnesActifs?: number;
    relevesMois?: number;
    anomalies?: number;
    notifications?: number;
  };
  relevesRecents?: AgentDashboardReleve[];
  anomaliesRecentes?: AgentAnomalie[];
};

export type AgentSettingsPayload = {
  theme?: 'clair' | 'sombre' | 'system' | string;
  compactMode?: boolean;
  reduceMotion?: boolean;
  notifications?: {
    anomalies?: boolean;
    releves?: boolean;
    decisions?: boolean;
  };
};

export type AgentProfilePayload = {
  nom: string;
  prenom: string;
  email: string;
};

export type AgentPasswordPayload = {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
};

export type AgentSettingsResponse = {
  status: string;
  message?: string;
  profile?: {
    id?: number;
    nom?: string;
    prenom?: string;
    identifiant?: string;
    email?: string;
    role?: string;
    statut?: string;
  };
  settings?: AgentSettingsPayload;
  updatedAt?: string | null;
};

export type AgentCompteur = {
  id: number;
  numero_compteur: string;
  type: 'EAU' | 'ELECTRICITE' | string;
  date_installation?: string | null;
  statut?: string | null;
  abonne_id?: number | null;
  numero_abonne?: string | null;
  abonne_nom?: string | null;
  abonne_prenom?: string | null;
  abonne_adresse?: string | null;
  abonne_telephone?: string | null;
  dernier_releve?: string | null;
  dernier_index?: number | string | null;
  derniere_consommation?: number | string | null;
};

export type AgentAbonne = {
  id: number;
  numero_abonne: string;
  nom: string;
  prenom: string;
  adresse?: string | null;
  telephone?: string | null;
  statut?: string | null;
  nombre_compteurs?: number | null;
  dernier_releve?: string | null;
  /** Mois d'entrée réel dans le suivi (AAAA-MM), calculé côté serveur. */
  mois_entree?: string | null;
  date_entree_suivi?: string | null;
};

export type AgentNotification = {
  id: number | string;
  type?: string | null;
  destinataire?: string | null;
  sujet?: string | null;
  message?: string | null;
  statut?: string | null;
  date_envoi?: string | null;
  created_at?: string | null;
  mission_id?: number | string | null;
  anomalie_id?: number | string | null;
  releve_id?: number | string | null;
  evenement_cle?: string | null;
  reference_consommation?: number | string | null;
  variation_pourcentage?: number | string | null;
  classification?: string | null;
  niveau_gravite?: string | null;
  type_anomalie?: string | null;
  statut_anomalie?: string | null;
  motif_administrateur?: string | null;
  niveau?: string | null;
  direction?: string | null;
  valeur?: number | string | null;
  valeur_reference?: number | string | null;
  variation?: number | string | null;
  unite?: string | null;
  date_detection?: string | null;
  date_releve?: string | null;
  ancien_index?: number | string | null;
  nouvel_index?: number | string | null;
  consommation?: number | string | null;
  numero_compteur?: string | null;
  type_compteur?: string | null;
  numero_abonne?: string | null;
  abonne_nom?: string | null;
  abonne_prenom?: string | null;
};

export type ApiEnvelope<T> = {
  status: 'success' | 'error';
  message?: string;
  data?: T;
};
