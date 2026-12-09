import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

import {
  ChevronDown,
  ChevronRight,
  Droplets,
  Eye,
  TriangleAlert,
  X,
  Zap,
} from 'lucide-react';

/* =========================================================
   ORGANISATION HIÉRARCHIQUE DES RELEVÉS
   Mois → Abonné → Compteur (eau / électricité) → Relevés → Anomalies
   Composant de présentation uniquement : aucune donnée n'est
   créée ni modifiée, les identifiants réels servent de clés.
========================================================= */

const MOIS_ORDRE = ['2026-09', '2026-10', '2026-11', '2026-12'];

const MOIS_LIBELLES = {
  '2026-09': 'Septembre 2026',
  '2026-10': 'Octobre 2026',
  '2026-11': 'Novembre 2026',
  '2026-12': 'Décembre 2026',
};

const MOIS_COURTS = {
  '2026-09': 'Septembre',
  '2026-10': 'Octobre',
  '2026-11': 'Novembre',
  '2026-12': 'Décembre',
};

/* Statuts réellement autorisés par la base (contrainte anomalies_statut_check). */
const STATUTS = {
  NOUVELLE: {
    libelle: 'À vérifier',
    classe: 'border-amber-300 bg-amber-50 text-amber-800',
  },
  EN_COURS: {
    libelle: 'En cours',
    classe: 'border-sky-300 bg-sky-50 text-sky-800',
  },
  VERIFIEE: {
    libelle: 'Vérifiée',
    classe: 'border-violet-300 bg-violet-50 text-violet-800',
  },
  RESOLUE: {
    libelle: 'Résolue',
    classe: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  },
  TRAITEE: {
    libelle: 'Traitée',
    classe: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  },
  REFUSEE: {
    libelle: 'Refusée',
    classe: 'border-jr-bordure bg-jr-fond text-jr-doux',
  },
};

const statutAnomalie = (valeur) => {
  const cle = String(valeur || '').trim().toUpperCase();
  return STATUTS[cle] || { libelle: cle || 'Inconnu', classe: 'border-jr-bordure text-jr-doux' };
};

/* Types produits par la détection du backend. */
const TYPES_ANOMALIE = {
  SURCONSOMMATION: 'Surconsommation',
  SOUS_CONSOMMATION: 'Sous-consommation',
};

const typeAnomalie = (valeur) => {
  const cle = String(valeur || '').trim().toUpperCase();
  if (TYPES_ANOMALIE[cle]) return TYPES_ANOMALIE[cle];
  return cle
    ? cle.charAt(0) + cle.slice(1).toLowerCase().replace(/_/g, ' ')
    : 'Anomalie';
};

const NIVEAUX = {
  ATTENTION: { libelle: 'Attention', classe: 'border-orange-200 bg-orange-50 text-orange-700' },
  SUSPECTE: { libelle: 'Suspecte', classe: 'border-amber-300 bg-amber-50 text-amber-800' },
  CRITIQUE: { libelle: 'Critique', classe: 'border-red-300 bg-red-50 text-red-700' },
};

const niveauAnomalie = (valeur) => {
  const cle = String(valeur || '').trim().toUpperCase();
  return NIVEAUX[cle] || null;
};

/* Les dates de PostgreSQL arrivent en ISO UTC (ex. 2026-12-04T21:00:00Z pour
   le 05/12 à Antsirabe) : on les ramène au jour calendaire local pour ne pas
   décaler la date réelle du relevé ni le mois de regroupement. */
const dateIso = (valeur) => {
  if (!valeur) return '';

  const texte = String(valeur);

  if (/^\d{4}-\d{2}-\d{2}$/.test(texte)) return texte;

  const date = new Date(texte);

  if (Number.isNaN(date.getTime())) return texte.slice(0, 10);

  const jour = String(date.getDate()).padStart(2, '0');
  const mois = String(date.getMonth() + 1).padStart(2, '0');

  return `${date.getFullYear()}-${mois}-${jour}`;
};

