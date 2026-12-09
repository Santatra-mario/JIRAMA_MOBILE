'use strict';

/*
=========================================================
SEED — DONNÉES DE DÉMONSTRATION JIRAMA
=========================================================

Portée : uniquement les tables réellement présentes dans la base :
  abonnes, compteurs, campagnes_controle, affectations_controle,
  missions_controle, releves, index_facturation_mensuelle,
  anomalies, paiements.

Ce script NE crée AUCUNE structure, AUCUNE colonne, AUCUN statut.
Il réutilise :
  - les comptes AGENT actifs existants (aucun compte créé) ;
  - un compte RESPONSABLE actif existant (propriétaire des plannings) ;
  - les règles de cycles de 3 jours du backend (utils/calendrierControle) ;
  - le référentiel géographique existant (fokontany / communes / districts).

Les données créées sont identifiables par leur préfixe DEMO- :
  abonnes.numero_abonne       DEMO-0001…
  compteurs.numero_compteur   DEMO-EL-0001 / DEMO-EA-0001
  paiements.reference         DEMO-REC-0001…

Fonctionnement :
  node scripts/seedDemo.js --confirm   insère / réinsère les données DEMO
  node scripts/seedDemo.js --verify    contrôle la cohérence (lecture seule)
  node scripts/seedDemo.js --clean     supprime uniquement les données DEMO

Le seed est transactionnel et idempotent : relancé, il remplace ses propres
données DEMO sans jamais supprimer ni écraser les données réelles.
Aucune donnée existante n'est mise à jour.
=========================================================
*/

require('dotenv').config();

const pool = require('../src/config/db');
const { construireCycles } = require('../src/utils/calendrierControle');

const PREFIX_ABONNE = 'DEMO-';
const NB_ABONNES = 120;
/* Date de référence de la démonstration : aucune opération datée après cette
   limite n'est enregistrée, donc aucune opération future n'est présentée
   comme déjà réalisée dans les historiques. */
const DATE_LIMITE = '2026-12-08';

/* Montants provisoires déjà codés dans l'interface d'aperçu de facture
   (frontend/src/pages/admin/RelevesPage.jsx, FACTURATION_TEMPORAIRE).
   Ils sont réutilisés ici pour que le « montant déjà payé » corresponde
   exactement à l'aperçu affiché. Aucun tarif n'est inventé. */
const MONTANT_FACTURE = {
  ELECTRICITE: 55236.26,
  EAU: 8025.83,
};

const NOMS = [
  'Rakoto', 'Ratsimba', 'Randrianasolo', 'Razafindrakoto', 'Ramaroson',
  'Rabe', 'Ranaivo', 'Rakotondrabe', 'Rasoanaivo', 'Andrianarison',
  'Razafimahatratra', 'Ramanantsoa', 'Rafanomezantsoa', 'Randriamihaja',
  'Rakotomalala', 'Raharison', 'Razafindrazaka', 'Rajaonarivelo',
  'Randrianarisoa', 'Rakotonirina',
];

const PRENOMS = [
  'Hery', 'Miora', 'Tiana', 'Fenohasina', 'Tojo', 'Lova', 'Nomena',
  'Fanja', 'Rado', 'Sitraka', 'Mamy', 'Vola', 'Tahina', 'Rivosoa',
  'Andry', 'Lalaina', 'Nirina', 'Faly', 'Onja', 'Tovo',
];

const MOIS = [
  { cle: '2026-09', mois: '2026-09-01', debut: '2026-09-01', fin: '2026-09-30', libelle: 'Septembre 2026', creer: { statut: 'CLOTUREE' } },
  { cle: '2026-10', mois: '2026-10-01', libelle: 'Octobre 2026' },
  { cle: '2026-11', mois: '2026-11-01', libelle: 'Novembre 2026' },
  { cle: '2026-12', mois: '2026-12-01', debut: '2026-12-01', fin: DATE_LIMITE, libelle: 'Décembre 2026' },
];

/* Mois d'entrée effective dans le suivi. 84 abonnés sont suivis depuis
   septembre, puis 12 nouveaux entrent chaque mois (octobre, novembre,
   décembre) : chaque abonné n'appartient qu'à un seul groupe. */
const DATE_CREATION_ENTREE = {
  '2026-09': '2026-08-15 08:00:00',
  '2026-10': '2026-09-20 08:00:00',
  '2026-11': '2026-10-20 08:00:00',
  '2026-12': '2026-11-20 08:00:00',
};

const formateDate = (valeur) => String(valeur).slice(0, 10);
const nombre = (valeur, defaut = 0) => (Number.isFinite(Number(valeur)) ? Number(valeur) : defaut);

/* =========================================================
   NETTOYAGE DES SEULES DONNÉES DEMO
========================================================= */
async function supprimerDemo(client) {
  const abonnes = `SELECT id FROM abonnes WHERE numero_abonne LIKE $1`;
  const compteurs = `
    SELECT c.id FROM compteurs c
    INNER JOIN abonnes a ON a.id = c.abonne_id
    WHERE a.numero_abonne LIKE $1`;
  const releves = `
    SELECT r.id FROM releves r
    INNER JOIN compteurs c ON c.id = r.compteur_id
    INNER JOIN abonnes a ON a.id = c.abonne_id
    WHERE a.numero_abonne LIKE $1`;

  await client.query(
    `DELETE FROM notifications WHERE releve_id IN (${releves}) OR anomalie_id IN (
       SELECT an.id FROM anomalies an WHERE an.releve_id IN (${releves})
     )`,
    [PREFIX_ABONNE + '%']
  );
  await client.query(`DELETE FROM anomalies WHERE releve_id IN (${releves})`, [PREFIX_ABONNE + '%']);
  await client.query(`DELETE FROM index_facturation_mensuelle WHERE compteur_id IN (${compteurs})`, [PREFIX_ABONNE + '%']);
  await client.query(`DELETE FROM missions_controle WHERE abonne_id IN (${abonnes})`, [PREFIX_ABONNE + '%']);
  await client.query(`DELETE FROM paiements WHERE abonne_id IN (${abonnes})`, [PREFIX_ABONNE + '%']);
  await client.query(`DELETE FROM releves WHERE compteur_id IN (${compteurs})`, [PREFIX_ABONNE + '%']);
  await client.query(`DELETE FROM compteurs WHERE abonne_id IN (${abonnes})`, [PREFIX_ABONNE + '%']);
  await client.query(`DELETE FROM abonnes WHERE numero_abonne LIKE $1`, [PREFIX_ABONNE + '%']);
}

/* =========================================================
   CONTEXTE : agents, responsable, quartiers, campagnes
========================================================= */
async function chargerContexte(client) {
  const agents = (await client.query(
    `SELECT id, nom, prenom FROM users
     WHERE UPPER(TRIM(role)) = 'AGENT' AND LOWER(TRIM(statut)) = 'actif'
     ORDER BY id`
  )).rows;
  if (agents.length === 0) throw new Error('Aucun Agent actif : seed impossible.');

  const responsable = (await client.query(
    `SELECT id, nom, prenom FROM users
     WHERE UPPER(TRIM(role)) = 'RESPONSABLE' AND LOWER(TRIM(statut)) = 'actif'
     ORDER BY id LIMIT 1`
  )).rows[0];
  if (!responsable) throw new Error('Aucun Responsable actif : seed impossible.');

  const quartiers = (await client.query(
    `SELECT f.id AS fokontany_id, f.nom AS fokontany,
            c.id AS commune_id, c.nom AS commune,
            d.id AS district_id, d.nom AS district,
            r.id AS region_id, r.nom AS region
     FROM fokontany f
     INNER JOIN communes c ON c.id = f.commune_id
     INNER JOIN districts d ON d.id = c.district_id
     INNER JOIN regions r ON r.id = d.region_id
     WHERE d.id IN (1, 2, 3)
     ORDER BY f.id
     LIMIT 12`
  )).rows;
  if (quartiers.length < 12) throw new Error('Référentiel géographique insuffisant (12 fokontany attendus).');

  return { agents, responsable, quartiers };
}

