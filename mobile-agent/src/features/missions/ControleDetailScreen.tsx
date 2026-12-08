import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  fetchAgentAnomalies,
  fetchAgentMission,
  finaliserAgentMission,
} from '../../api/agentService';

import { ErrorState, LoadingState } from '../../components/ScreenState';
import { COLORS } from '../../theme/colors';
import type { AgentAnomalie, AgentMission } from '../../types/agent';
import {
  DOSSIER_STATE_LABEL,
  canFinaliserDossier,
  canStartDescente,
  dossierIncompletRaisons,
  dossierState,
  formatDateFr,
  formatDateHeureFr,
  formatIndex,
  nomAbonne,
  resultatVisiteLabel,
  typeCompteurLabel,
  uniteCompteur,
} from '../../utils/missionWorkflow';

export type ControleDetailMode = 'DESCENTE' | 'FINALISATION';

type Props = {
  missionId: number;
  mode: ControleDetailMode;
  onBack: () => void;
  onStartDescente: (mission: AgentMission) => void;
  onUpdated: () => void;
};

export default function ControleDetailScreen({
  missionId,
  mode,
  onBack,
  onStartDescente,
  onUpdated,
}: Props) {
  const [mission, setMission] = useState<AgentMission | null>(null);
  const [anomalies, setAnomalies] = useState<AgentAnomalie[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmation, setConfirmation] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [detail, anomalyList] = await Promise.all([
        fetchAgentMission(missionId),
        fetchAgentAnomalies().catch(() => []),
      ]);

      setMission(detail);
      setAnomalies(Array.isArray(anomalyList) ? anomalyList : []);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger le détail du contrôle.',
      );
    } finally {
      setLoading(false);
    }
  }, [missionId]);

  useEffect(() => {
    void load();
  }, [load]);

  const missionAnomalies = useMemo(() => {
    if (!mission) return [];
    const compteurId = Number(mission.compteur_id);
    const numero = String(mission.numero_compteur || '');

    return anomalies.filter(
      (anomalie) =>
        Number(anomalie.compteur_id) === compteurId ||
        (!!numero && String(anomalie.numero_compteur || '') === numero),
    );
  }, [anomalies, mission]);

  const raisons = mission ? dossierIncompletRaisons(mission) : [];

  const finaliser = async () => {
    if (!mission || saving) return;

    setSaving(true);
    setError('');

    try {
      await finaliserAgentMission(mission.id);
      setConfirmation(false);
      await load();
      onUpdated();
      Alert.alert(
        'Dossier finalisé',
        'La finalisation du Jour 3 a été confirmée et transmise au Responsable. Aucun second relevé n’a été créé.',
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de finaliser ce dossier.',
      );
    } finally {
      setSaving(false);
    }
  };

  const demanderConfirmation = () => {
    if (!mission) return;

    Alert.alert(
      'Finaliser le dossier ?',
      'Le nouvel index enregistré au Jour 2 restera inchangé. Aucun nouveau relevé ne sera créé. Confirmez-vous l’envoi du dossier finalisé au Responsable ?',
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Confirmer', onPress: () => void finaliser() },
      ],
    );
  };

  if (loading && !mission) {
    return <LoadingState label="Chargement du contrôle…" />;
  }

  if (error && !mission) {
    return <ErrorState message={error} onRetry={load} />;
  }

  if (!mission) {
    return <ErrorState message="Contrôle introuvable." onRetry={load} />;
  }

  const state = dossierState(mission);
  const unite = uniteCompteur(mission.type_compteur);
  const demarrable = canStartDescente(mission);
  const finalisable = canFinaliserDossier(mission) && raisons.length === 0;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Pressable onPress={onBack} style={styles.back}>
        <Text style={styles.backText}>
          ← Retour {mode === 'FINALISATION' ? 'à la finalisation' : 'au quartier'}
        </Text>
      </Pressable>

      <View style={styles.header}>
        <Text style={styles.eyebrow}>
          {mode === 'FINALISATION' ? 'JOUR 3 · FINALISATION' : 'JOUR 2 · DESCENTE'}
        </Text>
        <Text style={styles.title}>{nomAbonne(mission)}</Text>
        <Text style={styles.subtitle}>
          {DOSSIER_STATE_LABEL[state]} · Mission #{mission.id}
        </Text>
      </View>

      <Section title="Informations de l’abonné">
        <Info label="Nom / raison sociale" value={nomAbonne(mission)} />
        <Info label="Référence abonné" value={mission.numero_abonne || '—'} />
        <Info label="Adresse" value={mission.adresse || 'Non renseignée'} />
        <Info
          label="Fokontany"
          value={String(mission.fokontany || '').trim() || 'Non renseigné'}
        />
        <Info
          label="Quartier / Commune"
          value={
            [mission.quartier, mission.commune].filter(Boolean).join(' · ') ||
            'Non renseigné'
          }
        />
      </Section>

      <Section title="Informations du compteur">
        <Info
          label="Type de compteur"
          value={typeCompteurLabel(mission.type_compteur)}
        />
        <Info label="Numéro du compteur" value={mission.numero_compteur || '—'} />
        <Info
          label="Ancien index validé"
          value={formatIndex(mission.dernier_index, mission.type_compteur)}
        />
        <Info
          label="Date du dernier relevé validé"
          value={formatDateFr(mission.dernier_releve)}
        />
      </Section>

      <Section title="Informations de la mission">
        <Info label="Campagne" value={`Campagne #${mission.campagne_id}`} />
        <Info
          label="Fokontany affecté"
          value={String(mission.fokontany || '').trim() || 'Non renseigné'}
        />
        <Info
          label="Agent affecté"
          value={`${mission.agent_id ? `Agent #${mission.agent_id}` : 'Vous'}`}
        />
        <Info label="Date prévue (Jour 2)" value={formatDateFr(mission.date_jour2 || mission.date_prevue)} />
        <Info label="Jour de contrôle" value="Jour 2 · descente terrain" />
        <Info
          label="Statut du Jour 2"
          value={String(mission.statut_jour2 || mission.statut || '—').replace(/_/g, ' ')}
        />
        <Info
          label="Statut du Jour 3"
          value={String(mission.statut_jour3 || '—').replace(/_/g, ' ')}
        />
        <Info label="Date de finalisation" value={formatDateFr(mission.date_jour3 || mission.date_limite)} />
      </Section>

      {mode === 'FINALISATION' && (
        <>
          <Section title="Contrôle réalisé au Jour 2">
            <Info
              label="Résultat de visite"
              value={resultatVisiteLabel(mission.resultat_visite)}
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
                  : 'Aucun relevé — visite sans relevé'
              }
            />
            <Info
              label="Consommation calculée"
              value={
                mission.consommation_releve !== undefined &&
                mission.consommation_releve !== null
                  ? `${mission.consommation_releve} ${unite}`.trim()
                  : 'Non calculée'
              }
            />
            <Info
              label="Date de la visite"
              value={formatDateHeureFr(mission.date_visite_reelle || mission.date_releve_realisee)}
            />
            <Info
              label="Observation"
              value={mission.motif_reprogrammation || mission.observations || 'Aucune observation'}
            />
            <Info
              label="Relevé associé"
              value={mission.releve_id ? `Relevé #${mission.releve_id}` : 'Aucun relevé'}
            />
            <Info
              label="Pièces justificatives"
              value="Aucune pièce jointe (module photo non installé)"
            />
          </Section>

          <Section title={`Anomalies liées (${missionAnomalies.length})`}>
            {missionAnomalies.length === 0 ? (
              <Text style={styles.muted}>
                Aucune anomalie enregistrée pour ce compteur.
              </Text>
            ) : (
              missionAnomalies.map((anomalie) => (
                <View key={anomalie.id} style={styles.anomaly}>
                  <Text style={styles.anomalyTitle}>
                    {String(anomalie.type_anomalie || 'Anomalie').replace(/_/g, ' ')}
                    {' · '}
                    {String(anomalie.niveau || 'NON QUALIFIÉ')}
                  </Text>
                  <Text style={styles.anomalyText}>
                    {anomalie.description ||
                      `Ancien index ${String(anomalie.ancien_index ?? '—')} → nouvel index ${String(anomalie.nouvel_index ?? '—')}`}
                  </Text>
                </View>
              ))
            )}
          </Section>

          {raisons.length > 0 && (
            <View style={styles.warningBox}>
              <Text style={styles.warningTitle}>Dossier incomplet</Text>
              {raisons.map((raison) => (
                <Text key={raison} style={styles.warningText}>
                  • {raison}
                </Text>
              ))}
              <Text style={styles.warningText}>
                Corrigez ces points avant de finaliser. Le dossier n’est pas supprimé.
              </Text>
            </View>
          )}

          {state === 'FINALISE' ? (
            <View style={styles.successBox}>
              <Text style={styles.successText}>
                Dossier finalisé le {formatDateFr(mission.date_finalisation_reelle)}.
              </Text>
            </View>
          ) : (
            <View style={styles.finalizeBox}>
              <Text style={styles.finalizeTitle}>Récapitulatif avant transmission</Text>
              <Text style={styles.finalizeLine}>
                Abonné : {nomAbonne(mission)} · Compteur {mission.numero_compteur || '—'}
              </Text>
              <Text style={styles.finalizeLine}>
                Index Jour 2 : {mission.index_releve ?? 'aucun'} · Résultat :{' '}
                {resultatVisiteLabel(mission.resultat_visite)}
              </Text>

              <Pressable
                onPress={() => setConfirmation((value) => !value)}
                style={styles.checkRow}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: confirmation }}
              >
                <View style={[styles.checkbox, confirmation && styles.checkboxOn]}>
                  {confirmation && <Text style={styles.checkboxMark}>✓</Text>}
                </View>
                <Text style={styles.checkText}>
                  J’ai vérifié les informations du Jour 2 et je confirme que le
                  nouvel index ne doit pas être modifié.
                </Text>
              </Pressable>

              <Pressable
                disabled={!confirmation || !finalisable || saving}
                onPress={demanderConfirmation}
                style={[
                  styles.primary,
                  (!confirmation || !finalisable || saving) && styles.disabled,
                ]}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryText}>Finaliser le dossier</Text>
                )}
              </Pressable>

              {!finalisable && raisons.length === 0 && (
                <Text style={styles.muted}>
                  La finalisation sera possible à partir du{' '}
                  {formatDateFr(mission.date_jour3 || mission.date_limite)}.
                </Text>
              )}
            </View>
          )}
        </>
      )}

      {mode === 'DESCENTE' && (
        <View style={styles.startBox}>
          <Text style={styles.finalizeTitle}>Descente sur terrain</Text>
          {demarrable ? (
            <>
              <Text style={styles.finalizeLine}>
                Saisissez le nouvel index réellement lu sur le compteur, ou
                signalez la situation constatée.
              </Text>
              <Pressable
                onPress={() => onStartDescente(mission)}
                style={styles.primary}
              >
                <Text style={styles.primaryText}>Commencer la descente</Text>
              </Pressable>
            </>
          ) : (
            <Text style={styles.muted}>
              {state === 'FINALISE'
                ? 'Le dossier est déjà finalisé.'
                : canFinaliserDossier(mission)
                  ? 'Le résultat du Jour 2 est enregistré. Poursuivez la vérification dans la finalisation.'
                  : 'Cette mission n’est pas ouverte à la descente. Vérifiez la date prévue avec le Responsable.'}
            </Text>
          )}
        </View>
      )}

      {!!error && <Text style={styles.error}>{error}</Text>}
    </ScrollView>
  );
}