const moisDe = (valeur) => dateIso(valeur).slice(0, 7);

const formatNombre = (valeur) =>
  Number.isFinite(Number(valeur)) ? Number(valeur).toLocaleString('fr-FR') : '—';

const formatDate = (valeur) => {
  const iso = dateIso(valeur);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
};

const typeCompteur = (releve) =>
  String(releve?.type_compteur || '').trim().toUpperCase();

const libelleCompteur = (type) => {
  if (type === 'EAU') return 'Compteur d’eau';
  if (type === 'ELECTRICITE' || type === 'ELEC') return 'Compteur d’électricité';
  return 'Compteur';
};

const uniteDe = (objet) => {
  if (objet?.unite) return objet.unite;
  const type = typeCompteur(objet);
  if (type === 'EAU') return 'm³';
  if (type === 'ELECTRICITE' || type === 'ELEC') return 'kWh';
  return '';
};

const estInitial = (releve) => {
  const type = String(releve?.type_releve || '').trim().toUpperCase();
  if (type === 'INITIAL') return true;
  if (type === 'PERIODIQUE') return false;
  return releve?.ancien_index === null || releve?.ancien_index === undefined;
};

const nomComplet = (abonne) =>
  `${abonne.prenom || ''} ${abonne.nom || ''}`.trim() || 'Abonné sans nom';

const trierReleves = (liste) =>
  [...liste].sort((a, b) => {
    const da = dateIso(a.date_releve);
    const db = dateIso(b.date_releve);
    if (da !== db) return da < db ? -1 : 1;
    return Number(a.id) - Number(b.id);
  });

const rangCompteur = (type) => {
  if (type === 'EAU') return 0;
  if (type === 'ELECTRICITE' || type === 'ELEC') return 1;
  return 2;
};

/* Construit : mois → abonné (id réel) → compteur (id réel) → relevés */
function construireOrganisation(releves) {
  const parMois = new Map();

  (Array.isArray(releves) ? releves : []).forEach((releve) => {
    const mois = moisDe(releve.date_releve);
    if (!mois) return;

    if (!parMois.has(mois)) parMois.set(mois, new Map());
    const abonnes = parMois.get(mois);

    const abonneId = Number(releve.abonne_id);
    if (!Number.isInteger(abonneId)) return;

    if (!abonnes.has(abonneId)) {
      abonnes.set(abonneId, {
        id: abonneId,
        nom: releve.abonne_nom || '',
        prenom: releve.abonne_prenom || '',
        reference: releve.numero_abonne || '',
        compteurs: new Map(),
      });
    }

    const abonne = abonnes.get(abonneId);
    if (!abonne.reference && releve.numero_abonne) {
      abonne.reference = releve.numero_abonne;
    }

    const compteurId = Number(releve.compteur_id);
    if (!Number.isInteger(compteurId)) return;

    if (!abonne.compteurs.has(compteurId)) {
      abonne.compteurs.set(compteurId, {
        id: compteurId,
        numero: releve.numero_compteur || '',
        type: typeCompteur(releve),
        releves: [],
      });
    }

    abonne.compteurs.get(compteurId).releves.push(releve);
  });

  const sections = [];

  parMois.forEach((abonnes, mois) => {
    const listeAbonnes = [...abonnes.values()]
      .map((abonne) => ({
        ...abonne,
        compteurs: [...abonne.compteurs.values()]
          .map((compteur) => ({
            ...compteur,
            releves: trierReleves(compteur.releves),
          }))
          .sort(
            (a, b) =>
              rangCompteur(a.type) - rangCompteur(b.type) ||
              String(a.numero).localeCompare(String(b.numero))
          ),
      }))
      .sort(
        (a, b) =>
          String(a.reference).localeCompare(String(b.reference)) ||
          nomComplet(a).localeCompare(nomComplet(b))
      );

    const relevesDuMois = listeAbonnes.flatMap((abonne) =>
      abonne.compteurs.flatMap((compteur) => compteur.releves)
    );

    sections.push({
      mois,
      libelle: MOIS_LIBELLES[mois] || mois,
      abonnes: listeAbonnes,
      releves: relevesDuMois,
    });
  });

  return sections.sort(
    (a, b) => MOIS_ORDRE.indexOf(a.mois) - MOIS_ORDRE.indexOf(b.mois)
  );
}