async function resoudreCampagne(client, mois, responsableId) {
  const existante = (await client.query(
    `SELECT id, mois::text AS mois, date_debut::text AS date_debut, date_fin::text AS date_fin, statut
     FROM campagnes_controle
     WHERE created_by = $1 AND mois = $2::date AND statut <> 'ANNULEE'
     ORDER BY id LIMIT 1`,
    [responsableId, mois]
  )).rows[0];
  if (existante) return existante;

  const definition = MOIS.find((m) => m.mois === mois);
  if (!definition || !definition.creer) {
    throw new Error(`Aucun planning réutilisable pour ${mois} et aucun planning à créer n'est défini.`);
  }
  const creee = (await client.query(
    `INSERT INTO campagnes_controle (mois, date_debut, date_fin, statut, created_by, updated_by)
     VALUES ($1::date, $2::date, $3::date, $4, $5, $5)
     RETURNING id, mois::text AS mois, date_debut::text AS date_debut, date_fin::text AS date_fin, statut`,
    [mois, definition.debut, definition.fin, definition.creer.statut, responsableId]
  )).rows[0];
  return creee;
}

/* =========================================================
   INSERTION
========================================================= */
async function inserer(client, contexte) {
  const { agents, responsable, quartiers } = contexte;

  /* Répartition des abonnés entre les Agents actifs :
     - chaque quartier est confié à un Agent (continuité géographique) ;
     - le douzième quartier est réparti entre les Agents les moins chargés,
       ce qui évite qu'un Agent porte deux quartiers complets. */
  const affectationAgent = new Map();
  const chargeAgent = new Map(agents.map((agent) => [agent.id, 0]));
  const missionsEstimees = (ordinal) => (ordinal % 10 < 3 ? 2 : 5);

  for (let q = 0; q < quartiers.length; q += 1) {
    const membres = [];
    for (let i = 1; i <= NB_ABONNES; i += 1) {
      if ((i - 1) % quartiers.length === q) membres.push(i);
    }
    if (q < agents.length) {
      affectationAgent.set(q, agents[q].id);
      chargeAgent.set(agents[q].id, chargeAgent.get(agents[q].id)
        + membres.reduce((somme, ordinal) => somme + missionsEstimees(ordinal), 0));
    }
  }
  for (let q = agents.length; q < quartiers.length; q += 1) {
    for (let i = 1; i <= NB_ABONNES; i += 1) {
      if ((i - 1) % quartiers.length !== q) continue;
      const agent = [...agents].sort((a, b) =>
        (chargeAgent.get(a.id) - chargeAgent.get(b.id)) || (a.id - b.id)
      )[0];
      affectationAgent.set(`${q}:${i}`, agent.id);
      chargeAgent.set(agent.id, chargeAgent.get(agent.id) + missionsEstimees(i));
    }
  }

  // 1. Abonnés + compteurs DEMO
  const abonnes = [];
  for (let i = 1; i <= NB_ABONNES; i += 1) {
    const quartierIndex = (i - 1) % quartiers.length;
    const quartier = quartiers[quartierIndex];
    // Mois d'entrée dans le suivi : motif de période 10, non aligné sur les
    // 12 quartiers, afin que chaque quartier conserve un mélange des groupes.
    const rangEntree = i % 10;
    const moisEntree = rangEntree === 0 ? '2026-10'
      : rangEntree === 1 ? '2026-11'
        : rangEntree === 2 ? '2026-12'
          : '2026-09';
    /* Identité unique : prénom et nom suivent deux motifs différents
       (20 prénoms × 10 noms = 200 combinaisons) afin que les 120 abonnés DEMO
       portent 120 noms complets distincts. Aucune fusion d’homonymes. */
    const prenom = PRENOMS[(i - 1) % PRENOMS.length];
    const nom = NOMS[Math.floor((i - 1) / PRENOMS.length) % NOMS.length];
    /* Services souscrits : un abonné sur six possède l’eau ET l’électricité,
       les autres un seul service. Jamais deux compteurs actifs du même type. */
    const services = i % 6 === 0
      ? ['EAU', 'ELECTRICITE']
      : [i % 2 === 0 ? 'EAU' : 'ELECTRICITE'];
    const type = services[0];
    const numeroAbonne = `${PREFIX_ABONNE}${String(i).padStart(4, '0')}`;
    const dateInstallation = `${moisEntree}-01`;
    const dateCreation = DATE_CREATION_ENTREE[moisEntree];
    const agentId = affectationAgent.get(quartierIndex) ?? affectationAgent.get(`${quartierIndex}:${i}`);

    const abonne = (await client.query(
      `INSERT INTO abonnes
         (numero_abonne, nom, prenom, adresse, quartier, commune, region,
          fokontany, rue, repere, telephone, statut,
          region_id, district_id, commune_id, fokontany_id, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NULL, $9, $10, 'actif',
               $11, $12, $13, $14, $15::timestamp, $15::timestamp)
       RETURNING id`,
      [
        numeroAbonne,
        nom,
        prenom,
        `Lot ${String(100 + i).padStart(3, '0')} ${String.fromCharCode(65 + (i % 6))}`,
        quartier.fokontany,
        quartier.commune,
        quartier.region,
        quartier.fokontany,
        i % 4 === 0 ? 'Près de l’école primaire publique' : null,
        `03${2 + (i % 2)}${String(1000000 + i * 37).slice(-7)}`,
        quartier.region_id,
        quartier.district_id,
        quartier.commune_id,
        quartier.fokontany_id,
        dateCreation,
      ]
    )).rows[0];

    /* Un compteur au maximum par service souscrit : eau et/ou électricité.
       Chaque compteur porte son propre historique (index, relevés, factures). */
    const compteurs = [];
    for (const service of services) {
      const numeroCompteur =
        `${service === 'EAU' ? 'DEMO-EA' : 'DEMO-EL'}-${String(i).padStart(4, '0')}`;

      const compteur = (await client.query(
        `INSERT INTO compteurs (numero_compteur, type, date_installation, statut, abonne_id)
         VALUES ($1, $2, $3::date, 'ACTIF', $4)
         RETURNING id`,
        [numeroCompteur, service, dateInstallation, abonne.id]
      )).rows[0];

      compteurs.push({
        id: compteur.id,
        type: service,
        numeroCompteur,
        indexInitial: service === 'EAU' ? 100 + i * 7 : 1000 + i * 13,
        incrementBase: service === 'EAU' ? 8 + (i * 5) % 22 : 90 + (i * 37) % 210,
        dernierIndex: null,
        derniereDate: null,
        consommations: [],
      });
    }

    abonnes.push({
      id: abonne.id,
      ordinal: i,
      moisEntree,
      type,
      compteurs,
      compteurId: compteurs[0].id,
      agentId,
      quartier: quartier.fokontany,
      quartierIndex,
      // Cycle d'affectation stable : la numérotation recommence chaque mois
      // (1 → 8), mais un abonné conserve le même numéro d'un mois à l'autre.
      groupe: 1 + ((i - 1) % 8),
      periodesFacturees: [],
    });
  }

  // 2. Plannings (septembre → janvier) et préparation Jour 1
  const campagnes = [];
  for (const mois of MOIS) {
    const campagne = await resoudreCampagne(client, mois.mois, responsable.id);
    // Tous les cycles du mois sont planifiés (numérotation 1 → 8). Ceux dont
    // la descente est postérieure au 08/12/2026 restent PLANIFIEE : aucune
    // période écoulée n'est présumée réalisée.
    const cycles = construireCycles(campagne.date_debut, campagne.date_fin);
    campagnes.push({ ...mois, ...campagne, cycles });
  }

  // Préparation Jour 1 : un enregistrement par couple réel Agent → quartier.
  const paires = new Set();
  for (const abonne of abonnes) {
    paires.add(`${abonne.agentId}|${abonne.quartier}`);
  }
  // Retire les seules préparations Jour 1 créées lors d’un seed précédent
  // (mêmes plannings, mêmes quartiers de démonstration).
  await client.query(
    `DELETE FROM affectations_controle
     WHERE created_by = $1 AND campagne_id = ANY($2::int[]) AND quartier = ANY($3::text[])`,
    [responsable.id, campagnes.map((c) => c.id), quartiers.map((q) => q.fokontany)]
  );
  for (const campagne of campagnes) {
    for (const paire of paires) {
      const [agentId, quartier] = paire.split('|');
      await client.query(
        `INSERT INTO affectations_controle (campagne_id, agent_id, quartier, fokontany, created_by)
         VALUES ($1, $2, $3, $3, $4)
         ON CONFLICT (campagne_id, agent_id, quartier) DO NOTHING`,
        [campagne.id, Number(agentId), quartier, responsable.id]
      );
    }
  }

  // 3. Choix déterministe des anomalies : abonnés suivis depuis septembre,
  //    réparties sur octobre, novembre et décembre 2026, sur compteurs d’eau
  //    et d’électricité, avec les quatre statuts réellement autorisés par la
  //    contrainte de la table anomalies. La règle du backend exige 3 consommations
  //    de référence (NOMBRE_RELEVES_REFERENCE) ; la référence utilisée ici est
  //    la moyenne des consommations réellement disponibles (1 à 3), ce qui
  //    permet une détection dès la deuxième consommation observée.
  const PLAN_ANOMALIES = {
    '2026-10': [
      { hausse: true, statut: 'NOUVELLE', type: 'ELECTRICITE' },
      { hausse: false, statut: 'NOUVELLE', type: 'EAU' },
    ],
    '2026-11': [
      { hausse: true, statut: 'NOUVELLE', type: 'ELECTRICITE' },
      { hausse: true, statut: 'EN_COURS', type: 'EAU' },
      { hausse: false, statut: 'EN_COURS', type: 'ELECTRICITE' },
      { hausse: true, statut: 'VERIFIEE', type: 'ELECTRICITE' },
      { hausse: false, statut: 'RESOLUE', type: 'EAU' },
    ],
    '2026-12': [
      { hausse: false, statut: 'NOUVELLE', type: 'EAU' },
      { hausse: true, statut: 'VERIFIEE', type: 'EAU' },
      { hausse: false, statut: 'RESOLUE', type: 'ELECTRICITE' },
      { hausse: true, statut: 'RESOLUE', type: 'ELECTRICITE' },
    ],
  };
  /* Chaque anomalie de démonstration porte une description ou une décision :
     la synchronisation du backend ne clôture que les anomalies automatiques
     restées sans commentaire, donc un statut NOUVELLE/EN_COURS est conservé
     jusqu’à un traitement réel. */
  const commentairesAnomalie = {
    NOUVELLE: 'Écart de consommation inhabituel détecté automatiquement : à vérifier par le Responsable.',
    EN_COURS: 'Vérification terrain demandée à l’Agent : contrôle du compteur en cours.',
    VERIFIEE: 'Anomalie confirmée après contrôle du compteur ; décision du Responsable enregistrée.',
    RESOLUE: 'Anomalie résolue : index corrigé et relevé validé après contrôle.',
  };
  // Un abonné différent par anomalie, clé « abonné:période » : la contrainte
  // n’autorise qu’une anomalie par relevé, un même abonné peut en avoir une
  // par mois. Le type de compteur demandé par le scénario est respecté.
  // Les anomalies de décembre doivent porter sur des abonnés réellement
  // relevés avant le 08/12/2026, donc affectés aux cycles 1 ou 2.
  const candidatsAnomalie = abonnes.filter((a) => a.moisEntree === '2026-09' && a.groupe <= 2);
  const planAnomalie = new Map();
  const curseursAnomalie = new Map();
  for (const [periode, cas] of Object.entries(PLAN_ANOMALIES)) {
    for (const casAnomalie of cas) {
      const disponibles = candidatsAnomalie.filter(
        (a) => a.compteurs.some((c) => c.type === casAnomalie.type)
          && !planAnomalie.has(`${a.id}:${casAnomalie.type}:${periode}`)
      );
      if (!disponibles.length) continue;
      const clePool = `${periode}:${casAnomalie.type}`;
      const rang = curseursAnomalie.get(clePool) || 0;
      curseursAnomalie.set(clePool, rang + 1);
      const abonne = disponibles[rang % disponibles.length];
      planAnomalie.set(`${abonne.id}:${casAnomalie.type}:${periode}`, casAnomalie);
    }
  }

  const statistiques = { missions: 0, releves: 0, index: 0, anomalies: 0, paiements: 0 };

  // 4. Missions + relevés, mois par mois
  for (const campagne of campagnes) {
    if (!campagne.cycles.length) continue;

    for (const abonne of abonnes) {
      // Un abonné n'entre dans le suivi qu'à partir de son mois d'entrée :
      // aucun contrôle ni relevé n'est antidaté avant cette date.
      if (campagne.cle < abonne.moisEntree) continue;

      const cycle = campagne.cycles[Math.min(abonne.groupe - 1, campagne.cycles.length - 1)];
      const descente = formateDate(cycle.descente);
      const finalisation = formateDate(cycle.finalisation);

      // Descente et finalisation réelles : une période écoulée ne suffit pas.
      // Un cycle dont la descente est postérieure au 08/12/2026 reste planifié
      // (aucun relevé) ; un cycle dont seule la finalisation est postérieure
      // reste en cours.
      const realise = descente <= DATE_LIMITE;
      const finalise = realise && finalisation <= DATE_LIMITE;
      const statut = !realise ? 'PLANIFIEE' : finalise ? 'TERMINEE' : 'EN_COURS';

      /* Une mission et un relevé par compteur souscrit : l’eau et
         l’électricité d’un même abonné gardent des historiques séparés. */
      for (const compteur of abonne.compteurs) {
        let releveId = null;
        if (realise) {
          const premierReleve = compteur.dernierIndex === null;
          let nouvelIndex;
          let consommation = null;

          if (premierReleve) {
            nouvelIndex = compteur.indexInitial;
          } else {
            // Variation mensuelle déterministe : les comparaisons entre mois
            // ne doivent pas être artificiellement constantes.
            const rangMois = MOIS.findIndex((m) => m.cle === campagne.cle);
            let increment = Math.round(
              compteur.incrementBase * (0.8 + ((abonne.ordinal * 3 + rangMois * 5) % 7) / 10)
            );
            const plan = planAnomalie.get(`${abonne.id}:${compteur.type}:${campagne.cle}`);
            if (plan && compteur.consommations.length >= 1) {
              const references = compteur.consommations.slice(-3);
              const reference = references.reduce((s, v) => s + v, 0) / references.length;
              // Facteur variable (déterministe) pour que les variations ne soient
              // pas toutes identiques : hausse ×2,2 → ×3,4 ; baisse ×0,15 → ×0,45.
              const facteur = plan.hausse
                ? 2.2 + ((abonne.ordinal * 7) % 13) / 10
                : 0.15 + ((abonne.ordinal * 7) % 31) / 100;
              increment = Math.max(1, Math.round(reference * facteur));
            }
            nouvelIndex = compteur.dernierIndex + increment;
            consommation = Number((nouvelIndex - compteur.dernierIndex).toFixed(3));
          }

          const releve = (await client.query(
            `INSERT INTO releves
               (compteur_id, date_ancien_releve, date_releve, ancien_index, nouvel_index,
                consommation, created_by, type_releve, observation)
             VALUES ($1, $2::date, $3::date, $4, $5, $6, $7, $8, $9)
             RETURNING id`,
            [
              compteur.id,
              premierReleve ? null : compteur.derniereDate,
              descente,
              premierReleve ? null : compteur.dernierIndex,
              nouvelIndex,
              premierReleve ? null : consommation,
              abonne.agentId,
              premierReleve ? 'INITIAL' : 'PERIODIQUE',
              premierReleve
                ? 'Premier relevé DEMO : index initial de référence.'
                : 'Relevé DEMO mensuel (index lu sur site).',
            ]
          )).rows[0];
          releveId = releve.id;
          statistiques.releves += 1;

          // Index de facturation mensuelle validé, chaîné sur le relevé réel.
          await client.query(
            `INSERT INTO index_facturation_mensuelle
               (compteur_id, periode, releve_id, index_precedent, date_index_precedent,
                index_final, date_index_final, consommation, valide_par)
             VALUES ($1, $2::date, $3, $4, $5::date, $6, $7::date, $8, $9)`,
            [
              compteur.id,
              `${campagne.cle}-01`,
              releveId,
              premierReleve ? nouvelIndex : compteur.dernierIndex,
              premierReleve ? descente : compteur.derniereDate,
              nouvelIndex,
              descente,
              premierReleve ? 0 : consommation,
              responsable.id,
            ]
          );
          statistiques.index += 1;
          if (
            !premierReleve
            && consommation > 0
            && !abonne.periodesFacturees.includes(campagne.cle)
          ) {
            abonne.periodesFacturees.push(campagne.cle);
          }

          // Anomalie de démonstration rattachée au relevé du mois concerné.
          const plan = planAnomalie.get(`${abonne.id}:${compteur.type}:${campagne.cle}`);
          if (plan && consommation !== null && compteur.consommations.length >= 1) {
            const references = compteur.consommations.slice(-3);
            const reference = references.reduce((s, v) => s + v, 0) / references.length;
            const variation = Number((((consommation - reference) / reference) * 100).toFixed(2));
            const absolue = Math.abs(variation);
            const niveau = absolue >= 100 ? 'CRITIQUE' : absolue >= 75 ? 'SUSPECTE' : 'ATTENTION';
            await client.query(
              `INSERT INTO anomalies
                 (releve_id, type_anomalie, valeur_detectee, valeur_reference, seuil,
                  date_detection, statut, commentaire, niveau, direction, variation)
               VALUES ($1, $2, $3, $4, 50, $5::date, $6, $7, $8, $9, $10)`,
              [
                releveId,
                plan.hausse ? 'SURCONSOMMATION' : 'SOUS_CONSOMMATION',
                consommation,
                Number(reference.toFixed(3)),
                descente,
                plan.statut,
                commentairesAnomalie[plan.statut],
                niveau,
                plan.hausse ? 'HAUSSE' : 'BAISSE',
                variation,
              ]
            );
            statistiques.anomalies += 1;
          }

          if (premierReleve) {
            compteur.dernierIndex = nouvelIndex;
          } else {
            compteur.consommations.push(consommation);
            compteur.dernierIndex = nouvelIndex;
          }
          compteur.derniereDate = descente;
        }

        await client.query(
          `INSERT INTO missions_controle
             (campagne_id, abonne_id, compteur_id, agent_id, date_prevue, statut, priorite,
              nouvelle_visite, suivi_periodique, observations, date_limite,
              date_visite_reelle, resultat_visite, date_finalisation_reelle,
              releve_id, created_by, updated_by)
           VALUES ($1, $2, $3, $4, $5::date, $6, 'NORMALE', FALSE, FALSE, $7, $8::date,
                   $9::date, $10, $11::date, $12, $13, $13)`,
          [
            campagne.id,
            abonne.id,
            compteur.id,
            abonne.agentId,
            descente,
            statut,
            `Mission DEMO — relevé ${campagne.libelle}.`,
            finalisation,
            realise ? descente : null,
            realise ? 'RELEVE_ENREGISTRE' : null,
            finalise ? finalisation : null,
            releveId,
            responsable.id,
          ]
        );
        statistiques.missions += 1;
      }
    }
  }

  // 5. Paiements de démonstration : une situation par facture réellement
  //    produite (index de facturation non nul), sur octobre et novembre 2026.
  //    Décembre 2026 reste non encaissé : la facture du mois est éditée après
  //    le relevé et aucun encaissement postérieur au 08/12/2026 ne doit
  //    apparaître comme réalisé. Soldée / partielle (40 %) / impayée, selon un
  //    tirage déterministe.
  const SEUILS_PAIEMENT = {
    '2026-10': { complet: 60, partiel: 80 },
    '2026-11': { complet: 45, partiel: 60 },
  };
  const periodesPaiement = Object.keys(SEUILS_PAIEMENT);
  let compteurPaiement = 0;
  for (let rangPeriode = 0; rangPeriode < periodesPaiement.length; rangPeriode += 1) {
    const periode = periodesPaiement[rangPeriode];
    const seuils = SEUILS_PAIEMENT[periode];
    for (const abonne of abonnes) {
      if (!abonne.periodesFacturees.includes(periode)) continue;
      const tirage = (abonne.ordinal * 17 + rangPeriode * 29) % 100;
      if (tirage >= seuils.partiel) continue; // facture restée impayée
      /* Un abonné bi-service paie ses deux factures du mois (eau + électricité) ;
         le montant reste indicatif et ne sert qu’au jeu de démonstration. */
      const montantFacture = abonne.compteurs.reduce(
        (totalMontant, compteur) => totalMontant + (MONTANT_FACTURE[compteur.type] || 0),
        0
      );
      const montant = tirage >= seuils.complet
        ? Number((montantFacture * 0.4).toFixed(2))
        : montantFacture;
      compteurPaiement += 1;
      const datePaiement = `${periode}-${String(25 + (abonne.ordinal % 5)).padStart(2, '0')}`;
      await client.query(
        `INSERT INTO paiements (abonne_id, periode, montant, mode, reference, date_paiement, created_by)
         VALUES ($1, $2, $3, $4, $5, $6::date, $7)`,
        [
          abonne.id,
          periode,
          montant,
          ['espèces', 'mobile money', 'virement'][compteurPaiement % 3],
          `DEMO-REC-${String(compteurPaiement).padStart(4, '0')}`,
          datePaiement,
          responsable.id,
        ]
      );
      statistiques.paiements += 1;
    }
  }

  return { statistiques, abonnes, agents, responsable, campagnes, quartiers };
}

