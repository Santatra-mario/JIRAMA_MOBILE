import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Ionicons } from '@react-native-vector-icons/ionicons';

import { fetchAgentMissions } from '../../api/agentService';
import {
  EmptyBlock,
  ErrorBlock,
  FilterRow,
  LoadingBlock,
  PageContainer,
  PageHeading,
  PrimaryButton,
  SecondaryButton,
} from '../../components/AgentUI';

import { COLORS } from '../../theme/colors';
import type { AgentMission } from '../../types/agent';
import {
  DOSSIER_STATE_LABEL,
  canFinaliserDossier,
  dossierIncompletRaisons,
  dossierState,
  formatDateFr,
  formatDateHeureFr,
  formatIndex,
  groupMissionsByCampagneQuartier,
  isDossierEnRetard,
  isDossierFinalise,
  isJour2Effectue,
  nomAbonne,
  resultatVisiteLabel,
  typeCompteurLabel,
} from '../../utils/missionWorkflow';

export default function FinalisationScreen({
  onOpenDossier,
}: {
  onOpenDossier: (mission: AgentMission) => void;
}) {
  const [missions, setMissions] = useState<AgentMission[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('A_FINALISER');

  const load = useCallback(async (refresh = false) => {
    setError('');
    if (refresh) setRefreshing(true);
    else setLoading(true);

    try {
      setMissions(await fetchAgentMissions());
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les dossiers à finaliser.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const dossiers = useMemo(
    () => missions.filter((mission) => isJour2Effectue(mission)),
    [missions],
  );

  const visible = useMemo(() => {
    if (filter === 'FINALISES') return dossiers.filter(isDossierFinalise);
    if (filter === 'TOUS') return dossiers;
    return dossiers.filter((mission) => !isDossierFinalise(mission));
  }, [dossiers, filter]);

  const compteurs = useMemo(
    () => ({
      aFinaliser: dossiers.filter((mission) => !isDossierFinalise(mission)).length,
      finalises: dossiers.filter(isDossierFinalise).length,
      incomplets: dossiers.filter(
        (mission) =>
          !isDossierFinalise(mission) && dossierIncompletRaisons(mission).length > 0,
      ).length,
      prets: dossiers.filter(
        (mission) => canFinaliserDossier(mission) && dossierIncompletRaisons(mission).length === 0,
      ).length,
    }),
    [dossiers],
  );

  if (loading && missions.length === 0) {
    return <LoadingBlock label="Chargement des dossiers du Jour 3…" />;
  }

  return (
    <PageContainer refreshing={refreshing} onRefresh={() => void load(true)}>
      <PageHeading
        eyebrow="Jour 3 · Vérification"
        title="Finalisation des contrôles"
        subtitle="Dossiers enregistrés lors de la descente du Jour 2. La finalisation ne crée aucun second relevé et ne demande aucun nouvel index."
      />

      <View style={styles.metrics}>
        <Metric label="À finaliser" value={compteurs.aFinaliser} tone={COLORS.blue} />
        <Metric label="Prêts" value={compteurs.prets} tone={COLORS.success} />
        <Metric label="Incomplets" value={compteurs.incomplets} tone={COLORS.warning} />
        <Metric label="Finalisés" value={compteurs.finalises} tone={COLORS.success} />
      </View>

      <FilterRow
        value={filter}
        onChange={setFilter}
        items={[
          { value: 'A_FINALISER', label: 'À finaliser' },
          { value: 'FINALISES', label: 'Finalisés' },
          { value: 'TOUS', label: 'Tous les dossiers' },
        ]}
      />

      {!!error && <ErrorBlock message={error} onRetry={() => void load(true)} />}

      {visible.length === 0 && !error ? (
        <EmptyBlock
          title="Aucun dossier"
          message="Aucun dossier de contrôle ne correspond à ce filtre. Les dossiers apparaissent après l’enregistrement d’une descente du Jour 2."
        />
      ) : (
        groupMissionsByCampagneQuartier(visible).map((group) => (
          <View key={group.key} style={styles.group}>
            <View style={styles.groupHeader}>
              <Text style={styles.groupTitle}>{group.quartier}</Text>
              <Text style={styles.groupMeta}>
                Campagne #{group.campagneId} · {group.periode}
              </Text>
              <Text style={styles.groupCount}>
                {group.total} dossier(s) · {group.aFinaliser} à finaliser
                {group.enRetard > 0 ? ` · ${group.enRetard} en retard` : ''}
              </Text>
            </View>

            {group.missions.map((mission) => (
              <DossierCard
                key={mission.id}
                mission={mission}
                onOpen={() => onOpenDossier(mission)}
              />
            ))}
          </View>
        ))
      )}

      <Pressable style={styles.note}>
        <Ionicons name="information-circle-outline" size={17} color={COLORS.muted} />
        <Text style={styles.noteText}>
          Le dossier incomplet n’est jamais supprimé. Il reste visible et peut
          être corrigé lorsque le Responsable l’autorise.
        </Text>
      </Pressable>
    </PageContainer>
  );
}

function Metric({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <View style={styles.metric}>
      <Text style={[styles.metricValue, { color: tone }]}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function DossierCard({
  mission,
  onOpen,
}: {
  mission: AgentMission;
  onOpen: () => void;
}) {
  const state = dossierState(mission);
  const raisons = dossierIncompletRaisons(mission);
  const finalise = state === 'FINALISE';
  const color = finalise ? COLORS.success : raisons.length > 0 ? COLORS.warning : COLORS.blue;

  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.cardTitleBlock}>
          <Text style={styles.nom}>{nomAbonne(mission)}</Text>
          <Text style={styles.sub}>
            {mission.quartier || 'Quartier non renseigné'} · N° {mission.numero_abonne || '—'}
          </Text>
        </View>
        <View style={[styles.badge, { backgroundColor: color + '18' }]}>
          <Text style={[styles.badgeText, { color }]}>
            {DOSSIER_STATE_LABEL[state]}
          </Text>
        </View>
      </View>

      <Info label="Numéro du compteur" value={mission.numero_compteur || '—'} />
      <Info label="Type de compteur" value={typeCompteurLabel(mission.type_compteur)} />
      <Info label="Adresse" value={mission.adresse || 'Non renseignée'} />
      <Info
        label="Date prévue de la descente"
        value={formatDateFr(mission.date_jour2 || mission.date_prevue)}
      />
      <Info
        label="Date réelle de la visite"
        value={formatDateHeureFr(mission.date_visite_reelle || mission.date_releve_realisee)}
      />
      <Info
        label="Ancien index"
        value={formatIndex(mission.dernier_index, mission.type_compteur)}
      />
      <Info
        label="Nouvel index du Jour 2"
        value={
          mission.index_releve !== undefined && mission.index_releve !== null
            ? formatIndex(mission.index_releve, mission.type_compteur)
            : 'Aucun relevé (visite signalée)'
        }
      />
      <Info label="Résultat de visite" value={resultatVisiteLabel(mission.resultat_visite)} />
      <Info
        label="Observation"
        value={mission.motif_reprogrammation || mission.observations || 'Aucune observation'}
      />
      <Info
        label="Pièces justificatives"
        value="Aucune pièce jointe disponible"
      />
      <Info label="Date de finalisation prévue" value={formatDateFr(mission.date_jour3 || mission.date_limite)} />
      <Info label="État du dossier" value={DOSSIER_STATE_LABEL[state]} />
      <Info
        label="État de finalisation"
        value={
          finalise
            ? `Finalisé le ${formatDateFr(mission.date_finalisation_reelle)}`
            : isDossierEnRetard(mission)
              ? 'Non finalisé · en retard'
              : 'Non finalisé'
        }
      />

      {raisons.length > 0 && !finalise && (
        <View style={styles.incomplete}>
          <Text style={styles.incompleteTitle}>Dossier incomplet</Text>
          {raisons.map((raison) => (
            <Text key={raison} style={styles.incompleteText}>• {raison}</Text>
          ))}
        </View>
      )}

      <View style={styles.actions}>
        <SecondaryButton label="Consulter le dossier" onPress={onOpen} />
        {!finalise && (
          <PrimaryButton
            label="Finaliser le dossier"
            compact
            onPress={onOpen}
            disabled={!canFinaliserDossier(mission)}
          />
        )}
      </View>
    </View>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.info}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 10 },
  groupHeader: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    padding: 11,
    gap: 2,
  },
  groupTitle: { color: COLORS.navy, fontSize: 13, fontWeight: '900' },
  groupMeta: { color: COLORS.muted, fontSize: 10 },
  groupCount: { color: COLORS.blue, fontSize: 10, fontWeight: '800', marginTop: 2 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: {
    flexGrow: 1,
    minWidth: 76,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 13,
    paddingVertical: 10,
    paddingHorizontal: 11,
  },
  metricValue: { fontSize: 21, fontWeight: '900' },
  metricLabel: { color: COLORS.muted, fontSize: 9, fontWeight: '800', marginTop: 2 },
  card: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 15,
    padding: 14,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  cardTitleBlock: { flex: 1, minWidth: 0 },
  nom: { color: COLORS.navy, fontSize: 15, fontWeight: '900' },
  sub: { color: COLORS.muted, fontSize: 10, marginTop: 3 },
  badge: { paddingVertical: 5, paddingHorizontal: 9, borderRadius: 20 },
  badgeText: { fontSize: 9, fontWeight: '900' },
  info: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 3,
    marginTop: 6,
  },
  infoLabel: { color: COLORS.subtle, fontSize: 10, flex: 1 },
  infoValue: {
    color: COLORS.text,
    fontSize: 10,
    fontWeight: '800',
    textAlign: 'right',
    flex: 1.4,
  },
  incomplete: {
    backgroundColor: COLORS.warningBg,
    borderRadius: 11,
    padding: 10,
    marginTop: 10,
    gap: 3,
  },
  incompleteTitle: { color: COLORS.warning, fontSize: 10, fontWeight: '900' },
  incompleteText: { color: COLORS.text, fontSize: 10, lineHeight: 15 },
  actions: { gap: 8, marginTop: 12 },
  note: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  noteText: { flex: 1, color: COLORS.muted, fontSize: 10, lineHeight: 16 },
});