function resumeSection(releves, anomaliesParReleve) {
  const abonnes = new Set();
  const compteursEau = new Set();
  const compteursElec = new Set();
  let initiaux = 0;
  let periodiques = 0;
  let calculees = 0;
  let nonCalculees = 0;
  let consoEau = 0;
  let consoElec = 0;

  /* Une anomalie est comptée une seule fois, par son identifiant réel. */
  const anomaliesVues = new Map();

  releves.forEach((releve) => {
    if (Number.isInteger(Number(releve.abonne_id))) {
      abonnes.add(Number(releve.abonne_id));
    }

    const type = typeCompteur(releve);

    if (type === 'EAU') compteursEau.add(Number(releve.compteur_id));
    if (type === 'ELECTRICITE' || type === 'ELEC') {
      compteursElec.add(Number(releve.compteur_id));
    }

    if (estInitial(releve)) initiaux += 1;
    else periodiques += 1;

    if (releve.consommation === null || releve.consommation === undefined) {
      nonCalculees += 1;
    } else {
      calculees += 1;
      const valeur = Number(releve.consommation);
      if (type === 'EAU') consoEau += valeur;
      if (type === 'ELECTRICITE' || type === 'ELEC') consoElec += valeur;
    }

    if (anomaliesParReleve instanceof Map) {
      const liste = anomaliesParReleve.get(Number(releve.id)) || [];

      liste.forEach((anomalie) => {
        if (anomalie && anomalie.id !== null && anomalie.id !== undefined) {
          anomaliesVues.set(String(anomalie.id), anomalie);
        }
      });
    }
  });

  const parStatut = {
    NOUVELLE: 0,
    EN_COURS: 0,
    VERIFIEE: 0,
    RESOLUE: 0,
  };

  anomaliesVues.forEach((anomalie) => {
    const cle = String(anomalie.statut || '').trim().toUpperCase();
    if (parStatut[cle] !== undefined) parStatut[cle] += 1;
  });

  return {
    abonnes: abonnes.size,
    compteursEau: compteursEau.size,
    compteursElec: compteursElec.size,
    initiaux,
    periodiques,
    calculees,
    nonCalculees,
    anomalies: anomaliesVues.size,
    parStatut,
    consoEau,
    consoElec,
  };
}

/* =========================================================
   DÉTAIL D'UNE ANOMALIE
========================================================= */

function LigneDetail({ libelle, valeur }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-jr-bordure py-2 last:border-0 sm:flex-row sm:items-baseline sm:gap-3">
      <dt className="w-full shrink-0 text-xs font-semibold uppercase tracking-wide text-jr-faible sm:w-48">
        {libelle}
      </dt>
      <dd className="min-w-0 break-words text-sm text-jr-texte">{valeur}</dd>
    </div>
  );
}