function Section({
  title,
  children,
}: React.PropsWithChildren<{ title: string }>) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title.toUpperCase()}</Text>
      {children}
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
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 40, gap: 12 },
  back: { paddingVertical: 8 },
  backText: { color: COLORS.blue, fontSize: 12, fontWeight: '900' },
  header: {
    backgroundColor: COLORS.navy,
    borderRadius: 18,
    padding: 18,
  },
  eyebrow: { color: '#9DDDE9', fontSize: 10, fontWeight: '900', letterSpacing: 0.7 },
  title: { color: '#FFFFFF', fontSize: 21, fontWeight: '900', marginTop: 8 },
  subtitle: { color: '#D6E5ED', fontSize: 11, marginTop: 5 },
  section: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 15,
    padding: 14,
  },
  sectionTitle: {
    color: COLORS.navy,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
    marginBottom: 6,
  },
  info: { paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: '#F0F4F8' },
  infoLabel: { color: COLORS.subtle, fontSize: 9, fontWeight: '800' },
  infoValue: { color: COLORS.text, fontSize: 12, fontWeight: '700', marginTop: 3 },
  muted: { color: COLORS.muted, fontSize: 11, lineHeight: 17, marginTop: 4 },
  anomaly: {
    backgroundColor: COLORS.warningBg,
    borderRadius: 10,
    padding: 10,
    marginTop: 6,
  },
  anomalyTitle: { color: COLORS.warning, fontSize: 11, fontWeight: '900' },
  anomalyText: { color: COLORS.text, fontSize: 10, marginTop: 3, lineHeight: 15 },
  warningBox: {
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: '#F6C7CC',
    borderRadius: 14,
    padding: 13,
    gap: 4,
  },
  warningTitle: { color: COLORS.danger, fontSize: 12, fontWeight: '900' },
  warningText: { color: COLORS.text, fontSize: 11, lineHeight: 17 },
  successBox: {
    backgroundColor: COLORS.successBg,
    borderRadius: 14,
    padding: 13,
  },
  successText: { color: COLORS.success, fontSize: 12, fontWeight: '900' },
  startBox: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 15,
    padding: 14,
    gap: 8,
  },
  finalizeBox: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 15,
    padding: 14,
    gap: 8,
  },
  finalizeTitle: { color: COLORS.navy, fontSize: 13, fontWeight: '900' },
  finalizeLine: { color: COLORS.muted, fontSize: 11, lineHeight: 17 },
  checkRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginTop: 4 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
  },
  checkboxOn: { backgroundColor: COLORS.blue, borderColor: COLORS.blue },
  checkboxMark: { color: COLORS.white, fontSize: 13, fontWeight: '900' },
  checkText: { flex: 1, color: COLORS.text, fontSize: 11, lineHeight: 17 },
  primary: {
    minHeight: 50,
    borderRadius: 12,
    backgroundColor: COLORS.blue,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  primaryText: { color: COLORS.white, fontSize: 12, fontWeight: '900' },
  disabled: { opacity: 0.45 },
  error: { color: COLORS.danger, fontSize: 11, fontWeight: '700' },
});