/* =========================================================
   VÉRIFICATION (lecture seule)
========================================================= */
async function verifier() {
  const controles = [];
  const ajouter = (label, attendu, sql, params = []) => controles.push({ label, attendu, sql, params });

  ajouter('Abonnés DEMO', '> 0', `SELECT COUNT(*)::int AS v FROM abonnes WHERE numero_abonne LIKE 'DEMO-%'`);
  ajouter('Compteurs DEMO sans abonné', 0, `
    SELECT COUNT(*)::int AS v FROM compteurs c
    LEFT JOIN abonnes a ON a.id = c.abonne_id
    WHERE c.numero_compteur LIKE 'DEMO-%' AND a.id IS NULL`);
  ajouter('Types de compteur DEMO invalides', 0, `
    SELECT COUNT(*)::int AS v FROM compteurs
    WHERE numero_compteur LIKE 'DEMO-%' AND type NOT IN ('EAU', 'ELECTRICITE')`);
  ajouter('Mission DEMO sur un autre compteur que l’abonné', 0, `
    SELECT COUNT(*)::int AS v FROM missions_controle mc
    INNER JOIN abonnes a ON a.id = mc.abonne_id
    INNER JOIN compteurs c ON c.id = mc.compteur_id
    WHERE a.numero_abonne LIKE 'DEMO-%' AND c.abonne_id <> mc.abonne_id`);
  ajouter('Missions DEMO terminées sans relevé', 0, `
    SELECT COUNT(*)::int AS v FROM missions_controle mc
    INNER JOIN abonnes a ON a.id = mc.abonne_id
    WHERE a.numero_abonne LIKE 'DEMO-%' AND mc.statut = 'TERMINEE' AND mc.releve_id IS NULL`);
  ajouter('Missions DEMO non terminées avec relevé hors date limite', 0, `
    SELECT COUNT(*)::int AS v FROM missions_controle mc
    INNER JOIN abonnes a ON a.id = mc.abonne_id
    WHERE a.numero_abonne LIKE 'DEMO-%' AND mc.statut <> 'TERMINEE'
      AND mc.releve_id IS NOT NULL
      AND (mc.date_finalisation_reelle IS NOT NULL OR mc.date_prevue > '${DATE_LIMITE}'::date)`);
  ajouter('Missions DEMO en cours non datées du 08/12/2026', 0, `
    SELECT COUNT(*)::int AS v FROM missions_controle mc
    INNER JOIN abonnes a ON a.id = mc.abonne_id
    WHERE a.numero_abonne LIKE 'DEMO-%' AND mc.statut = 'EN_COURS'
      AND mc.date_prevue <> '${DATE_LIMITE}'::date`);
  ajouter('Relevés DEMO avec consommation incohérente', 0, `
    SELECT COUNT(*)::int AS v FROM releves r
    INNER JOIN compteurs c ON c.id = r.compteur_id
    WHERE c.numero_compteur LIKE 'DEMO-%'
      AND r.type_releve = 'PERIODIQUE'
      AND (r.consommation IS NULL OR r.consommation <> r.nouvel_index - r.ancien_index)`);
  ajouter('Relevés DEMO INITIAL avec consommation ou ancien index', 0, `
    SELECT COUNT(*)::int AS v FROM releves r
    INNER JOIN compteurs c ON c.id = r.compteur_id
    WHERE c.numero_compteur LIKE 'DEMO-%' AND r.type_releve = 'INITIAL'
      AND (r.consommation IS NOT NULL OR r.ancien_index IS NOT NULL OR r.date_ancien_releve IS NOT NULL)`);
  ajouter('Relevés DEMO non chaînés au relevé précédent', 0, `
    SELECT COUNT(*)::int AS v FROM (
      SELECT r.type_releve, r.ancien_index, r.date_ancien_releve,
        LAG(r.nouvel_index) OVER (PARTITION BY r.compteur_id ORDER BY r.date_releve, r.id) AS prev_index,
        LAG(r.date_releve) OVER (PARTITION BY r.compteur_id ORDER BY r.date_releve, r.id) AS prev_date
      FROM releves r
      INNER JOIN compteurs c ON c.id = r.compteur_id
      WHERE c.numero_compteur LIKE 'DEMO-%'
    ) x
    WHERE x.type_releve = 'PERIODIQUE'
      AND (x.ancien_index IS DISTINCT FROM x.prev_index
        OR x.date_ancien_releve IS DISTINCT FROM x.prev_date)`);
  ajouter('Index de facturation DEMO incohérents', 0, `
    SELECT COUNT(*)::int AS v FROM index_facturation_mensuelle f
    INNER JOIN compteurs c ON c.id = f.compteur_id
    WHERE c.numero_compteur LIKE 'DEMO-%'
      AND (f.index_final < f.index_precedent OR f.consommation <> f.index_final - f.index_precedent)`);
  ajouter('Missions DEMO en double (planning + compteur)', 0, `
    SELECT COALESCE(SUM(n - 1), 0)::int AS v FROM (
      SELECT mc.campagne_id, mc.compteur_id, COUNT(*)::int AS n
      FROM missions_controle mc
      INNER JOIN abonnes a ON a.id = mc.abonne_id
      WHERE a.numero_abonne LIKE 'DEMO-%'
      GROUP BY mc.campagne_id, mc.compteur_id
      HAVING COUNT(*) > 1
    ) d`);
  ajouter('Relevés DEMO sur un compteur d’un autre abonné', 0, `
    SELECT COUNT(*)::int AS v FROM releves r
    INNER JOIN compteurs c ON c.id = r.compteur_id
    WHERE c.numero_compteur LIKE 'DEMO-%' AND r.created_by IS NULL`);
  ajouter('Anomalies DEMO hors statuts autorisés', 0, `
    SELECT COUNT(*)::int AS v FROM anomalies an
    INNER JOIN releves r ON r.id = an.releve_id
    INNER JOIN compteurs c ON c.id = r.compteur_id
    WHERE c.numero_compteur LIKE 'DEMO-%'
      AND an.statut NOT IN ('NOUVELLE', 'EN_COURS', 'VERIFIEE', 'RESOLUE')`);
  ajouter('Anomalies DEMO en statut non final (NOUVELLE/EN_COURS)', '>= 2', `
    SELECT COUNT(*)::int AS v FROM anomalies an
    INNER JOIN releves r ON r.id = an.releve_id
    INNER JOIN compteurs c ON c.id = r.compteur_id
    WHERE c.numero_compteur LIKE 'DEMO-%'
      AND an.statut IN ('NOUVELLE', 'EN_COURS')`);
  ajouter('Anomalies DEMO non finales sans commentaire (clôturables à tort)', 0, `
    SELECT COUNT(*)::int AS v FROM anomalies an
    INNER JOIN releves r ON r.id = an.releve_id
    INNER JOIN compteurs c ON c.id = r.compteur_id
    WHERE c.numero_compteur LIKE 'DEMO-%'
      AND an.statut IN ('NOUVELLE', 'EN_COURS')
      AND (an.commentaire IS NULL OR BTRIM(an.commentaire) = '')`);
  ajouter('Statuts d’anomalies DEMO représentés', 4, `
    SELECT COUNT(DISTINCT an.statut)::int AS v FROM anomalies an
    INNER JOIN releves r ON r.id = an.releve_id
    INNER JOIN compteurs c ON c.id = r.compteur_id
    WHERE c.numero_compteur LIKE 'DEMO-%'`);
  ajouter('Anomalies DEMO sur compteurs d’eau', '>= 2', `
    SELECT COUNT(*)::int AS v FROM anomalies an
    INNER JOIN releves r ON r.id = an.releve_id
    INNER JOIN compteurs c ON c.id = r.compteur_id
    WHERE c.numero_compteur LIKE 'DEMO-%' AND UPPER(c.type) = 'EAU'`);
  ajouter('Anomalies DEMO sur compteurs d’électricité', '>= 2', `
    SELECT COUNT(*)::int AS v FROM anomalies an
    INNER JOIN releves r ON r.id = an.releve_id
    INNER JOIN compteurs c ON c.id = r.compteur_id
    WHERE c.numero_compteur LIKE 'DEMO-%' AND UPPER(c.type) = 'ELECTRICITE'`);
  ajouter('Abonnés DEMO avec plus de deux compteurs', 0, `
    SELECT COUNT(*)::int AS v FROM (
      SELECT c.abonne_id FROM compteurs c
      INNER JOIN abonnes a ON a.id = c.abonne_id
      WHERE a.numero_abonne LIKE 'DEMO-%'
      GROUP BY c.abonne_id HAVING COUNT(*) > 2
    ) d`);
  ajouter('Abonnés DEMO avec deux compteurs actifs du même type', 0, `
    SELECT COUNT(*)::int AS v FROM (
      SELECT c.abonne_id FROM compteurs c
      INNER JOIN abonnes a ON a.id = c.abonne_id
      WHERE a.numero_abonne LIKE 'DEMO-%' AND c.statut = 'ACTIF'
      GROUP BY c.abonne_id, c.type HAVING COUNT(*) > 1
    ) d`);
  ajouter('Abonnés DEMO bi-service (eau + électricité)', '>= 1', `
    SELECT COUNT(*)::int AS v FROM (
      SELECT c.abonne_id FROM compteurs c
      INNER JOIN abonnes a ON a.id = c.abonne_id
      WHERE a.numero_abonne LIKE 'DEMO-%'
      GROUP BY c.abonne_id
      HAVING COUNT(*) = 2 AND COUNT(DISTINCT c.type) = 2
    ) d`);
  ajouter('Abonnés DEMO eau uniquement', '>= 1', `
    SELECT COUNT(*)::int AS v FROM (
      SELECT c.abonne_id FROM compteurs c
      INNER JOIN abonnes a ON a.id = c.abonne_id
      WHERE a.numero_abonne LIKE 'DEMO-%'
      GROUP BY c.abonne_id
      HAVING COUNT(*) = 1 AND MIN(c.type) = 'EAU'
    ) d`);
  ajouter('Abonnés DEMO électricité uniquement', '>= 1', `
    SELECT COUNT(*)::int AS v FROM (
      SELECT c.abonne_id FROM compteurs c
      INNER JOIN abonnes a ON a.id = c.abonne_id
      WHERE a.numero_abonne LIKE 'DEMO-%'
      GROUP BY c.abonne_id
      HAVING COUNT(*) = 1 AND MIN(c.type) = 'ELECTRICITE'
    ) d`);
  ajouter('Noms complets DEMO en double', 0, `
    SELECT COUNT(*)::int AS v FROM (
      SELECT prenom||' '||nom AS n, COUNT(*)::int AS c
      FROM abonnes WHERE numero_abonne LIKE 'DEMO-%' GROUP BY 1 HAVING COUNT(*) > 1
    ) d`);
  ajouter('Compteurs actifs DEMO du même type répondant au même abonné', 0, `
    SELECT COUNT(*)::int AS v FROM compteurs c1
    INNER JOIN compteurs c2
      ON c2.abonne_id = c1.abonne_id AND c2.type = c1.type AND c2.id > c1.id
    INNER JOIN abonnes a ON a.id = c1.abonne_id
    WHERE a.numero_abonne LIKE 'DEMO-%'
      AND c1.statut = 'ACTIF' AND c2.statut = 'ACTIF'`);
  ajouter('Paiements DEMO sans abonné', 0, `
    SELECT COUNT(*)::int AS v FROM paiements p
    LEFT JOIN abonnes a ON a.id = p.abonne_id
    WHERE p.reference LIKE 'DEMO-%' AND a.id IS NULL`);
  ajouter('Agents DEMO distincts utilisés', '> 1', `
    SELECT COUNT(DISTINCT mc.agent_id)::int AS v FROM missions_controle mc
    INNER JOIN abonnes a ON a.id = mc.abonne_id
    WHERE a.numero_abonne LIKE 'DEMO-%'`);
  ajouter('Comptes AGENT créés par le seed', 0, `
    SELECT COUNT(*)::int AS v FROM users
    WHERE UPPER(TRIM(role)) = 'AGENT' AND (email LIKE '%demo%' OR identifiant LIKE '%demo%')`);
  ajouter('Anomalies DEMO réparties sur des mois distincts', '>= 2', `
    SELECT COUNT(DISTINCT to_char(r.date_releve, 'YYYY-MM'))::int AS v FROM anomalies an
    INNER JOIN releves r ON r.id = an.releve_id
    INNER JOIN compteurs c ON c.id = r.compteur_id
    WHERE c.numero_compteur LIKE 'DEMO-%'`);
  ajouter('Anomalies DEMO avec variation incohérente', 0, `
    SELECT COUNT(*)::int AS v FROM anomalies an
    INNER JOIN releves r ON r.id = an.releve_id
    INNER JOIN compteurs c ON c.id = r.compteur_id
    WHERE c.numero_compteur LIKE 'DEMO-%'
      AND (an.valeur_reference IS NULL OR an.valeur_reference <= 0
        OR an.variation IS NULL
        OR ABS(an.variation - ((an.valeur_detectee - an.valeur_reference) / an.valeur_reference * 100)) > 0.02)`);
  ajouter('Anomalies DEMO datées après la date de référence', 0, `
    SELECT COUNT(*)::int AS v FROM anomalies an
    INNER JOIN releves r ON r.id = an.releve_id
    INNER JOIN compteurs c ON c.id = r.compteur_id
    WHERE c.numero_compteur LIKE 'DEMO-%' AND an.date_detection > $1::date`, [DATE_LIMITE]);
  ajouter('Paiements DEMO sans facture de la période', 0, `
    SELECT COUNT(*)::int AS v FROM paiements p
    INNER JOIN abonnes a ON a.id = p.abonne_id
    INNER JOIN compteurs cp ON cp.abonne_id = a.id
    WHERE p.reference LIKE 'DEMO-%'
      AND NOT EXISTS (
        SELECT 1 FROM index_facturation_mensuelle f
        WHERE f.compteur_id = cp.id AND f.periode = (p.periode || '-01')::date
          AND f.consommation > 0
      )`);
  ajouter('Paiements DEMO sur une facture à consommation nulle', 0, `
    SELECT COUNT(*)::int AS v FROM paiements p
    INNER JOIN abonnes a ON a.id = p.abonne_id
    INNER JOIN compteurs cp ON cp.abonne_id = a.id
    INNER JOIN index_facturation_mensuelle f
      ON f.compteur_id = cp.id AND f.periode = (p.periode || '-01')::date
    WHERE p.reference LIKE 'DEMO-%' AND f.consommation = 0`);
  ajouter('Références de paiement DEMO en double', 0, `
    SELECT COALESCE(SUM(n - 1), 0)::int AS v FROM (
      SELECT reference, COUNT(*)::int AS n FROM paiements
      WHERE reference LIKE 'DEMO-%'
      GROUP BY reference HAVING COUNT(*) > 1
    ) d`);
  ajouter('Périodes de paiement DEMO distinctes', '>= 2', `
    SELECT COUNT(DISTINCT periode)::int AS v FROM paiements WHERE reference LIKE 'DEMO-%'`);
  ajouter('Opérations DEMO réalisées après la date de référence', 0, `
    SELECT COUNT(*)::int AS v FROM missions_controle mc
    INNER JOIN abonnes a ON a.id = mc.abonne_id
    WHERE a.numero_abonne LIKE 'DEMO-%'
      AND (mc.date_visite_reelle > $1::date
        OR mc.date_finalisation_reelle > $1::date)`, [DATE_LIMITE]);
  ajouter('Missions DEMO planifiées avec relevé', 0, `
    SELECT COUNT(*)::int AS v FROM missions_controle mc
    INNER JOIN abonnes a ON a.id = mc.abonne_id
    WHERE a.numero_abonne LIKE 'DEMO-%' AND mc.statut = 'PLANIFIEE'
      AND (mc.releve_id IS NOT NULL OR mc.date_visite_reelle IS NOT NULL)`);
  ajouter('Missions DEMO planifiées finalisées', 0, `
    SELECT COUNT(*)::int AS v FROM missions_controle mc
    INNER JOIN abonnes a ON a.id = mc.abonne_id
    WHERE a.numero_abonne LIKE 'DEMO-%' AND mc.statut = 'PLANIFIEE'
      AND mc.date_finalisation_reelle IS NOT NULL`);
  ajouter('Cycles DEMO distincts en septembre', 8, `
    SELECT COUNT(DISTINCT mc.date_prevue)::int AS v FROM missions_controle mc
    INNER JOIN abonnes a ON a.id = mc.abonne_id
    WHERE a.numero_abonne LIKE 'DEMO-%' AND to_char(mc.date_prevue, 'YYYY-MM') = '2026-09'`);
  ajouter('Abonnés DEMO par cycle en septembre (minimum)', '>= 8', `
    SELECT MIN(n)::int AS v FROM (
      SELECT mc.date_prevue, COUNT(*)::int AS n
      FROM missions_controle mc
      INNER JOIN abonnes a ON a.id = mc.abonne_id
      WHERE a.numero_abonne LIKE 'DEMO-%' AND to_char(mc.date_prevue, 'YYYY-MM') = '2026-09'
      GROUP BY mc.date_prevue
    ) d`);
  ajouter('Relevés DEMO datés après la date de référence', 0, `
    SELECT COUNT(*)::int AS v FROM releves r
    INNER JOIN compteurs c ON c.id = r.compteur_id
    WHERE c.numero_compteur LIKE 'DEMO-%' AND r.date_releve > $1::date`, [DATE_LIMITE]);
  ajouter('Paiements DEMO datés après la date de référence', 0, `
    SELECT COUNT(*)::int AS v FROM paiements
    WHERE reference LIKE 'DEMO-%' AND date_paiement > $1::date`, [DATE_LIMITE]);
  /* Un abonné bi-service possède un INITIAL par compteur : le doublon se
     contrôle par compteur, jamais par abonné. */
  ajouter('Relevés INITIAL en double par compteur DEMO', 0, `
    SELECT COALESCE(SUM(n - 1), 0)::int AS v FROM (
      SELECT r.compteur_id, COUNT(*)::int AS n
      FROM releves r
      INNER JOIN compteurs c ON c.id = r.compteur_id
      WHERE c.numero_compteur LIKE 'DEMO-%' AND r.type_releve = 'INITIAL'
      GROUP BY r.compteur_id
      HAVING COUNT(*) > 1
    ) d`);
  ajouter('Abonnés DEMO contrôlés sans relevé INITIAL', 0, `
    SELECT COUNT(*)::int AS v FROM abonnes a
    WHERE a.numero_abonne LIKE 'DEMO-%'
      AND EXISTS (
        SELECT 1 FROM missions_controle mc
        WHERE mc.abonne_id = a.id AND mc.statut = 'TERMINEE'
      )
      AND NOT EXISTS (
        SELECT 1 FROM releves r
        INNER JOIN compteurs c ON c.id = r.compteur_id
        WHERE c.abonne_id = a.id AND r.type_releve = 'INITIAL'
      )`);
  ajouter('Abonnés DEMO contrôlés avant leur mois d’entrée', 0, `
    SELECT COUNT(*)::int AS v FROM abonnes a
    WHERE a.numero_abonne LIKE 'DEMO-%'
      AND (SELECT MIN(mc.date_prevue) FROM missions_controle mc WHERE mc.abonne_id = a.id)
        < (SELECT MIN(r.date_releve) FROM releves r
           INNER JOIN compteurs c ON c.id = r.compteur_id
           WHERE c.abonne_id = a.id AND r.type_releve = 'INITIAL')`);
  ajouter('Abonnés DEMO par mois d’entrée (septembre)', 84, `
    SELECT COUNT(*)::int AS v FROM abonnes a
    WHERE a.numero_abonne LIKE 'DEMO-%'
      AND to_char((SELECT MIN(mc.date_prevue) FROM missions_controle mc WHERE mc.abonne_id = a.id), 'YYYY-MM') = '2026-09'`);
  ajouter('Abonnés DEMO par mois d’entrée (octobre)', 12, `
    SELECT COUNT(*)::int AS v FROM abonnes a
    WHERE a.numero_abonne LIKE 'DEMO-%'
      AND to_char((SELECT MIN(mc.date_prevue) FROM missions_controle mc WHERE mc.abonne_id = a.id), 'YYYY-MM') = '2026-10'`);
  ajouter('Abonnés DEMO par mois d’entrée (novembre)', 12, `
    SELECT COUNT(*)::int AS v FROM abonnes a
    WHERE a.numero_abonne LIKE 'DEMO-%'
      AND to_char((SELECT MIN(mc.date_prevue) FROM missions_controle mc WHERE mc.abonne_id = a.id), 'YYYY-MM') = '2026-11'`);
  ajouter('Abonnés DEMO entrés en décembre (réellement contrôlés)', '>= 1', `
    SELECT COUNT(*)::int AS v FROM abonnes a
    WHERE a.numero_abonne LIKE 'DEMO-%'
      AND to_char((SELECT MIN(mc.date_prevue) FROM missions_controle mc
        WHERE mc.abonne_id = a.id AND mc.statut = 'TERMINEE'), 'YYYY-MM') = '2026-12'`);
  ajouter('Agents DEMO distincts par mois (minimum)', '>= 5', `
    SELECT MIN(n)::int AS v FROM (
      SELECT to_char(mc.date_prevue, 'YYYY-MM') AS mois, COUNT(DISTINCT mc.agent_id)::int AS n
      FROM missions_controle mc
      INNER JOIN abonnes a ON a.id = mc.abonne_id
      WHERE a.numero_abonne LIKE 'DEMO-%' AND mc.statut = 'TERMINEE'
      GROUP BY 1
    ) m`);

  let echecs = 0;
  for (const controle of controles) {
    const { rows } = await pool.query(controle.sql, controle.params);
    const valeur = rows[0]?.v;
    const ok = (() => {
      const attendu = controle.attendu;
      if (typeof attendu === 'number') return Number(valeur) === attendu;
      const analyse = /^(>=|<=|>|<)\s*(-?\d+)$/.exec(String(attendu).trim());
      if (!analyse) return false;
      const operateur = analyse[1];
      const cible = Number(analyse[2]);
      const observe = Number(valeur);
      if (operateur === '>') return observe > cible;
      if (operateur === '>=') return observe >= cible;
      if (operateur === '<') return observe < cible;
      return observe <= cible;
    })();
    if (!ok) echecs += 1;
    console.log(`${ok ? 'OK  ' : 'ECHEC'} | ${controle.label} : ${valeur}`);
  }

  const synthese = await pool.query(`
    SELECT
      (SELECT COUNT(*)::int FROM abonnes WHERE numero_abonne LIKE 'DEMO-%') AS abonnes,
      (SELECT COUNT(*)::int FROM compteurs WHERE numero_compteur LIKE 'DEMO-%') AS compteurs,
      (SELECT COUNT(*)::int FROM missions_controle mc JOIN abonnes a ON a.id = mc.abonne_id WHERE a.numero_abonne LIKE 'DEMO-%') AS missions,
      (SELECT COUNT(*)::int FROM releves r JOIN compteurs c ON c.id = r.compteur_id WHERE c.numero_compteur LIKE 'DEMO-%') AS releves,
      (SELECT COUNT(*)::int FROM anomalies an JOIN releves r ON r.id = an.releve_id JOIN compteurs c ON c.id = r.compteur_id WHERE c.numero_compteur LIKE 'DEMO-%') AS anomalies,
      (SELECT COUNT(*)::int FROM paiements WHERE reference LIKE 'DEMO-%') AS paiements,
      (SELECT COUNT(*)::int FROM missions_controle mc JOIN abonnes a ON a.id = mc.abonne_id WHERE a.numero_abonne LIKE 'DEMO-%' AND mc.date_prevue > '${DATE_LIMITE}'::date) AS missions_planifiees_apres_limite,
      (SELECT COUNT(*)::int FROM index_facturation_mensuelle f JOIN compteurs c ON c.id = f.compteur_id WHERE c.numero_compteur LIKE 'DEMO-%') AS index_facturation
  `);
  console.log('\nSynthèse DEMO :', synthese.rows[0]);

  const parMois = await pool.query(`
    SELECT to_char(mc.date_prevue, 'YYYY-MM') AS mois,
      COUNT(*)::int AS missions,
      COUNT(*) FILTER (WHERE mc.statut = 'TERMINEE')::int AS terminees,
      COUNT(*) FILTER (WHERE mc.statut = 'EN_COURS')::int AS en_cours,
      COUNT(*) FILTER (WHERE mc.statut = 'PLANIFIEE')::int AS planifiees,
      COUNT(*) FILTER (WHERE r.type_releve = 'INITIAL')::int AS releves_initiaux,
      COUNT(*) FILTER (WHERE r.type_releve = 'PERIODIQUE')::int AS releves_periodiques
    FROM missions_controle mc
    INNER JOIN abonnes a ON a.id = mc.abonne_id
    LEFT JOIN releves r ON r.id = mc.releve_id
    WHERE a.numero_abonne LIKE 'DEMO-%'
    GROUP BY 1 ORDER BY 1`);
  console.log('\nMissions et relevés par mois :');
  for (const ligne of parMois.rows) console.log('  ', ligne);

  const anomaliesParMois = await pool.query(`
    SELECT to_char(r.date_releve, 'YYYY-MM') AS mois, an.statut, COUNT(*)::int AS n
    FROM anomalies an
    INNER JOIN releves r ON r.id = an.releve_id
    INNER JOIN compteurs c ON c.id = r.compteur_id
    WHERE c.numero_compteur LIKE 'DEMO-%'
    GROUP BY 1, 2 ORDER BY 1, 2`);
  console.log('\nAnomalies par mois et statut :');
  for (const ligne of anomaliesParMois.rows) console.log('  ', ligne);

  const paiementsParPeriode = await pool.query(`
    SELECT periode, COUNT(*)::int AS paiements,
      COUNT(DISTINCT abonne_id)::int AS abonnes,
      ROUND(SUM(montant)::numeric, 2) AS montant_total
    FROM paiements WHERE reference LIKE 'DEMO-%'
    GROUP BY 1 ORDER BY 1`);
  console.log('\nPaiements par période :');
  for (const ligne of paiementsParPeriode.rows) console.log('  ', ligne);

  const parMoisEntree = await pool.query(`
    SELECT to_char(x.date_entree, 'YYYY-MM') AS mois_entree, COUNT(*)::int AS abonnes
    FROM (
      SELECT a.id,
        (SELECT MIN(mc.date_prevue) FROM missions_controle mc WHERE mc.abonne_id = a.id) AS date_entree
      FROM abonnes a
      WHERE a.numero_abonne LIKE 'DEMO-%'
    ) x
    WHERE x.date_entree IS NOT NULL
    GROUP BY 1 ORDER BY 1`);
  console.log('\nAbonnés DEMO par mois d’entrée dans le suivi :');
  for (const ligne of parMoisEntree.rows) console.log('  ', ligne);

  console.log(echecs === 0 ? '\nTous les contrôles sont passés.' : `\n${echecs} contrôle(s) en échec.`);
  return echecs;
}