function DetailAnomalie({ anomalie, releve, onClose }) {
  const statut = statutAnomalie(anomalie.statut);
  const niveau = niveauAnomalie(anomalie.niveau);
  const unite = uniteDe(anomalie);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const consommation =
    anomalie.consommation === null || anomalie.consommation === undefined
      ? 'Non calculée'
      : `${formatNombre(anomalie.consommation)} ${unite}`;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titre-detail-anomalie"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-xl border border-jr-bordure bg-[var(--jr-surface)] shadow-xl sm:rounded-xl">
        <header className="sticky top-0 flex items-start justify-between gap-3 border-b border-jr-bordure bg-[var(--jr-surface)] px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-jr-titre">
              <TriangleAlert size={16} aria-hidden="true" style={{ color: 'var(--jr-attention)' }} />
              {typeAnomalie(anomalie.type_anomalie)}
              <span className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${statut.classe}`}>
                {statut.libelle}
              </span>
              {niveau && (
                <span className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${niveau.classe}`}>
                  Gravité {niveau.libelle.toLowerCase()}
                </span>
              )}
            </p>
            <p className="mt-1 font-mono text-xs text-jr-faible">
              Anomalie #{anomalie.id} · relevé #{anomalie.releve_id}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le détail de l’anomalie"
            className="shrink-0 rounded-md border border-jr-bordure p-1.5 text-jr-doux hover:bg-jr-eau-pale"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <div className="px-4 py-3 sm:px-5">
          <h3 id="titre-detail-anomalie" className="sr-only">
            Détail de l’anomalie
          </h3>

          <dl>
            <LigneDetail
              libelle="Abonné"
              valeur={`${nomComplet({
                nom: anomalie.abonne_nom,
                prenom: anomalie.abonne_prenom,
              })} — référence ${anomalie.numero_abonne || '—'}`}
            />
            <LigneDetail
              libelle="Compteur"
              valeur={`${libelleCompteur(typeCompteur(anomalie))} — ${anomalie.numero_compteur || '—'}`}
            />
            <LigneDetail libelle="Relevé concerné" valeur={`#${anomalie.releve_id}`} />
            <LigneDetail libelle="Ancien index" valeur={formatNombre(anomalie.ancien_index)} />
            <LigneDetail libelle="Nouvel index" valeur={formatNombre(anomalie.nouvel_index)} />
            <LigneDetail libelle="Consommation" valeur={consommation} />
            <LigneDetail
              libelle="Consommation de référence"
              valeur={
                anomalie.valeur_reference === null || anomalie.valeur_reference === undefined
                  ? '—'
                  : `${formatNombre(anomalie.valeur_reference)} ${unite}`
              }
            />
            <LigneDetail
              libelle="Écart constaté"
              valeur={
                anomalie.variation === null || anomalie.variation === undefined
                  ? '—'
                  : `${Number(anomalie.variation) > 0 ? '+' : ''}${Number(anomalie.variation).toLocaleString(
                      'fr-FR',
                      { maximumFractionDigits: 2 }
                    )} %`
              }
            />
            <LigneDetail libelle="Date du relevé" valeur={formatDate(anomalie.date_releve)} />
            <LigneDetail libelle="Date de détection" valeur={formatDate(anomalie.date_detection)} />
            <LigneDetail libelle="Agent signalant" valeur={releve?.saisie_par || '—'} />
            <LigneDetail libelle="Statut actuel" valeur={statut.libelle} />
            <LigneDetail
              libelle="Description / décision"
              valeur={anomalie.commentaire ? anomalie.commentaire : 'Aucune observation enregistrée.'}
            />
            <LigneDetail
              libelle="Seuil de détection"
              valeur={
                anomalie.seuil === null || anomalie.seuil === undefined
                  ? '—'
                  : `${formatNombre(anomalie.seuil)} %`
              }
            />
          </dl>

          {/* Traçabilité réellement disponible dans la base */}
          <section className="mt-4 rounded-md border border-jr-bordure bg-jr-eau-pale/40 p-3">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-jr-faible">
              Suivi enregistré
            </h4>
            <ol className="mt-2 space-y-2 text-sm text-jr-texte">
              <li className="flex gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: 'var(--jr-attention)' }} />
                <span>
                  Détection le <span className="font-semibold">{formatDate(anomalie.date_detection)}</span>
                  {releve?.saisie_par ? ` — relevé saisi par ${releve.saisie_par}` : ''}
                </span>
              </li>
              <li className="flex gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: 'var(--jr-eau)' }} />
                <span>
                  Statut actuel : <span className="font-semibold">{statut.libelle}</span>
                  {anomalie.commentaire ? ` — ${anomalie.commentaire}` : ''}
                </span>
              </li>
            </ol>
            <p className="mt-2 text-xs text-jr-faible">
              Les transitions antérieures de statut ne sont pas historisées dans la base :
              seules la détection, la décision courante et le statut sont conservés.
            </p>
          </section>
        </div>

        <footer className="sticky bottom-0 flex justify-end border-t border-jr-bordure bg-[var(--jr-surface)] px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-jr-bordure px-3.5 py-2 text-sm font-semibold text-jr-doux hover:bg-jr-eau-pale"
          >
            Fermer
          </button>
        </footer>
      </div>
    </div>,
    document.body
  );
}

