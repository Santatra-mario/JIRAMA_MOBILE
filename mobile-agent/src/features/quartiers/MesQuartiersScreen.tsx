import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Ionicons } from '@react-native-vector-icons/ionicons';

import { fetchAgentMissions } from '../../api/agentService';
import {
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PageContainer,
  PageHeading,
} from '../../components/AgentUI';

import { COLORS } from '../../theme/colors';
import type { AgentMission } from '../../types/agent';
import {
  formatDateFr,
  groupMissionsByQuartier,
  type QuartierGroup,
} from '../../utils/missionWorkflow';
import { situationColor, situationLabel } from '../missions/MesMissionsScreen';

export default function MesQuartiersScreen({
  onSelectQuartier,
  onOpenRecap,
}: {
  onSelectQuartier: (quartier: string) => void;
  onOpenRecap: () => void;
}) {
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
          : 'Impossible de charger vos quartiers.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const groups = useMemo(() => groupMissionsByQuartier(missions), [missions]);

  if (loading && missions.length === 0) {
    return <LoadingBlock label="Chargement de vos quartiers…" />;
  }

  return (
    <PageContainer refreshing={refreshing} onRefresh={() => void load(true)}>
      <PageHeading
        eyebrow="Tournée par quartier"
        title="Mes quartiers"
        subtitle="Quartiers issus uniquement des missions qui vous sont affectées par le Responsable. Aucun abonné non affecté n’est affiché."
        right={<Text style={styles.total}>{groups.length}</Text>}
      />

      {!!error && <ErrorBlock message={error} onRetry={() => void load(true)} />}

      {groups.length === 0 && !error ? (
        <EmptyBlock
          title="Aucun quartier affecté"
          message="Aucune mission publiée ne vous est actuellement attribuée."
        />
      ) : (
        groups.map((group) => (
          <QuartierCard
            key={group.quartier}
            group={group}
            onPress={() => onSelectQuartier(group.quartier)}
          />
        ))
      )}

      <Pressable onPress={onOpenRecap} style={styles.linkRow}>
        <Ionicons name="stats-chart-outline" size={18} color={COLORS.blue} />
        <Text style={styles.linkText}>Voir le récapitulatif de la tournée</Text>
      </Pressable>
    </PageContainer>
  );
}

function QuartierCard({
  group,
  onPress,
}: {
  group: QuartierGroup;
  onPress: () => void;
}) {
  const color = situationColor(group.situation);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.cardTop}>
        <View style={styles.cardTitleBlock}>
          <Text style={styles.quartier}>{group.quartier}</Text>
          <Text style={styles.date}>
            Contrôle prévu : {formatDateFr(group.dateControle)}
          </Text>
        </View>
        <View style={[styles.badge, { backgroundColor: color + '18' }]}>
          <Text style={[styles.badgeText, { color }]}>
            {situationLabel(group.situation)}
          </Text>
        </View>
      </View>

      <View style={styles.stats}>
        <Stat label="Abonnés" value={group.total} />
        <Stat label="Réalisés" value={group.realisees} />
        <Stat label="Restants" value={group.restantes} />
        <Stat label="Finalisés" value={group.finalisees} />
      </View>

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${group.progression}%` }]} />
      </View>

      <View style={styles.cardFooter}>
        <Text style={styles.progressText}>Progression {group.progression}%</Text>
        <Text style={styles.open}>Voir les abonnés →</Text>
      </View>
    </Pressable>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  total: { color: COLORS.blue, fontWeight: '900', fontSize: 12 },
  card: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 15,
    padding: 14,
  },
  pressed: { opacity: 0.82 },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  cardTitleBlock: { flex: 1, minWidth: 0 },
  quartier: { color: COLORS.navy, fontSize: 17, fontWeight: '900' },
  date: { color: COLORS.muted, fontSize: 10, marginTop: 4 },
  badge: { paddingVertical: 5, paddingHorizontal: 9, borderRadius: 20 },
  badgeText: { fontSize: 9, fontWeight: '900' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  stat: {
    flexGrow: 1,
    minWidth: 70,
    backgroundColor: COLORS.field,
    borderRadius: 11,
    paddingVertical: 8,
    paddingHorizontal: 9,
  },
  statValue: { color: COLORS.navy, fontSize: 17, fontWeight: '900' },
  statLabel: { color: COLORS.subtle, fontSize: 9, fontWeight: '700', marginTop: 2 },
  progressTrack: {
    height: 7,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 4,
    marginTop: 12,
    overflow: 'hidden',
  },
  progressFill: { height: 7, backgroundColor: COLORS.blue, borderRadius: 4 },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 7,
  },
  progressText: { color: COLORS.subtle, fontSize: 9, fontWeight: '700' },
  open: { color: COLORS.blue, fontSize: 10, fontWeight: '900' },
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
