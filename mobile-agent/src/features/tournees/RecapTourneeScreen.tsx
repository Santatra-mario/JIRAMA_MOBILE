import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { fetchAgentMissions } from '../../api/agentService';
import {
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  MetricCard,
  PageContainer,
  PageHeading,
} from '../../components/AgentUI';

import { COLORS } from '../../theme/colors';
import type { AgentMission } from '../../types/agent';
import {
  canFinaliserDossier,
  dossierIncompletRaisons,
  formatDateFr,
  groupMissionsByQuartier,
  isDossierFinalise,
  isJour2Effectue,
} from '../../utils/missionWorkflow';

export default function RecapTourneeScreen() {
  const [missions, setMissions] = useState<AgentMission[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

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
          : 'Impossible de charger le récapitulatif.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const quartiers = useMemo(() => groupMissionsByQuartier(missions), [missions]);

  const recap = useMemo(() => {
    const resultat = (mission: AgentMission) =>
      String(mission.resultat_visite || '').toUpperCase();

    return {
      abonnes: missions.length,
      realises: missions.filter(isJour2Effectue).length,
      absents: missions.filter((mission) => resultat(mission) === 'ABONNE_ABSENT').length,
      inaccessibles: missions.filter(
        (mission) => resultat(mission) === 'COMPTEUR_INACCESSIBLE',
      ).length,
      endommages: missions.filter(
        (mission) => resultat(mission) === 'COMPTEUR_A_INTERVENIR',
      ).length,
      autres: missions.filter((mission) =>
        ['AUTRE', 'INDEX_ILLISIBLE'].includes(resultat(mission)),
      ).length,
      finalises: missions.filter(isDossierFinalise).length,
      incomplets: missions.filter(
        (mission) =>
          !isDossierFinalise(mission) &&
          (dossierIncompletRaisons(mission).length > 0 ||
            (isJour2Effectue(mission) && !canFinaliserDossier(mission))),
      ).length,
    };
  }, [missions]);

  if (loading && missions.length === 0) {
    return <LoadingBlock label="Chargement du récapitulatif…" />;
  }

  return (
    <PageContainer refreshing={refreshing} onRefresh={() => void load(true)}>
      <PageHeading
        eyebrow="Tournée en cours"
        title="Récapitulatif de la tournée"
        subtitle="Vue de synthèse. Ce récapitulatif ne clôture pas la campagne : seule l’action du Responsable clôture la tournée."
      />

      {!!error && <ErrorBlock message={error} onRetry={() => void load(true)} />}

      {missions.length === 0 && !error ? (
        <EmptyBlock
          title="Aucune tournée"
          message="Aucune mission publiée ne vous est affectée pour le moment."
        />
      ) : (
        <>
          <View style={styles.metrics}>
            <MetricCard label="Abonnés affectés" value={recap.abonnes} />
            <MetricCard label="Contrôles réalisés" value={recap.realises} tone="green" />
            <MetricCard label="Abonnés absents" value={recap.absents} tone="orange" />
            <MetricCard
              label="Compteurs inaccessibles"
              value={recap.inaccessibles}
              tone="orange"
            />
            <MetricCard
              label="Compteurs endommagés"
              value={recap.endommages}
              tone="red"
            />
            <MetricCard label="Autres situations" value={recap.autres} tone="orange" />
            <MetricCard label="Dossiers finalisés" value={recap.finalises} tone="green" />
            <MetricCard label="Dossiers incomplets" value={recap.incomplets} tone="red" />
          </View>

          <Text style={styles.sectionTitle}>QUARTIERS CONCERNÉS ({quartiers.length})</Text>

          {quartiers.map((group) => (
            <View key={group.quartier} style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.quartier}>{group.quartier}</Text>
                <Text style={styles.date}>{formatDateFr(group.dateControle)}</Text>
              </View>
              <Text style={styles.line}>
                {group.total} abonné(s) · {group.realisees} contrôle(s) réalisé(s) ·{' '}
                {group.restantes} restant(s)
              </Text>
              <View style={styles.progressTrack}>
                <View
                  style={[styles.progressFill, { width: `${group.progression}%` }]}
                />
              </View>
              <Text style={styles.line}>
                {group.finalisees} dossier(s) finalisé(s) · {group.aFinaliser} à finaliser
                {group.enRetard > 0 ? ` · ${group.enRetard} en retard` : ''}
              </Text>
            </View>
          ))}
        </>
      )}
    </PageContainer>
  );
}

const styles = StyleSheet.create({
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  sectionTitle: {
    color: COLORS.navy,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
    marginTop: 4,
  },
  card: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 13,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  quartier: { color: COLORS.navy, fontSize: 15, fontWeight: '900', flex: 1 },
  date: { color: COLORS.muted, fontSize: 10, fontWeight: '700' },
  line: { color: COLORS.muted, fontSize: 10, lineHeight: 16, marginTop: 5 },
  progressTrack: {
    height: 6,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 4,
    marginTop: 9,
    overflow: 'hidden',
  },
  progressFill: { height: 6, backgroundColor: COLORS.blue, borderRadius: 4 },
});
