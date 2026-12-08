import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { fetchAgentMissions } from '../../api/agentService';
import {
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PageContainer,
  PageHeading,
  PrimaryButton,
} from '../../components/AgentUI';

import { COLORS } from '../../theme/colors';
import type { AgentMission } from '../../types/agent';
import {
  nomAbonne,
  resultatVisiteLabel,
  typeCompteurLabel,
  formatIndex,
  dossierState,
  DOSSIER_STATE_LABEL,
  dossierStateTone,
} from '../../utils/missionWorkflow';

export default function AbonnesQuartierScreen({
  quartier,
  onBack,
  onOpenControle,
}: {
  quartier: string;
  onBack: () => void;
  onOpenControle: (mission: AgentMission) => void;
}) {
  const [missions, setMissions] = useState<AgentMission[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const load = useCallback(
    async (refresh = false) => {
      setError('');
      if (refresh) setRefreshing(true);
      else setLoading(true);

      try {
        setMissions(await fetchAgentMissions());
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : 'Impossible de charger les abonnés de ce quartier.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const quartierMissions = useMemo(
    () =>
      missions.filter(
        (mission) =>
          (String(mission.fokontany || '').trim() || 'Fokontany non renseigné') ===
          quartier,
      ),
    [missions, quartier],
  );

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return quartierMissions;

    return quartierMissions.filter((mission) =>
      [
        nomAbonne(mission),
        mission.abonne_nom,
        mission.abonne_prenom,
        mission.numero_abonne,
        mission.numero_compteur,
        mission.adresse,
      ]
        .map((value) => String(value || '').toLowerCase())
        .some((value) => value.includes(term)),
    );
  }, [quartierMissions, search]);

  if (loading && missions.length === 0) {
    return <LoadingBlock label="Chargement des abonnés affectés…" />;
  }

  return (
    <PageContainer refreshing={refreshing} onRefresh={() => void load(true)}>
      <Pressable onPress={onBack} style={styles.back}>
        <Text style={styles.backText}>← Retour aux quartiers</Text>
      </Pressable>

      <PageHeading
        eyebrow="Abonnés à contrôler"
        title={quartier}
                  subtitle="Seuls les abonnés affectés à votre compte Agent dans ce fokontany sont listés."
        right={
          <Text style={styles.total}>
            {visible.length} / {quartierMissions.length}
          </Text>
        }
      />

      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder="Nom, référence abonné ou numéro de compteur…"
        placeholderTextColor={COLORS.subtle}
        style={styles.search}
        autoCapitalize="none"
        autoCorrect={false}
      />

      {!!error && <ErrorBlock message={error} onRetry={() => void load(true)} />}

      {visible.length === 0 && !error ? (
        <EmptyBlock
          title="Aucun abonné trouvé"
          message="Aucun abonné affecté de ce quartier ne correspond à la recherche."
        />
      ) : (
        visible.map((mission) => (
          <MissionAbonneCard
            key={mission.id}
            mission={mission}
            onOpen={() => onOpenControle(mission)}
          />
        ))
      )}
    </PageContainer>
  );
}

function MissionAbonneCard({
  mission,
  onOpen,
}: {
  mission: AgentMission;
  onOpen: () => void;
}) {
  const state = dossierState(mission);
  const tone = dossierStateTone(state);
  const color =
    tone === 'green'
      ? COLORS.success
      : tone === 'red'
        ? COLORS.danger
        : tone === 'orange'
          ? COLORS.warning
          : COLORS.blue;

  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.cardTitleBlock}>
          <Text style={styles.nom}>{nomAbonne(mission)}</Text>
          <Text style={styles.ref}>
            Réf. abonné {mission.numero_abonne || '—'}
          </Text>
        </View>
        <View style={[styles.badge, { backgroundColor: color + '18' }]}>
          <Text style={[styles.badgeText, { color }]}>
            {DOSSIER_STATE_LABEL[state]}
          </Text>
        </View>
      </View>

      <Info label="Adresse" value={mission.adresse || '—'} />
      <Info label="Quartier" value={mission.quartier || '—'} />
      <Info label="Type de compteur" value={typeCompteurLabel(mission.type_compteur)} />
      <Info label="N° compteur" value={mission.numero_compteur || '—'} />
      <Info
        label="Ancien index validé"
        value={formatIndex(mission.dernier_index, mission.type_compteur)}
      />
      <Info
        label="Statut de la visite"
        value={
          mission.resultat_visite
            ? resultatVisiteLabel(mission.resultat_visite)
            : mission.releve_id
              ? 'Relevé enregistré'
              : 'Pas encore de résultat'
        }
      />

      <View style={styles.action}>
        <PrimaryButton label="Ouvrir le contrôle" compact onPress={onOpen} />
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
  back: { paddingVertical: 8 },
  backText: { color: COLORS.blue, fontSize: 12, fontWeight: '900' },
  total: { color: COLORS.blue, fontWeight: '900', fontSize: 11 },
  search: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.field,
    borderRadius: 12,
    paddingHorizontal: 13,
    color: COLORS.text,
    fontSize: 12,
  },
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
  ref: { color: COLORS.muted, fontSize: 10, marginTop: 3 },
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
  action: { marginTop: 12 },
});