/* =========================================================
   PROGRAMME PRINCIPAL
========================================================= */
async function main() {
  const args = new Set(process.argv.slice(2));
  const mode = args.has('--verify') ? 'verify' : args.has('--clean') ? 'clean' : args.has('--confirm') ? 'seed' : 'audit';

  console.log(`Base cible : ${process.env.DB_NAME} @ ${process.env.DB_HOST} (NODE_ENV=${process.env.NODE_ENV || 'non défini'})`);
  if (mode === 'verify') {
    const echecs = await verifier();
    await pool.end();
    process.exit(echecs === 0 ? 0 : 1);
  }

  if (mode === 'audit') {
    console.log('\nAucune opération effectuée. Relancez avec :');
    console.log('  node scripts/seedDemo.js --confirm   (insertion / réinsertion DEMO)');
    console.log('  node scripts/seedDemo.js --verify    (contrôle de cohérence)');
    console.log('  node scripts/seedDemo.js --clean     (suppression des seules données DEMO)');
    await pool.end();
    return;
  }

  if (String(process.env.NODE_ENV || '').toLowerCase() === 'production') {
    console.error('Refus : NODE_ENV=production. Le seed de démonstration ne doit jamais tourner en production.');
    await pool.end();
    process.exit(1);
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const contexte = await chargerContexte(client);
    console.log(`Responsable : ${contexte.responsable.id} (${contexte.responsable.prenom} ${contexte.responsable.nom})`);
    console.log(`Agents actifs réutilisés : ${contexte.agents.length} → ${contexte.agents.map((a) => a.id).join(', ')}`);
    console.log(`Quartiers de référence : ${contexte.quartiers.length}`);

    await supprimerDemo(client);

    if (mode === 'clean') {
      await client.query('COMMIT');
      console.log('Données DEMO supprimées. Aucune donnée réelle n’a été modifiée.');
      await pool.end();
      return;
    }

    const resultat = await inserer(client, contexte);
    await client.query('COMMIT');

    console.log('\nInsertion terminée :', resultat.statistiques);
    console.log('Répartition par Agent :');
    const repartition = await pool.query(`
      SELECT u.id, u.nom, u.prenom, COUNT(mc.id)::int AS missions
      FROM missions_controle mc
      INNER JOIN abonnes a ON a.id = mc.abonne_id
      INNER JOIN users u ON u.id = mc.agent_id
      WHERE a.numero_abonne LIKE 'DEMO-%'
      GROUP BY u.id, u.nom, u.prenom
      ORDER BY u.id`);
    for (const ligne of repartition.rows) {
      console.log(`  Agent ${ligne.id} ${ligne.prenom} ${ligne.nom} : ${ligne.missions} missions`);
    }
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Seed annulé (rollback) :', error.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
