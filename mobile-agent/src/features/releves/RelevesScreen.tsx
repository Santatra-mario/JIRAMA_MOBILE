
import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import {
  fetchAgentCompteurs,
  fetchAgentReleves,
  updateAgentReleve,
} from '../../api/agentService';

import {
  DataCard,
  EmptyBlock,
  ErrorBlock,
  FieldRow,
  FilterRow,
  FormField,
  LoadingBlock,
  PageContainer,
  PageHeading,
  Panel,
  PrimaryButton,
  SecondaryButton,
} from '../../components/AgentUI';

import { useAuth } from '../../auth/AuthContext';

import type {
  AgentCompteur,
  AgentReleve,
} from '../../types/agent';

import { COLORS } from '../../theme/colors';

/* =========================================================
   TYPES
========================================================= */

type TypeFilter = 'TOUS' | 'EAU' | 'ELECTRICITE';

type EditForm = {
  id: number;
  type_releve: string;
  date_releve: string;
  date_ancien_releve: string;
  ancien_index: string;
  nouvel_index: string;
  observation: string;
};

/* =========================================================
   OUTILS LOCAUX
========================================================= */

function safeText(value: unknown): string {
  return String(value ?? '');
}

function toInputDate(value: unknown): string {
  if (!value) return '';

  const text = String(value);

  return text.length >= 10 ? text.slice(0, 10) : text;
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function formatNumber(value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }

  const numberValue = Number(value);

  return Number.isFinite(numberValue)
    ? numberValue.toLocaleString('fr-FR', {
        maximumFractionDigits: 2,
      })
    : String(value);
}

function formatDate(value: unknown): string {
  if (!value) return '—';

  const date = new Date(String(value));

  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString('fr-FR');
}

/* =========================================================
   ÉCRAN RELEVÉS
========================================================= */

