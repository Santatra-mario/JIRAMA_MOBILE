import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Ionicons } from '@react-native-vector-icons/ionicons';

import { fetchAgentMissions } from '../../api/agentService';
import {
  EmptyBlock,
  ErrorBlock,
  FilterRow,
  LoadingBlock,
  MetricCard,
  PageContainer,
  PageHeading,
  PrimaryButton,
  SecondaryButton,
} from '../../components/AgentUI';

import { useAuth } from '../../auth/AuthContext';
import { COLORS } from '../../theme/colors';
import type { AgentMission } from '../../types/agent';
import {
  MISSION_FILTERS,
  dossierState,
  groupMissionsByCampagneQuartier,
  isDossierEnRetard,
  isJour2Effectue,
  matchesMissionFilter,
  todayIso,
  type MissionFilterKey,
} from '../../utils/missionWorkflow';

type Props = {
  onOpenQuartier: (quartier: string) => void;
  onOpenControle: (mission: AgentMission) => void;
  onOpenMesQuartiers: () => void;
  onOpenFinalisation: () => void;
  onOpenRecap: () => void;
  onOpenControles: () => void;
};

export default function MesMissionsScreen({
  onOpenQuartier,
  onOpenControle,
  onOpenMesQuartiers,
  onOpenFinalisation,
  onOpenRecap,
  onOpenControles,
}: Props) {
  const { user } = useAuth();

  const [missions, setMissions] = useState<AgentMission[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<MissionFilterKey>('TOUTES');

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
          : 'Impossible de charger vos missions.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    const total = missions.length;
    const realisees = missions.filter(isJour2Effectue).length;
    const aEffectuer = missions.filter((mission) => !isJour2Effectue(mission)).length;
    const aFinaliser = missions.filter((mission) => {
      const state = dossierState(mission);
      return state === 'A_FINALISER' || state === 'CONTROLE_EFFECTUE';
    }).length;
    const enRetard = missions.filter(isDossierEnRetard).length;

    return { total, realisees, aEffectuer, aFinaliser, enRetard };
  }, [missions]);

  const visible = useMemo(
    () => missions.filter((mission) => matchesMissionFilter(mission, filter)),
    [missions, filter],
  );

  const groups = useMemo(
    () => groupMissionsByCampagneQuartier(visible),
    [visible],
  );

  const dateJour = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'Indian/Antananarivo',
  });

  if (loading && missions.length === 0) {
    return <LoadingBlock label="Chargement de vos missions…" />;
  }

  return (
    <PageContainer
      refreshing={refreshing}
      onRefresh={() => void load(true)}
    >
      <PageHeading
        eyebrow="Jour 2 · Descente terrain"
        title="Mes missions"
        subtitle={`${dateJour} · ${user?.prenom || 'Agent'} ${user?.nom || ''}`.trim()}
        right={<Text style={styles.jour}>Réf. {todayIso()}</Text>}
      />

      {!!error && (
        <ErrorBlock message={error} onRetry={() => void load(true)} />
      )}

      {!error && (
        <View style={styles.metrics}>
          <MetricCard
            label="Missions affectées"
            value={stats.total}
            note="Planning publié par le Responsable"
          />
          <MetricCard
            label="Contrôles à effectuer"
            value={stats.aEffectuer}
            tone="orange"
            note="Descente physique restante"
          />
          <MetricCard
            label="Contrôles réalisés"
            value={stats.realisees}
            tone="green"
            note="Relevé ou visite enregistrée"
          />
          <MetricCard
            label="Dossiers à finaliser"
            value={stats.aFinaliser}
            note="Vérification du Jour 3"
          />
          <MetricCard
            label="Missions en retard"
            value={stats.enRetard}
            tone={stats.enRetard > 0 ? 'red' : 'green'}
            note="Échéance Jour 2 ou Jour 3 dépassée"
          />
          <MetricCard
            label="Fokontany concernés"
            value={
              new Set(
                missions.map(
                  (mission) => String(mission.fokontany || '').trim() || '—',
                ),
              ).size
            }
            note="Tournée en cours"
          />
        </View>
      )}

      <View style={styles.shortcuts}>
        <SecondaryButton
          label="Mes quartiers"
          onPress={onOpenMesQuartiers}
        />
        <SecondaryButton
          label="Finalisation"
          onPress={onOpenFinalisation}
        />
        <SecondaryButton
          label="Récapitulatif"
          onPress={onOpenRecap}
        />
      </View>

      <FilterRow
        items={MISSION_FILTERS}
        value={filter}
        onChange={(value) => setFilter(value as MissionFilterKey)}
      />

      {groups.length === 0 && !error ? (
        <EmptyBlock
          title="Aucune mission dans ce filtre"
          message="Aucune mission affectée ne correspond à ce filtre. Vérifiez que le Responsable a publié la tournée du mois."
        />
      ) : (
        groups.map((group) => {
          const premiere = group.missions[0];

          return (
            <View key={group.key} style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.campagne}>
                  CAMPAGNE #{group.campagneId || '—'}
                </Text>
                <View
                  style={[
                    styles.badge,
                    { backgroundColor: situationColor(group.situation) + '18' },
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      { color: situationColor(group.situation) },
                    ]}
                  >
                    {situationLabel(group.situation)}
                  </Text>
                </View>
              </View>

              <Text style={styles.quartier}>{group.quartier}</Text>
              <Text style={styles.meta}>
                Période : {group.periode}
              </Text>
              <Text style={styles.meta}>
                {group.total} abonné(s) affecté(s) · {group.realisees} contrôle(s)
                réalisé(s) · {group.aFinaliser} dossier(s) à finaliser
              </Text>

              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${group.progression}%` },
                  ]}
                />
              </View>
              <Text style={styles.progressText}>
                Progression {group.progression}%
              </Text>

              <View style={styles.actions}>
                <PrimaryButton
                  label="Consulter"
                  compact
                  onPress={() => onOpenQuartier(group.quartier)}
                />
                <SecondaryButton
                  label={`Carte abonné (${group.total})`}
                  onPress={() => {
                    if (premiere) onOpenControle(premiere);
                  }}
                />
              </View>
            </View>
          );
        })
      )}

      <Pressable onPress={onOpenControles} style={styles.linkRow}>
        <Ionicons name="list-outline" size={18} color={COLORS.blue} />
        <Text style={styles.linkText}>
          Ouvrir la liste détaillée de mes contrôles
        </Text>
      </Pressable>
    </PageContainer>
  );
}

export function situationLabel(value: string): string {
  switch (value) {
    case 'TERMINEE':
      return 'Terminée';
    case 'A_FINALISER':
      return 'À finaliser';
    case 'EN_RETARD':
      return 'En retard';
    case 'EN_COURS':
      return 'En cours';
    case 'EFFECTUE':
      return 'Effectuée';
    default:
      return 'À venir';
  }
}

export function situationColor(value: string): string {
  switch (value) {
    case 'TERMINEE':
      return COLORS.success;
    case 'EN_RETARD':
      return COLORS.danger;
    case 'EN_COURS':
    case 'A_FINALISER':
      return COLORS.warning;
    default:
      return COLORS.blue;
  }
}

const styles = StyleSheet.create({
  jour: { color: COLORS.blue, fontWeight: '900', fontSize: 10 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 15,
    padding: 14,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  campagne: { color: COLORS.subtle, fontSize: 9, fontWeight: '900', letterSpacing: 0.6 },
  badge: { paddingVertical: 5, paddingHorizontal: 9, borderRadius: 20 },
  badgeText: { fontSize: 9, fontWeight: '900' },
  quartier: { color: COLORS.navy, fontSize: 18, fontWeight: '900', marginTop: 10 },
  meta: { color: COLORS.muted, fontSize: 11, lineHeight: 17, marginTop: 4 },
  progressTrack: {
    height: 7,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 4,
    marginTop: 12,
    overflow: 'hidden',
  },
  progressFill: { height: 7, backgroundColor: COLORS.blue, borderRadius: 4 },
  progressText: { color: COLORS.subtle, fontSize: 9, marginTop: 5, fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  linkText: { color: COLORS.blue, fontSize: 12, fontWeight: '800' },
});