/* =========================================================
   COMPOSANT PRINCIPAL
========================================================= */

function RelevesParMois({
  releves = [],
  anomalies = null,
  anomaliesParReleve = null,
  renderActions = null,
  onDetail = null,
  moisAutorises = MOIS_ORDRE,
}) {
  const sections = useMemo(
    () =>
      construireOrganisation(releves).filter(
        (section) => !moisAutorises || moisAutorises.includes(section.mois)
      ),
    [releves, moisAutorises]
  );

  const [moisActif, setMoisActif] = useState('');
  const [ouverts, setOuverts] = useState(() => new Set());
  const [anomalieOuverte, setAnomalieOuverte] = useState(null);

  /* Les pages peuvent fournir une liste plate d'anomalies : on la regroupe
     alors par relevé, sans jamais fusionner deux anomalies distinctes. */
  const mapAnomalies = useMemo(() => {
    if (anomaliesParReleve instanceof Map) return anomaliesParReleve;
    if (!Array.isArray(anomalies)) return null;

    const map = new Map();

    anomalies.forEach((anomalie) => {
      const id = Number(anomalie?.releve_id);
      if (!Number.isInteger(id)) return;
      if (!map.has(id)) map.set(id, []);
      map.get(id).push(anomalie);
    });

    return map;
  }, [anomalies, anomaliesParReleve]);

  const releveParId = useMemo(() => {
    const map = new Map();
    (Array.isArray(releves) ? releves : []).forEach((releve) => {
      map.set(Number(releve.id), releve);
    });
    return map;
  }, [releves]);

  /* Le mois sélectionné suit les données : mois le plus récent disponible. */
  useEffect(() => {
    if (!sections.length) {
      if (moisActif) setMoisActif('');
      return;
    }

    if (!sections.some((section) => section.mois === moisActif)) {
      setMoisActif(sections[sections.length - 1].mois);
    }
  }, [sections, moisActif]);

  const section = sections.find((item) => item.mois === moisActif) || null;
  const resume = useMemo(
    () => (section ? resumeSection(section.releves, mapAnomalies) : null),
    [section, mapAnomalies]
  );

  const basculerAbonne = (cle) => {
    setOuverts((precedent) => {
      const suivant = new Set(precedent);
      if (suivant.has(cle)) suivant.delete(cle);
      else suivant.add(cle);
      return suivant;
    });
  };

  const afficherAnomalies = mapAnomalies instanceof Map;
  const afficherActions = Boolean(renderActions || onDetail);

  if (!sections.length) {
    return (
      <div className="px-5 py-10 text-center">
        <p className="text-sm font-semibold text-jr-texte">Aucun relevé à afficher</p>
        <p className="mt-1 text-xs text-jr-faible">
          Modifiez la recherche ou les filtres pour retrouver les relevés enregistrés.
        </p>
      </div>
    );
  }

  return (
    <div>
      {/* Onglets mensuels */}
      <div className="flex flex-wrap gap-2 border-b border-jr-bordure px-4 py-3 sm:px-5">
        {sections.map((item) => {
          const actif = item.mois === moisActif;

          return (
            <button
              key={item.mois}
              type="button"
              aria-pressed={actif}
              onClick={() => setMoisActif(item.mois)}
              className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-colors motion-reduce:transition-none"
              style={
                actif
                  ? {
                      backgroundColor: 'var(--jr-eau)',
                      borderColor: 'var(--jr-eau)',
                      color: '#ffffff',
                    }
                  : {
                      borderColor: 'var(--jr-bordure)',
                      color: 'var(--jr-texte-doux)',
                    }
              }
            >
              {MOIS_COURTS[item.mois] || item.mois}
              <span
                className="text-xs tabular-nums"
                style={{ opacity: actif ? 0.85 : 0.7 }}
              >
                {formatNombre(item.releves.length)}
              </span>
            </button>
          );
        })}
      </div>

      {section && (
        <div>
          {/* Résumé du mois */}
          {resume && (
            <div className="grid gap-2 border-b border-jr-bordure bg-jr-eau-pale/40 px-4 py-3 text-xs text-jr-doux sm:grid-cols-2 sm:px-5 lg:grid-cols-4">
              <p>
                <span className="font-semibold text-jr-titre">
                  {formatNombre(resume.abonnes)}
                </span>{' '}
                abonné{resume.abonnes > 1 ? 's' : ''} · {formatNombre(resume.compteursEau)}{' '}
                compteur{resume.compteursEau > 1 ? 's' : ''} eau ·{' '}
                {formatNombre(resume.compteursElec)} compteur
                {resume.compteursElec > 1 ? 's' : ''} électricité ·{' '}
                <span className="font-semibold text-jr-titre">
                  {formatNombre(resume.compteursEau + resume.compteursElec)}
                </span>{' '}
                compteur{(resume.compteursEau + resume.compteursElec) > 1 ? 's' : ''} au total
              </p>
              <p>
                <span className="font-semibold text-jr-titre">
                  {formatNombre(resume.initiaux)}
                </span>{' '}
                initial{resume.initiaux > 1 ? 'aux' : ''} ·{' '}
                <span className="font-semibold text-jr-titre">
                  {formatNombre(resume.periodiques)}
                </span>{' '}
                périodique{resume.periodiques > 1 ? 's' : ''}
              </p>
              <p>
                Consommations calculées :{' '}
                <span className="font-semibold text-jr-titre">
                  {formatNombre(resume.calculees)}
                </span>{' '}
                · non calculées :{' '}
                <span className="font-semibold text-jr-titre">
                  {formatNombre(resume.nonCalculees)}
                </span>
              </p>
              <p className="lg:text-right">
                Eau : {formatNombre(Number(resume.consoEau.toFixed(2)))} m³ · Électricité :{' '}
                {formatNombre(Number(resume.consoElec.toFixed(2)))} kWh
              </p>

              {afficherAnomalies && (
                <p className="sm:col-span-2 lg:col-span-4">
                  Anomalies :{' '}
                  <span className="font-semibold text-jr-titre">
                    {formatNombre(resume.anomalies)}
                  </span>{' '}
                  · à vérifier : {formatNombre(resume.parStatut.NOUVELLE)} · en cours :{' '}
                  {formatNombre(resume.parStatut.EN_COURS)} · vérifiées :{' '}
                  {formatNombre(resume.parStatut.VERIFIEE)} · résolues :{' '}
                  {formatNombre(resume.parStatut.RESOLUE)}
                </p>
              )}
            </div>
          )}

          {/* Groupes d'abonnés */}
          <div className="divide-y divide-jr-bordure">
            {section.abonnes.map((abonne) => {
              const cle = `${section.mois}:${abonne.id}`;
              const ouvert = ouverts.has(cle);
              const nombreReleves = abonne.compteurs.reduce(
                (total, compteur) => total + compteur.releves.length,
                0
              );

              const anomaliesAbonne = afficherAnomalies
                ? new Set(
                    abonne.compteurs.flatMap((compteur) =>
                      compteur.releves.flatMap((releve) =>
                        (mapAnomalies.get(Number(releve.id)) || []).map((anomalie) =>
                          String(anomalie.id)
                        )
                      )
                    )
                  )
                : null;

              return (
                <div key={abonne.id}>
                  <button
                    type="button"
                    onClick={() => basculerAbonne(cle)}
                    aria-expanded={ouvert}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-jr-eau-pale/50 motion-reduce:transition-none sm:px-5"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      {ouvert ? (
                        <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-jr-faible" />
                      ) : (
                        <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-jr-faible" />
                      )}

                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-jr-texte">
                          {nomComplet(abonne)}
                        </span>
                        <span className="mt-0.5 block font-mono text-xs tabular-nums text-jr-faible">
                          Référence {abonne.reference || '—'} · identifiant {abonne.id}
                        </span>
                      </span>
                    </span>

                    <span className="shrink-0 text-right text-xs text-jr-faible">
                      {abonne.compteurs.length} compteur{abonne.compteurs.length > 1 ? 's' : ''} ·{' '}
                      {nombreReleves} relevé{nombreReleves > 1 ? 's' : ''}
                      {anomaliesAbonne && anomaliesAbonne.size > 0 && (
                        <>
                          {' · '}
                          <span className="font-semibold" style={{ color: 'var(--jr-attention)' }}>
                            {anomaliesAbonne.size} anomalie{anomaliesAbonne.size > 1 ? 's' : ''}
                          </span>
                        </>
                      )}
                    </span>
                  </button>

                  {ouvert && (
                    <div className="space-y-4 bg-[var(--jr-surface)] px-4 pb-5 pt-1 sm:px-5">
                      {abonne.compteurs.map((compteur) => {
                        const type = compteur.type;
                        const eau = type === 'EAU';

                        return (
                          <section
                            key={compteur.id}
                            className="overflow-hidden rounded-md border border-jr-bordure"
                          >
                            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-jr-bordure bg-jr-eau-pale/60 px-3 py-2.5">
                              <p className="flex items-center gap-2 text-sm font-semibold text-jr-titre">
                                {eau ? (
                                  <Droplets size={16} aria-hidden="true" style={{ color: 'var(--jr-eau)' }} />
                                ) : (
                                  <Zap size={16} aria-hidden="true" style={{ color: 'var(--jr-elec)' }} />
                                )}
                                {libelleCompteur(type)} — {compteur.numero || `#${compteur.id}`}
                              </p>
                              <p className="text-xs text-jr-faible">
                                {compteur.releves.length} relevé{compteur.releves.length > 1 ? 's' : ''} ce mois
                              </p>
                            </header>

                            <div className="overflow-x-auto">
                              <table className="min-w-full text-sm">
                                <thead className="text-left text-[11px] uppercase tracking-wider text-jr-faible">
                                  <tr>
                                    <th className="whitespace-nowrap px-3 py-2 font-semibold">Référence</th>
                                    <th className="whitespace-nowrap px-3 py-2 font-semibold">Type</th>
                                    <th className="whitespace-nowrap px-3 py-2 text-right font-semibold">Ancien index</th>
                                    <th className="whitespace-nowrap px-3 py-2 text-right font-semibold">Nouvel index</th>
                                    <th className="whitespace-nowrap px-3 py-2 text-right font-semibold">Consommation</th>
                                    <th className="whitespace-nowrap px-3 py-2 font-semibold">Date</th>
                                    <th className="whitespace-nowrap px-3 py-2 font-semibold">Agent</th>
                                    {afficherAnomalies && (
                                      <th className="whitespace-nowrap px-3 py-2 font-semibold">Anomalie</th>
                                    )}
                                    {afficherActions && (
                                      <th className="whitespace-nowrap px-3 py-2 text-right font-semibold">Détail</th>
                                    )}
                                  </tr>
                                </thead>

                                <tbody className="divide-y divide-jr-bordure">
                                  {compteur.releves.map((releve) => {
                                    const initial = estInitial(releve);
                                    const anomaliesReleve = afficherAnomalies
                                      ? mapAnomalies.get(Number(releve.id)) || []
                                      : [];
                                    const anomalie = anomaliesReleve[0] || null;

                                    return (
                                      <tr key={releve.id} className="align-middle hover:bg-jr-eau-pale/40">
                                        <td className="whitespace-nowrap px-3 py-2 font-semibold text-jr-texte">
                                          #{releve.id}
                                        </td>

                                        <td className="whitespace-nowrap px-3 py-2">
                                          <span
                                            className="inline-flex rounded-md border px-2 py-1 text-xs font-semibold"
                                            style={
                                              initial
                                                ? {
                                                    borderColor: 'var(--jr-bordure)',
                                                    color: 'var(--jr-texte-doux)',
                                                  }
                                                : {
                                                    borderColor: 'var(--jr-eau)',
                                                    color: 'var(--jr-lien)',
                                                  }
                                            }
                                          >
                                            {initial ? 'Index initial' : 'Relevé périodique'}
                                          </span>
                                        </td>

                                        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-jr-doux">
                                          {initial || releve.ancien_index === null || releve.ancien_index === undefined
                                            ? '—'
                                            : formatNombre(releve.ancien_index)}
                                        </td>

                                        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-jr-doux">
                                          {formatNombre(releve.nouvel_index)}
                                        </td>

                                        <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-jr-texte">
                                          {releve.consommation === null || releve.consommation === undefined ? (
                                            <span className="text-xs font-normal text-jr-faible">Non calculée</span>
                                          ) : (
                                            <>
                                              {formatNombre(releve.consommation)}{' '}
                                              <span className="text-xs font-normal text-jr-faible">
                                                {uniteDe(releve)}
                                              </span>
                                            </>
                                          )}
                                        </td>

                                        <td className="whitespace-nowrap px-3 py-2 tabular-nums text-jr-doux">
                                          {formatDate(releve.date_releve)}
                                        </td>

                                        <td className="whitespace-nowrap px-3 py-2 text-jr-doux">
                                          {releve.saisie_par || '—'}
                                        </td>

                                        {afficherAnomalies && (
                                          <td className="px-3 py-2">
                                            {!anomalie ? (
                                              <span className="whitespace-nowrap text-xs text-jr-faible">
                                                Aucune anomalie
                                              </span>
                                            ) : (
                                              <button
                                                type="button"
                                                onClick={() => setAnomalieOuverte(anomalie)}
                                                aria-label={`Consulter l’anomalie ${typeAnomalie(
                                                  anomalie.type_anomalie
                                                )} du relevé #${releve.id}`}
                                                className="group inline-flex max-w-[15rem] flex-col items-start gap-1 rounded-md px-1 py-0.5 text-left"
                                              >
                                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-jr-texte group-hover:underline">
                                                  <TriangleAlert
                                                    size={13}
                                                    aria-hidden="true"
                                                    style={{ color: 'var(--jr-attention)' }}
                                                  />
                                                  {typeAnomalie(anomalie.type_anomalie)}
                                                  {anomaliesReleve.length > 1 && (
                                                    <span className="text-jr-faible">×{anomaliesReleve.length}</span>
                                                  )}
                                                </span>
                                                <span
                                                  className={`inline-flex rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${statutAnomalie(anomalie.statut).classe}`}
                                                >
                                                  {statutAnomalie(anomalie.statut).libelle}
                                                </span>
                                              </button>
                                            )}
                                          </td>
                                        )}

                                        {afficherActions && (
                                          <td className="whitespace-nowrap px-3 py-2 text-right">
                                            {renderActions ? (
                                              renderActions(releve)
                                            ) : (
                                              <button
                                                type="button"
                                                onClick={() => onDetail(releve)}
                                                aria-label={`Consulter le relevé #${releve.id}`}
                                                className="inline-flex items-center gap-1.5 rounded-md border border-jr-bordure px-2.5 py-1.5 text-xs font-semibold text-jr-doux transition hover:bg-jr-eau-pale hover:text-jr-lien"
                                              >
                                                <Eye size={14} aria-hidden="true" />
                                                Voir
                                              </button>
                                            )}
                                          </td>
                                        )}
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </section>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {anomalieOuverte && (
        <DetailAnomalie
          anomalie={anomalieOuverte}
          releve={releveParId.get(Number(anomalieOuverte.releve_id)) || null}
          onClose={() => setAnomalieOuverte(null)}
        />
      )}
    </div>
  );
}

export default RelevesParMois;