export default function RelevesScreen({
  onCreate,
}: {
  onCreate: (compteur: AgentCompteur) => void;
}) {
  const { user } = useAuth();

  /* -------------------------------------------------------
     ÉTATS
  ------------------------------------------------------- */

  const [items, setItems] = useState<AgentReleve[]>([]);
  const [compteurs, setCompteurs] = useState<AgentCompteur[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('TOUS');

  const [showCounterPicker, setShowCounterPicker] = useState(false);
  const [counterSearch, setCounterSearch] = useState('');

  const [editItem, setEditItem] = useState<EditForm | null>(null);
  const [editError, setEditError] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  const [pdfBusyId, setPdfBusyId] = useState<number | null>(null);

  /* -------------------------------------------------------
     CHARGEMENT DES DONNÉES
  ------------------------------------------------------- */

  const load = useCallback(async (refresh = false) => {
    setError('');

    if (refresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const [readings, meters] = await Promise.all([
        fetchAgentReleves(),
        fetchAgentCompteurs(),
      ]);

      setItems(Array.isArray(readings) ? readings : []);
      setCompteurs(Array.isArray(meters) ? meters : []);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Impossible de charger les relevés.';

      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /* -------------------------------------------------------
     FILTRAGE DES RELEVÉS
  ------------------------------------------------------- */

  const visible = useMemo(() => {
    const safeItems = Array.isArray(items) ? items : [];
    const query = search.trim().toLowerCase();

    return safeItems.filter((item) => {
      const searchableText = [
        item?.numero_compteur,
        item?.numero_abonne,
        item?.abonne_nom,
        item?.abonne_prenom,
        item?.type_releve,
        item?.observation,
        item?.id,
      ]
        .map(safeText)
        .join(' ')
        .toLowerCase();

      const matchesSearch =
        !query || searchableText.includes(query);

      const matchesType =
        typeFilter === 'TOUS' ||
        safeText(item?.type_compteur).toUpperCase() === typeFilter;

      return matchesSearch && matchesType;
    });
  }, [items, search, typeFilter]);

  /* -------------------------------------------------------
     FILTRAGE DES COMPTEURS
  ------------------------------------------------------- */

  const filteredCounters = useMemo(() => {
    const safeCounters = Array.isArray(compteurs) ? compteurs : [];
    const query = counterSearch.trim().toLowerCase();

    return safeCounters.filter((item) => {
      const searchableText = [
        item?.numero_compteur,
        item?.numero_abonne,
        item?.abonne_nom,
        item?.abonne_prenom,
      ]
        .map(safeText)
        .join(' ')
        .toLowerCase();

      return !query || searchableText.includes(query);
    });
  }, [compteurs, counterSearch]);

  /* -------------------------------------------------------
     OUVERTURE DU FORMULAIRE DE CORRECTION
  ------------------------------------------------------- */

  const beginEdit = (item: AgentReleve) => {
    setEditError('');

    setEditItem({
      id: Number(item.id),
      type_releve: safeText(item.type_releve).toUpperCase(),
      date_releve: toInputDate(item.date_releve),
      date_ancien_releve: toInputDate(item.date_ancien_releve),

      ancien_index:
        item.ancien_index === null ||
        item.ancien_index === undefined
          ? ''
          : String(item.ancien_index),

      nouvel_index: safeText(item.nouvel_index),
      observation: safeText(item.observation),
    });
  };

  /* -------------------------------------------------------
     ENREGISTREMENT DE LA CORRECTION
  ------------------------------------------------------- */

  const saveCorrection = async () => {
    if (!editItem || editSaving) {
      return;
    }

    setEditError('');

    const rawNewIndex = editItem.nouvel_index
      .trim()
      .replace(',', '.');

    const newIndex = Number(rawNewIndex);

    if (
      rawNewIndex === '' ||
      !Number.isFinite(newIndex) ||
      newIndex < 0
    ) {
      setEditError(
        'Le nouvel index doit être un nombre positif ou nul.'
      );
      return;
    }

    if (!isValidDate(editItem.date_releve)) {
      setEditError(
        'La date du relevé enregistré est invalide.'
      );
      return;
    }

    if (editItem.type_releve !== 'INITIAL') {
      if (!isValidDate(editItem.date_ancien_releve)) {
        setEditError(
          'La date du relevé précédent est obligatoire et doit être valide.'
        );
        return;
      }

      if (editItem.date_ancien_releve >= editItem.date_releve) {
        setEditError(
          'La date précédente doit être antérieure à la date du relevé actuel.'
        );
        return;
      }

      if (editItem.ancien_index.trim() !== '') {
        const oldIndex = Number(
          editItem.ancien_index.trim().replace(',', '.')
        );

        if (
          Number.isFinite(oldIndex) &&
          newIndex < oldIndex
        ) {
          setEditError(
            'Le nouvel index ne peut pas être inférieur à l’ancien index enregistré.'
          );
          return;
        }
      }
    }

    setEditSaving(true);

    try {
      await updateAgentReleve(editItem.id, {
        date_releve: editItem.date_releve,

        ...(editItem.type_releve !== 'INITIAL'
          ? {
              date_ancien_releve: editItem.date_ancien_releve,
            }
          : {}),

        nouvel_index: newIndex,
        observation: editItem.observation.trim() || null,
      });

      setEditItem(null);
      setNotice('Correction enregistrée par le serveur.');

      await load(true);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Le serveur a refusé la correction du relevé.';

      setEditError(message);
    } finally {
      setEditSaving(false);
    }
  };

  /* -------------------------------------------------------
     EXPORT ET PARTAGE PDF — FACTURE JIRAMA (modèle officiel)
  ------------------------------------------------------- */

  const exportPdf = async (item: AgentReleve) => {
    const releveId = Number(item.id);

    if (!Number.isSafeInteger(releveId) || releveId <= 0) {
      setError('Identifiant du relevé invalide : impossible de générer le PDF.');
      return;
    }

    setPdfBusyId(releveId);
    setError('');
    setNotice('');

    try {
      // Récupération des relevés et compteurs réels de l'agent pour reconstituer
      // la facture combinée EAU + ÉLECTRICITÉ du même abonné et de la même période.
      const [allReleves, allCompteurs] = await Promise.all([
        fetchAgentReleves(),
        fetchAgentCompteurs(),
      ]);

      const safeReleves = Array.isArray(allReleves) ? allReleves : [];
      const safeCompteurs = Array.isArray(allCompteurs) ? allCompteurs : [];

      const normalizeType = (value: unknown) =>
        String(value || '').trim().toUpperCase();

      const isSameAbonne = (candidate: AgentReleve) => {
        if ((item as any).abonne_id != null && (candidate as any).abonne_id != null) {
          return Number((candidate as any).abonne_id) === Number((item as any).abonne_id);
        }
        return String(candidate.numero_abonne || '') === String(item.numero_abonne || '');
      };

      const dateReleve = toInputDate(item.date_releve);
      const periodeFacture = dateReleve.slice(0, 7);

      const relevesMemePeriode = safeReleves.filter(
        (candidate) =>
          isSameAbonne(candidate) &&
          toInputDate(candidate.date_releve).slice(0, 7) === periodeFacture,
      );
      if (!relevesMemePeriode.some((candidate) => Number(candidate.id) === releveId)) {
        relevesMemePeriode.push(item);
      }

      const latestByType = (type: string) =>
        relevesMemePeriode
          .filter(
            (candidate) =>
              normalizeType(candidate.type_compteur) === type,
          )
          .sort((a, b) => {
            const dateDiff = toInputDate(b.date_releve).localeCompare(
              toInputDate(a.date_releve),
            );
            return dateDiff || Number(b.id || 0) - Number(a.id || 0);
          })[0] || null;

      const elec = latestByType('ELECTRICITE') as AgentReleve | null;
      const eau = latestByType('EAU') as AgentReleve | null;

      const compteursAbonne = safeCompteurs.filter((candidate) => {
        if ((item as any).abonne_id != null && (candidate as any).abonne_id != null) {
          return Number((candidate as any).abonne_id) === Number((item as any).abonne_id);
        }
        return String(candidate.numero_abonne || '') === String(item.numero_abonne || '');
      });
      const typesCompteurs = new Set(
        compteursAbonne.map((candidate) =>
          normalizeType(candidate.type_compteur || candidate.type),
        ),
      );
      const possedeElectricite = typesCompteurs.has('ELECTRICITE');
      const possedeEau = typesCompteurs.has('EAU');

      if (possedeElectricite && !elec) {
        throw new Error(
          `Facture non générée : le relevé électricité est absent pour ${periodeFacture}.`,
        );
      }
      if (possedeEau && !eau) {
        throw new Error(
          `Facture non générée : le relevé eau est absent pour ${periodeFacture}.`,
        );
      }
      if (!elec && !eau) {
        throw new Error('Facture non générée : aucun relevé valide trouvé pour cet abonné et cette période.');
      }

      // Constantes de facturation existantes (mêmes que l'application web).
      const PRIX_ELEC = 340;
      const PRIX_EAU = 415;
      const SOUS_TOTAL_ELEC = 49999.6;
      const SOUS_TOTAL_EAU = 7920.0;
      const TOTAL_ELEC = 55236.26;
      const TOTAL_EAU = 8025.83;
      const MONTANT_FACTURE = (elec ? TOTAL_ELEC : 0) + (eau ? TOTAL_EAU : 0);

      const elecConso = Number(elec?.consommation || 0);
      const eauConso = Number(eau?.consommation || 0);

      const calcJours = (start?: string | null, end?: string | null) => {
        if (!start || !end) return null;
        const s = new Date(`${String(start).slice(0, 10)}T00:00:00`);
        const e = new Date(`${String(end).slice(0, 10)}T00:00:00`);
        if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
        const d = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
        return d >= 0 ? d : null;
      };

      const fmt = (v: unknown) =>
        Number(v || 0).toLocaleString('fr-FR', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });

      const fmtInt = (v: unknown) =>
        Number(v || 0).toLocaleString('fr-FR', { maximumFractionDigits: 0 });

      const abonnement = item.numero_abonne || 'Non renseigné';
      const nomAbonne =
        [item.abonne_prenom, item.abonne_nom].filter(Boolean).join(' ') ||
        'Non renseigné';
      const adresse = (item as any).abonne_adresse || 'Non renseignée';
      const referenceEncaissement = (item as any).reference_encaissement ||
        String(abonnement).slice(-4) || '—';
      const moisFacture = new Date(`${dateReleve || new Date().toISOString().slice(0, 10)}T00:00:00`).toLocaleDateString('fr-FR', {
        month: 'long',
        year: 'numeric',
      });

      const referenceAbonnePDF = String((item as any).abonne_id || abonnement)
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(-12) || 'ABONNE';
      const factureNumero = `REL-${periodeFacture.replace('-', '')}-${referenceAbonnePDF}`;

      // Historique réel : 3 dernières périodes du même abonné.
      const historique = safeReleves
        .filter(isSameAbonne)
        .sort((a, b) =>
          toInputDate(b.date_releve).localeCompare(toInputDate(a.date_releve)),
        )
        .reduce<Record<string, { periode: string; elec: number; eau: number }>>(
          (acc, r) => {
            const p = toInputDate(r.date_releve).slice(0, 7);
            if (!acc[p]) acc[p] = { periode: p, elec: 0, eau: 0 };
            const t = normalizeType(r.type_compteur);
            const c = Number(r.consommation || 0);
            if (t === 'ELECTRICITE') acc[p].elec += c;
            if (t === 'EAU') acc[p].eau += c;
            return acc;
          },
          {},
        );
      const historiqueRows = Object.values(historique).slice(0, 3);

      const data = {
        factureNumero,
        moisFacture,
        dateReleve,
        nomAbonne,
        abonnement,
        adresse,
        referenceEncaissement,
        numeroClient: (item as any).numero_client || abonnement,
        tva: (item as any).tva || 'Frappé partiellement',
        commune: (item as any).commune || 'C.U. ANTSIRABE I',
        categorie: (item as any).categorie || (item as any).categorie_abonne || 'Particulier',
        tarifElec: '20 Économique',
        tarifEau: '50',
        ps: (item as any).puissance_souscrite || '2,2',
        diametre: (item as any).diametre_compteur || '15',
        elec: elec
          ? {
              dateNouvel: toInputDate(elec.date_releve),
              indexNouvel: elec.nouvel_index,
              dateAncien: toInputDate(elec.date_ancien_releve),
              indexAncien: elec.ancien_index,
              conso: elecConso,
              jours: calcJours(elec.date_ancien_releve, elec.date_releve),
              coeff: 1,
              qty: elecConso,
              prixUnit: PRIX_ELEC,
              montant: elecConso * PRIX_ELEC,
            }
          : null,
        eau: eau
          ? {
              dateNouvel: toInputDate(eau.date_releve),
              indexNouvel: eau.nouvel_index,
              dateAncien: toInputDate(eau.date_ancien_releve),
              indexAncien: eau.ancien_index,
              conso: eauConso,
              jours: calcJours(eau.date_ancien_releve, eau.date_releve),
              coeff: 1,
              qty: eauConso,
              prixUnit: PRIX_EAU,
              montant: eauConso * PRIX_EAU,
            }
          : null,
        possedeElectricite,
        possedeEau,
        sousTotalJiramaElec: SOUS_TOTAL_ELEC,
        sousTotalJiramaEau: SOUS_TOTAL_EAU,
        taxeCommunaleElec: 1060.8,
        taxeCommunaleEau: 83.0,
        surtaxeElec: 194.48,
        surtaxeEau: 0,
        fondsElec: 442.0,
        fondsEau: 22.83,
        redevanceAssainElec: 0,
        redevanceAssainEau: 0,
        sousTotalTaxesElec: 1697.28,
        sousTotalTaxesEau: 105.83,
        tvaElec: 3539.38,
        tvaEau: 0,
        totalElec: TOTAL_ELEC,
        totalEau: TOTAL_EAU,
        montantFacture: MONTANT_FACTURE,
        montantDejaPaye: null,
        netAPayer: MONTANT_FACTURE,
        montantEnLettres: null as string | null,
        historiqueRows,
        fmt,
        fmtInt,
      };

      // Montant en lettres.
      const nombreEnLettres = (nombre: number): string => {
        const CHIFFRES = ['ZÉRO', 'UN', 'DEUX', 'TROIS', 'QUATRE', 'CINQ', 'SIX', 'SEPT', 'HUIT', 'NEUF', 'DIX', 'ONZE', 'DOUZE', 'TREIZE', 'QUATORZE', 'QUINZE', 'SEIZE', 'DIX-SEPT', 'DIX-HUIT', 'DIX-NEUF'];
        const DIZAINES = ['', '', 'VINGT', 'TRENTE', 'QUARANTE', 'CINQUANTE', 'SOIXANTE', 'SOIXANTE', 'QUATRE-VINGT', 'QUATRE-VINGT'];
        const n = Math.floor(Math.abs(nombre));
        if (n < 20) return CHIFFRES[n];
        if (n < 100) {
          const d = Math.floor(n / 10);
          const u = n % 10;
          if (n === 71) return 'SOIXANTE ET ONZE';
          if (d === 7 || d === 9) return `${DIZAINES[d]}-${CHIFFRES[10 + u]}`;
          if (u === 0) return d === 8 ? 'QUATRE-VINGTS' : DIZAINES[d];
          if (u === 1 && d !== 8) return `${DIZAINES[d]} ET UN`;
          return `${DIZAINES[d]}-${CHIFFRES[u]}`;
        }
        if (n < 1000) {
          const c = Math.floor(n / 100);
          const r = n % 100;
          const tete = c === 1 ? 'CENT' : `${CHIFFRES[c]} CENT`;
          if (r === 0) return c === 1 ? 'CENT' : `${tete}S`;
          return `${tete} ${nombreEnLettres(r)}`;
        }
        if (n < 1000000) {
          const m = Math.floor(n / 1000);
          const r = n % 1000;
          const tete = m === 1 ? 'MILLE' : `${nombreEnLettres(m)} MILLE`;
          return r === 0 ? tete : `${tete} ${nombreEnLettres(r)}`;
        }
        const mi = Math.floor(n / 1000000);
        const r = n % 1000000;
        const tete = mi === 1 ? 'UN MILLION' : `${nombreEnLettres(mi)} MILLIONS`;
        return r === 0 ? tete : `${tete} ${nombreEnLettres(r)}`;
      };
      const entier = Math.floor(data.netAPayer);
      const centimes = Math.round((data.netAPayer - entier) * 100);
      let texteLettres = nombreEnLettres(entier);
      if (centimes > 0) {
        texteLettres += ` ARIARY ${centimes < 10 ? `ZÉRO ${['ZÉRO','UN','DEUX','TROIS','QUATRE','CINQ','SIX','SEPT','HUIT','NEUF'][centimes]}` : nombreEnLettres(centimes)}`;
      } else {
        texteLettres += ' ARIARY';
      }
      data.montantEnLettres = `***${texteLettres}***`;

      const html = buildReleveHtml(data);

      if (!html.trim()) {
        throw new Error('Le contenu du relevé est vide.');
      }

      let shared = false;
      try {
        const shareAvailable = await Sharing.isAvailableAsync();
        if (shareAvailable) {
          const file = await Print.printToFileAsync({ html, base64: false });
          const pdfUri = typeof file?.uri === 'string' ? file.uri.trim() : '';
          if (!pdfUri || !pdfUri.startsWith('file://')) {
            throw new Error('Expo Print n’a pas fourni une URI de fichier PDF valide.');
          }
          await Sharing.shareAsync(pdfUri, {
            mimeType: 'application/pdf',
            dialogTitle: `Facture JIRAMA REL-${releveId}`,
            UTI: 'com.adobe.pdf',
          });
          shared = true;
          setNotice(`Le PDF de la facture REL-${releveId} est prêt à être partagé.`);
        }
      } catch (shareError: unknown) {
        console.warn('Partage du PDF impossible, ouverture de l’impression :', shareError);
      }

      if (!shared) {
        await Print.printAsync({ html });
        setNotice(
          `Fenêtre d’impression ouverte pour REL-${releveId}. Choisissez « Enregistrer au format PDF » pour conserver le document.`,
        );
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Impossible de générer ou d’ouvrir le PDF du relevé.';
      setError(message);
    } finally {
      setPdfBusyId(null);
    }
  };

  /* -------------------------------------------------------
     CHARGEMENT INITIAL
  ------------------------------------------------------- */

  if (loading && items.length === 0) {
    return <LoadingBlock label="Chargement des relevés…" />;
  }

  /* -------------------------------------------------------
     AFFICHAGE PRINCIPAL
  ------------------------------------------------------- */

  return (
    <PageContainer
      refreshing={refreshing}
      onRefresh={() => void load(true)}
    >
      <PageHeading
        eyebrow="Saisie et historique des index"
        title="Relevés"
        subtitle="Historique des relevés enregistrés et accès à la saisie d’un index physique."
        right={
          <Text style={styles.total}>
            {visible.length} / {items.length}
          </Text>
        }
      />

      {!!error && (
        <ErrorBlock
          message={error}
          onRetry={() => void load(true)}
        />
      )}

      {!!notice && (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{notice}</Text>

          <Pressable onPress={() => setNotice('')}>
            <Text style={styles.noticeClose}>✕</Text>
          </Pressable>
        </View>
      )}

      <PrimaryButton
        label="＋ Saisir un nouvel index"
        onPress={() =>
          setShowCounterPicker((value) => !value)
        }
      />

      {/* SÉLECTION DU COMPTEUR */}

      {showCounterPicker && (
        <Panel title="Choisir le compteur à relever">
          <TextInput
            value={counterSearch}
            onChangeText={setCounterSearch}
            placeholder="Rechercher un compteur ou un abonné…"
            placeholderTextColor={COLORS.subtle}
            style={styles.search}
          />

          {filteredCounters.slice(0, 30).map((counter) => (
            <Pressable
              key={counter.id}
              onPress={() => {
                setShowCounterPicker(false);
                setCounterSearch('');
                onCreate(counter);
              }}
              style={styles.counterOption}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.counterName}>
                  {counter.numero_compteur || 'Compteur sans numéro'}
                </Text>

                <Text style={styles.counterSub}>
                  {counter.numero_abonne || '—'} ·{' '}
                  {[
                    counter.abonne_prenom,
                    counter.abonne_nom,
                  ]
                    .filter(Boolean)
                    .join(' ')}
                </Text>
              </View>

              <Text style={styles.arrow}>Ouvrir →</Text>
            </Pressable>
          ))}

          {filteredCounters.length === 0 && (
            <Text style={styles.emptyText}>
              Aucun compteur correspondant.
            </Text>
          )}
        </Panel>
      )}

      {/* RECHERCHE DES RELEVÉS */}

      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder="Rechercher compteur, abonné, observation…"
        placeholderTextColor={COLORS.subtle}
        style={styles.search}
      />

      <FilterRow
        value={typeFilter}
        onChange={(value) =>
          setTypeFilter(value as TypeFilter)
        }
        items={[
          { value: 'TOUS', label: 'Tous les types' },
          { value: 'EAU', label: 'Eau' },
          { value: 'ELECTRICITE', label: 'Électricité' },
        ]}
      />

      {/* LISTE DES RELEVÉS */}

      {visible.length === 0 ? (
        <EmptyBlock
          title="Aucun relevé"
          message="Aucun relevé ne correspond à la recherche ou aux filtres."
        />
      ) : (
        visible.map((item) => {
          const canEdit =
            Number(item.created_by) === Number(user?.id);

          return (
            <DataCard
              key={item.id}
              title={`Compteur ${item.numero_compteur || '—'}`}
              subtitle={`${
                [
                  item.abonne_prenom,
                  item.abonne_nom,
                ]
                  .filter(Boolean)
                  .join(' ') || 'Abonné'
              } · ${item.numero_abonne || '—'}`}
              badge={item.type_releve || 'RELEVE'}
            >
              <FieldRow
                label="Date du relevé"
                value={formatDate(item.date_releve)}
              />

              <FieldRow
                label="Date de référence"
                value={formatDate(item.date_ancien_releve)}
              />

              <FieldRow
                label="Ancien index"
                value={formatNumber(item.ancien_index)}
              />

              <FieldRow
                label="Nouvel index"
                value={formatNumber(item.nouvel_index)}
              />

              <FieldRow
                label="Consommation"
                value={
                  item.type_releve === 'INITIAL' ||
                  item.consommation === null ||
                  item.consommation === undefined
                    ? 'Non calculée'
                    : `${formatNumber(item.consommation)} ${
                        item.unite || ''
                      }`
                }
              />

              {!!item.observation && (
                <FieldRow
                  label="Observation"
                  value={item.observation}
                />
              )}

              <Text style={styles.readOnly}>
                Historique consultatif · source : PostgreSQL
              </Text>

              <View style={styles.actionRow}>
                <SecondaryButton
                  label={
                    pdfBusyId === Number(item.id)
                      ? 'Préparation du PDF…'
                      : 'PDF / Relevé'
                  }
                  onPress={() => void exportPdf(item)}
                  disabled={pdfBusyId !== null}
                />

                {canEdit && (
                  <PrimaryButton
                    compact
                    label="Corriger"
                    onPress={() => beginEdit(item)}
                  />
                )}
              </View>
            </DataCard>
          );
        })
      )}

      {/* MODAL DE CORRECTION */}

      <Modal
        visible={!!editItem}
        animationType="slide"
        transparent
        onRequestClose={() => {
          if (!editSaving) {
            setEditItem(null);
          }
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>
                  Corriger le relevé #{editItem?.id}
                </Text>

                <Text style={styles.modalSub}>
                  Seul un relevé créé par votre compte peut être corrigé.
                </Text>
              </View>

              <Pressable
                disabled={editSaving}
                onPress={() => setEditItem(null)}
              >
                <Text style={styles.close}>✕</Text>
              </Pressable>
            </View>

            {editItem && (
              <>
                <Text style={styles.readOnlyNote}>
                  Date du relevé conservée :{' '}
                  {editItem.date_releve || '—'}
                </Text>

                {editItem.type_releve !== 'INITIAL' && (
                  <FormField
                    label="Date du relevé précédent (AAAA-MM-JJ) *"
                    value={editItem.date_ancien_releve}
                    onChangeText={(value) =>
                      setEditItem((current) =>
                        current
                          ? {
                              ...current,
                              date_ancien_releve: value,
                            }
                          : current
                      )
                    }
                    placeholder="2026-10-01"
                  />
                )}

                <FieldRow
                  label="Ancien index · lecture seule"
                  value={editItem.ancien_index || '—'}
                />

                <FormField
                  label="Nouvel index corrigé *"
                  value={editItem.nouvel_index}
                  onChangeText={(value) =>
                    setEditItem((current) =>
                      current
                        ? {
                            ...current,
                            nouvel_index: value.replace(
                              /[^0-9.,]/g,
                              ''
                            ),
                          }
                        : current
                    )
                  }
                  keyboardType="numeric"
                />

                <FormField
                  label="Observation"
                  value={editItem.observation}
                  onChangeText={(value) =>
                    setEditItem((current) =>
                      current
                        ? {
                            ...current,
                            observation: value,
                          }
                        : current
                    )
                  }
                  multiline
                />

                {!!editError && (
                  <ErrorBlock message={editError} />
                )}

                <Text style={styles.readOnlyNote}>
                  L’index de référence est conservé par le Backend.
                  La consommation est recalculée selon l’historique du compteur.
                </Text>

                <View style={styles.modalActions}>
                  <SecondaryButton
                    label="Annuler"
                    onPress={() => setEditItem(null)}
                    disabled={editSaving}
                  />

                  <PrimaryButton
                    label={
                      editSaving
                        ? 'Enregistrement…'
                        : 'Enregistrer la correction'
                    }
                    onPress={() => void saveCorrection()}
                    disabled={editSaving}
                  />
                </View>

                {editSaving && (
                  <ActivityIndicator color={COLORS.blue} />
                )}
              </>
            )}
          </View>
        </View>
      </Modal>
    </PageContainer>
  );
}

/* =========================================================
   GÉNÉRATION DU DOCUMENT HTML PDF
========================================================= */

function buildReleveHtml(data: any): string {
  const escapeHtml = (v: any) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
  const fmt = (v: any) => (data.fmt ? data.fmt(v) : Number(v || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const fmtIndex = (v: any) => (v === null || v === undefined || v === '' ? '—' : Number(v).toLocaleString('fr-FR', { maximumFractionDigits: 3 }));
  const dateFr = (v: string) => { if (!v) return '—'; const d = new Date(`${v}T00:00:00`); if (Number.isNaN(d.getTime())) return '—'; return d.toLocaleDateString('fr-FR'); };
  const e = data.elec; const w = data.eau; const hasElec = !!e; const hasEau = !!w;
  const factureNumero = data.factureNumero; const moisFacture = data.moisFacture;
  const barcodeDigits = String(factureNumero).replace(/[^0-9]/g, '');
  const historiqueHtml = (data.historiqueRows || []).map((h: any) => `<tr><td>${escapeHtml(h.periode)}</td><td>${escapeHtml(String(h.elec))}</td><td>${escapeHtml(String(h.eau))}</td></tr>`).join('');
  const elecTable = hasElec ? `<div class="service-block"><div class="service-title">ELECTRICITE</div><table class="idx-table"><tbody><tr><td>Nouvel index</td><td class="c">${escapeHtml(dateFr(e.dateNouvel))}</td><td class="r">${escapeHtml(fmtIndex(e.indexNouvel))}</td></tr><tr><td>Ancien index</td><td class="c">${escapeHtml(dateFr(e.dateAncien))}</td><td class="r">${escapeHtml(fmtIndex(e.indexAncien))}</td></tr><tr><td>Consommation totale</td><td class="c"></td><td class="r">${escapeHtml(fmt(e.conso))}</td></tr><tr><td>Nombre de jours de consommation</td><td class="c"></td><td class="r">${escapeHtml(String(e.jours ?? '—'))}</td></tr><tr><td>Coefficient de tarification</td><td class="c"></td><td class="r">${escapeHtml(String(e.coeff))}</td></tr></tbody></table><table class="tarif-table"><thead><tr><th>Quantite (kWh)</th><th>Prix unitaire (Ar)</th><th>Montant (Ar)</th></tr></thead><tbody><tr><td class="c">${escapeHtml(fmt(e.qty))}</td><td class="c">${escapeHtml(fmt(e.prixUnit))}</td><td class="r">${escapeHtml(fmt(e.montant))}</td></tr></tbody></table></div>` : '';
  const eauTable = hasEau ? `<div class="service-block"><div class="service-title">EAU</div><table class="idx-table"><tbody><tr><td>Nouvel index</td><td class="c">${escapeHtml(dateFr(w.dateNouvel))}</td><td class="r">${escapeHtml(fmtIndex(w.indexNouvel))}</td></tr><tr><td>Ancien index</td><td class="c">${escapeHtml(dateFr(w.dateAncien))}</td><td class="r">${escapeHtml(fmtIndex(w.indexAncien))}</td></tr><tr><td>Consommation totale</td><td class="c"></td><td class="r">${escapeHtml(fmt(w.conso))}</td></tr><tr><td>Nombre de jours de consommation</td><td class="c"></td><td class="r">${escapeHtml(String(w.jours ?? '—'))}</td></tr><tr><td>Coefficient de tarification</td><td class="c"></td><td class="r">${escapeHtml(String(w.coeff))}</td></tr></tbody></table><table class="tarif-table"><thead><tr><th>Quantite (m3)</th><th>Prix unitaire (Ar)</th><th>Montant (Ar)</th></tr></thead><tbody><tr><td class="c">${escapeHtml(fmt(w.qty))}</td><td class="c">${escapeHtml(fmt(w.prixUnit))}</td><td class="r">${escapeHtml(fmt(w.montant))}</td></tr></tbody></table></div>` : '';
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8" /><title>Facture JIRAMA ${escapeHtml(factureNumero)}</title><style>
  @page { size: A4 portrait; margin: 8mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; background: #fff; color: #1a1a1a; font-size: 10px; }
  .header { display: flex; align-items: center; gap: 8px; border-bottom: 1.5px solid #004e91; padding-bottom: 6px; margin-bottom: 6px; }
  .logo-box { width: 52px; height: 40px; display: flex; flex-direction: column; align-items: center; justify-content: center; }
  .logo-circle { width: 30px; height: 30px; border-radius: 50%; background: #f37021; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 9px; }
  .logo-name { font-size: 8px; font-weight: 700; color: #004e91; margin-top: 2px; }
  .logo-sub { font-size: 6.5px; color: #111; }
  .header-center { flex: 1; text-align: center; }
  .company { font-size: 13px; font-weight: 700; color: #004e91; }
  .company-info { font-size: 7.5px; color: #555; line-height: 1.3; }
  .invoice-bar { display: flex; justify-content: space-between; align-items: center; background: #dce8f5; border: 1px solid #90b4d9; padding: 4px 8px; margin-bottom: 6px; font-size: 10px; font-weight: 700; }
  .info-box { border: 1px solid #90b4d9; padding: 6px 8px; margin-bottom: 6px; }
  .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; }
  .info-row { display: flex; gap: 4px; font-size: 9px; }
  .info-label { color: #444; white-space: nowrap; }
  .info-value { font-weight: 600; }
  .consumption-wrap { border: 1px solid #90b4d9; padding: 6px; margin-bottom: 6px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .service-block { border: 1px solid #90b4d9; }
  .service-title { background: #004e91; color: #fff; text-align: center; font-weight: 700; font-size: 10px; padding: 3px; }
  .idx-table { width: 100%; border-collapse: collapse; }
  .idx-table td { border: 1px solid #90b4d9; padding: 2px 4px; font-size: 9px; }
  .idx-table td:first-child { width: 55%; }
  .idx-table .c { text-align: center; width: 22%; }
  .idx-table .r { text-align: right; width: 23%; font-weight: 600; }
  .tarif-table { width: 100%; border-collapse: collapse; border-top: 1px solid #90b4d9; }
  .tarif-table th { background: #dce8f5; color: #1a1a1a; font-size: 8.5px; text-align: center; padding: 2px 4px; border: 1px solid #90b4d9; }
  .tarif-table td { border: 1px solid #90b4d9; padding: 2px 4px; font-size: 9px; }
  .tarif-table .c { text-align: center; }
  .tarif-table .r { text-align: right; font-weight: 600; }
  .tranches { margin-bottom: 6px; font-size: 9px; }
  .tranche-row { display: flex; justify-content: space-between; padding: 1px 0; }
  .totals { border: 1px solid #90b4d9; margin-bottom: 6px; }
  .totals-row { display: grid; grid-template-columns: 1fr 90px 90px; border-bottom: 1px solid #d0dce9; font-size: 9px; }
  .totals-row:last-child { border-bottom: none; }
  .totals-row .lbl { padding: 2px 6px; }
  .totals-row .v1, .totals-row .v2 { text-align: right; padding: 2px 6px; font-weight: 600; border-left: 1px solid #d0dce9; }
  .totals-row.sub { background: #dce8f5; font-weight: 700; }
  .totals-row.total { background: #004e91; color: #fff; font-weight: 700; }
  .totals-row.total .v1, .totals-row.total .v2 { color: #fff; }
  .net-banner { background: #004e91; color: #fff; text-align: center; padding: 6px; margin-bottom: 4px; }
  .net-banner .net-label { font-size: 11px; font-weight: 700; }
  .net-banner .net-value { font-size: 13px; font-weight: 700; margin: 2px 0; }
  .net-banner .net-letters { font-size: 9px; font-weight: 700; }
  .estime { font-size: 8.5px; margin-bottom: 6px; }
  .history { border: 1px solid #90b4d9; margin-bottom: 6px; }
  .history-title { background: #dce8f5; font-size: 9px; font-weight: 700; padding: 3px 6px; border-bottom: 1px solid #90b4d9; }
  .history-grid { display: grid; grid-template-columns: 1fr 110px; }
  .history-left { padding: 4px 6px; }
  .history-right { border-left: 1px solid #90b4d9; padding: 4px 6px; font-size: 8.5px; }
  .history-table { width: 100%; border-collapse: collapse; font-size: 8.5px; }
  .history-table th, .history-table td { border: 1px solid #90b4d9; padding: 2px 4px; text-align: center; }
  .history-table th { background: #dce8f5; font-weight: 700; }
  .disclaimer { border: 1px solid #90b4d9; padding: 4px 6px; margin-bottom: 6px; font-size: 8px; line-height: 1.3; display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .footer-bar { border: 1px solid #90b4d9; padding: 4px 6px; margin-bottom: 6px; font-size: 8.5px; }
  .footer-bar-row { display: flex; justify-content: space-between; gap: 6px; }
  .barcode { height: 34px; background: repeating-linear-gradient(90deg, #000 0px, #000 2px, #fff 2px, #fff 4px, #000 4px, #000 5px, #fff 5px, #fff 7px, #000 7px, #000 9px, #fff 9px, #fff 11px); margin: 4px 0; border: 1px solid #ccc; }
  .barcode-digits { text-align: center; font-size: 8px; letter-spacing: 2px; }
  .coupon { border-top: 2px dashed #90b4d9; padding-top: 6px; margin-top: 6px; }
  .coupon-title { font-size: 9.5px; font-weight: 700; margin-bottom: 4px; }
  .coupon-row { font-size: 8.5px; margin-bottom: 2px; }
  .coupon-label { font-weight: 600; }
  .watermark { text-align: center; font-size: 16px; color: rgba(200,60,60,0.15); font-weight: 700; margin-top: 8px; letter-spacing: 3px; }
  </style></head><body><div class="page">
    <div class="header"><div class="logo-box"><div class="logo-circle">JIRAMA</div><div class="logo-name">JIRAMA</div><div class="logo-sub">Jiro sy Rano Malagasy</div></div><div class="header-center"><div class="company">JIRO SY RANO MALAGASY</div><div class="company-info">149, Rue Rainandriamampandry - BP.200<br/>NIF 1 000 000 704 - Statistique N° 36003 11 1957 0 10005 - RCS 2004 B 00 553</div></div></div>
    <div class="invoice-bar"><span>Votre facture mois de : ${escapeHtml(moisFacture)}</span><span>Numéro : ${escapeHtml(factureNumero)}</span></div>
    <div class="info-box"><div class="info-grid">
      <div class="info-row"><span class="info-label">Titulaire du compte :</span><span class="info-value">${escapeHtml(data.nomAbonne)}</span></div>
      <div class="info-row"><span class="info-label">Adresse installation :</span><span class="info-value">${escapeHtml(data.adresse)}</span></div>
      <div class="info-row"><span class="info-label">Référence client :</span><span class="info-value">${escapeHtml(data.abonnement)}</span></div>
      <div class="info-row"><span class="info-label">Commune :</span><span class="info-value">${escapeHtml(data.commune)}</span></div>
      <div class="info-row"><span class="info-label">Référence encais. :</span><span class="info-value">${escapeHtml(data.referenceEncaissement)}</span></div>
      <div class="info-row"><span class="info-label">Catégorie :</span><span class="info-value">${escapeHtml(data.categorie)}</span></div>
      <div class="info-row"><span class="info-label">N° client :</span><span class="info-value">${escapeHtml(data.numeroClient)}</span></div>
      <div class="info-row"><span class="info-label">Tarif :</span><span class="info-value">${escapeHtml(data.tarifElec)} / ${escapeHtml(data.tarifEau)}</span></div>
      <div class="info-row"><span class="info-label">TVA :</span><span class="info-value">${escapeHtml(data.tva)}</span></div>
      <div class="info-row"><span class="info-label">PS (kW) :</span><span class="info-value">${escapeHtml(data.ps)}</span></div>
      <div class="info-row"><span class="info-label"></span><span class="info-value">ø (mm) : ${escapeHtml(data.diametre)}</span></div>
    </div></div>
    <div class="consumption-wrap">${elecTable}${eauTable}</div>
    <div class="tranches">
      <div class="tranche-row"><span>1ère tranche de consommation :</span><span></span></div>
      <div class="tranche-row"><span>2ème tranche de consommation :</span><span></span></div>
      <div class="tranche-row"><span>3ème tranche de consommation :</span><span></span></div>
      <div class="tranche-row"><span>Redevance JIRAMA</span><span></span></div>
      <div class="tranche-row"><span>Prime fixe JIRAMA</span><span></span></div>
      <div class="tranche-row"><span>Autres frais</span><span>${data.autresFrais != null ? escapeHtml(fmt(data.autresFrais)) : '—'}</span></div>
    </div>
    <div class="totals">
      <div class="totals-row sub"><div class="lbl">SOUS TOTAL JIRAMA (1)</div><div class="v1">${escapeHtml(fmt(data.sousTotalJiramaElec))}</div><div class="v2">${escapeHtml(fmt(data.sousTotalJiramaEau))}</div></div>
      <div class="totals-row"><div class="lbl">Taxe communale</div><div class="v1">${escapeHtml(fmt(data.taxeCommunaleElec))}</div><div class="v2">${escapeHtml(fmt(data.taxeCommunaleEau))}</div></div>
      <div class="totals-row"><div class="lbl">Sur taxe communale</div><div class="v1">${escapeHtml(fmt(data.surtaxeElec))}</div><div class="v2">${escapeHtml(fmt(data.surtaxeEau))}</div></div>
      <div class="totals-row"><div class="lbl">Fonds national de l'énergie durable</div><div class="v1">${escapeHtml(fmt(data.fondsElec))}</div><div class="v2">${escapeHtml(fmt(data.fondsEau))}</div></div>
      <div class="totals-row"><div class="lbl">Redevance assainissement eaux usées</div><div class="v1">${escapeHtml(fmt(data.redevanceAssainElec))}</div><div class="v2">${escapeHtml(fmt(data.redevanceAssainEau))}</div></div>
      <div class="totals-row sub"><div class="lbl">Sous total Taxes et Redevances (2)</div><div class="v1">${escapeHtml(fmt(data.sousTotalTaxesElec))}</div><div class="v2">${escapeHtml(fmt(data.sousTotalTaxesEau))}</div></div>
      <div class="totals-row"><div class="lbl">Montant TVA de la facture</div><div class="v1">${escapeHtml(fmt(data.tvaElec))}</div><div class="v2">${escapeHtml(fmt(data.tvaEau))}</div></div>
      <div class="totals-row total"><div class="lbl">TOTAL (3) = (1) + (2) + TVA :</div><div class="v1">${escapeHtml(fmt(data.totalElec))}</div><div class="v2">${escapeHtml(fmt(data.totalEau))}</div></div>
      <div class="totals-row"><div class="lbl">Déduction sur facture estimée antérieure(4)</div><div class="v1">—</div><div class="v2">—</div></div>
      <div class="totals-row"><div class="lbl">MONTANT ELEC/EAU : (3) - (4)</div><div class="v1">${escapeHtml(fmt(data.totalElec))}</div><div class="v2">${escapeHtml(fmt(data.totalEau))}</div></div>
      <div class="totals-row sub"><div class="lbl">MONTANT FACTURE (5) :</div><div class="v1">${escapeHtml(fmt(data.montantFacture))}</div><div class="v2">${escapeHtml(fmt(data.montantDejaPaye === null ? 0 : data.montantDejaPaye))}</div></div>
      <div class="totals-row"><div class="lbl">MONTANT DÉJÀ PAYÉ (6) :</div><div class="v1">-</div><div class="v2">-</div></div>
    </div>
    <div class="net-banner"><div class="net-label">NET A PAYER (5) - (6) :</div><div class="net-value">${escapeHtml(fmt(data.netAPayer))}</div><div class="net-letters">${escapeHtml(data.montantEnLettres)}</div></div>
    <div class="estime">Montant estimé à déduire de la prochaine facture : ELECTRICITE (F) : EAU (W) :</div>
    <div class="history"><div class="history-title">Historique des impayés et consommations des 3 dernières factures à la date du : ${escapeHtml(data.dateReleve)} | É : Estimé</div><div class="history-grid"><div class="history-left"><table class="history-table"><thead><tr><th>Période</th><th>Cons. Elec (kwh)</th><th>Cons. Eau (m3)</th></tr></thead><tbody>${historiqueHtml || '<tr><td colspan="3">Aucun historique disponible</td></tr>'}</tbody></table></div><div class="history-right">Signature et cachet<br/><br/><br/><em style="font-family:cursive;">signature</em></div></div>
    <div class="disclaimer"><div>Ry mpanjifa hajaina, Cher client,</div><div>lazana isika fa tapahana sy ho esorina ny kaontéra ho an'ireo izay tsy mandoa vola alohan'ny daty farany fandaivana voamarika. Nous vous informons que les fournisseurs seront suspendues et les compteurs seront déposés pour tout client n'ayant pas réglé ses factures avant la date limite mentionnée.</div></div>
    <div class="footer-bar">
      <div class="footer-bar-row"><span>FACTURE N° ${escapeHtml(factureNumero)}</span><span>NET A PAYER E et/ou W : Ariary ${escapeHtml(fmt(data.netAPayer))}</span><span>Mois de : ${escapeHtml(moisFacture)}</span></div>
      <div class="footer-bar-row"><span>Agence : ${escapeHtml(data.agence || '—')}</span><span>Référence Encaissement : ${escapeHtml(data.referenceEncaissement)}</span></div>
      <div class="barcode"></div>
      <div class="barcode-digits">${escapeHtml(barcodeDigits.split('').join(' '))}</div>
      <div class="footer-bar-row"><span>Référence Client : ${escapeHtml(data.abonnement)}</span><span>Nom Client : ${escapeHtml(data.nomAbonne)}</span><span>Catégorie : ${escapeHtml(data.categorie || '—')}</span></div>
    </div>
    <div class="coupon">
      <div class="coupon-title">Coupon AUTO-RELEVE numéro : ${escapeHtml(factureNumero)}</div>
      <div class="coupon-row"><span class="coupon-label">Laharan'ny mpanjifa (Réf client) :</span> ${escapeHtml(data.abonnement)}</div>
      <div class="coupon-row"><span class="coupon-label">Adresy (Adresse) :</span> ${escapeHtml(data.adresse)}</div>
      <div class="coupon-row"><span class="coupon-label">Fotoana fangalana ny marika sy fanaterana izany (période d'auto-relevé et remise) :</span> ............................ hatramin'ny (au) : ............................</div>
      <div class="coupon-row"><span class="coupon-label">Daty nandraisana ny marika (date de relevé) :</span> ............................</div>
      <div class="coupon-row"><span class="coupon-label">Marika JIRO (Index ELEC) :</span> ............................</div>
      <div class="coupon-row"><span class="coupon-label">Marika RANO (Index EAU) :</span> ............................</div>
      <div class="coupon-row" style="margin-top:4px;font-weight:700;">NY TSY FANTATERANA NY MARIKA AORIAN'NY FETRA FARANY DIA MITARIIKA NY FIKAJJANA TOMBANA NY FAKTIORA</div>
      <div class="coupon-row">(Au-delà de cette limite, votre facture sera estimée sur la base de votre consommation moyenne)</div>
      <div class="coupon-row" style="margin-top:4px;"><span class="coupon-label">Contact téléphonique :</span> ..............................................</div>
      <div class="coupon-row"><span class="coupon-label">Adresse e-mail :</span> ............................................................................................</div>
      <div class="watermark">NYMpanjifaNoLaharampamahahana</div>
    </div>
  </div></body></html>`;
}


/* =========================================================
   STYLES
========================================================= */

const styles = StyleSheet.create({
  total: {
    color: COLORS.blue,
    fontWeight: '900',
  },

  search: {
    minHeight: 45,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.field,
    borderRadius: 9,
    paddingHorizontal: 12,
    color: COLORS.text,
    fontSize: 12,
  },

  counterOption: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 10,
    gap: 8,
  },

  counterName: {
    color: COLORS.navy,
    fontSize: 11,
    fontWeight: '900',
  },

  counterSub: {
    color: COLORS.muted,
    fontSize: 9,
    marginTop: 3,
  },

  arrow: {
    color: COLORS.blue,
    fontSize: 10,
    fontWeight: '900',
  },

  emptyText: {
    color: COLORS.muted,
    fontSize: 10,
    paddingVertical: 8,
  },

  readOnly: {
    color: COLORS.subtle,
    fontSize: 9,
    fontWeight: '700',
    marginTop: 4,
  },

  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },

  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.successBg,
    padding: 10,
    borderRadius: 8,
  },

  noticeText: {
    color: COLORS.success,
    fontSize: 10,
    fontWeight: '800',
    flex: 1,
  },

  noticeClose: {
    color: COLORS.success,
    fontWeight: '900',
    paddingHorizontal: 6,
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(10,30,50,0.48)',
    justifyContent: 'flex-end',
    padding: 10,
  },

  modalCard: {
    backgroundColor: COLORS.white,
    borderRadius: 15,
    padding: 15,
    maxHeight: '90%',
  },

  modalHeader: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    marginBottom: 12,
  },

  modalTitle: {
    color: COLORS.navy,
    fontSize: 16,
    fontWeight: '900',
  },

  modalSub: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 3,
  },

  close: {
    color: COLORS.muted,
    fontSize: 20,
    paddingHorizontal: 5,
  },

  readOnlyNote: {
    color: COLORS.muted,
    fontSize: 10,
    lineHeight: 15,
    marginVertical: 8,
  },

  modalActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
});
