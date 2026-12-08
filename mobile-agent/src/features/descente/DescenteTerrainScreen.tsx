import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Ionicons } from '@react-native-vector-icons/ionicons';

import {
  createAgentReleve,
  localDateString,
  reportUnsuccessfulVisit,
} from '../../api/agentService';

import {
  deleteDescenteBrouillon,
  getDescenteBrouillon,
  saveDescenteBrouillon,
} from '../../database/descenteDraftDatabase';

import { useAuth } from '../../auth/AuthContext';
import { COLORS } from '../../theme/colors';
import type { AgentMission } from '../../types/agent';
import {
  RESULTATS_VISITE_MOBILE,
  formatIndex,
  nomAbonne,
  typeCompteurLabel,
  uniteCompteur,
} from '../../utils/missionWorkflow';

const RESULTAT_CONTROLE = 'CONTROLE_EFFECTUE';

function heureJirama(): string {
  return new Date().toLocaleString('fr-FR', {
    timeZone: 'Indian/Antananarivo',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function DescenteTerrainScreen({
  mission,
  onBack,
  onSaved,
}: {
  mission: AgentMission;
  onBack: () => void;
  onSaved: () => void;
}) {
  const { user } = useAuth();
  const agentId = String(user?.id ?? 'agent');

  const [resultat, setResultat] = useState(RESULTAT_CONTROLE);
  const [nouvelIndex, setNouvelIndex] = useState('');
  const [observation, setObservation] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [draftNotice, setDraftNotice] = useState('');
  const [indexInferieurConfirme, setIndexInferieurConfirme] = useState(false);

  const ancienIndex = (() => {
    const value = Number(String(mission.dernier_index ?? '').replace(',', '.'));
    return Number.isFinite(value) && mission.dernier_index !== null ? value : null;
  })();

  const nouveauIndexNombre = (() => {
    const normalized = nouvelIndex.trim().replace(',', '.');
    if (!normalized) return null;
    const value = Number(normalized);
    return Number.isFinite(value) ? value : null;
  })();

  const indexInferieur =
    ancienIndex !== null &&
    nouveauIndexNombre !== null &&
    nouveauIndexNombre < ancienIndex;

  const unite = uniteCompteur(mission.type_compteur);

  /* --------------------------------------------------
     BROUILLON LOCAL
  -------------------------------------------------- */

  const chargerBrouillon = useCallback(async () => {
    try {
      const draft = await getDescenteBrouillon(mission.id, agentId);
      if (!draft) return;
      setResultat(draft.resultat || RESULTAT_CONTROLE);
      setNouvelIndex(draft.nouvelIndex);
      setObservation(draft.observation);
      setDraftNotice(
        `Brouillon local restauré (${new Date(draft.updatedAt).toLocaleString('fr-FR')}).`,
      );
    } catch {
      // Le brouillon local est facultatif : son absence n'empêche pas la saisie.
    }
  }, [agentId, mission.id]);

  useEffect(() => {
    void chargerBrouillon();
  }, [chargerBrouillon]);

  const enregistrerBrouillon = async () => {
    setError('');
    setDraftNotice('');

    try {
      await saveDescenteBrouillon(mission.id, agentId, {
        resultat,
        nouvelIndex,
        observation,
      });
      setDraftNotice('Brouillon enregistré sur cet appareil. Il n’est pas encore transmis au Responsable.');
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible d’enregistrer le brouillon local.',
      );
    }
  };

  /* --------------------------------------------------
     VALIDATION
  -------------------------------------------------- */

  const valider = async () => {
    if (saving || success) return;

    setError('');

    const compteurId = Number(mission.compteur_id);

    if (!Number.isInteger(compteurId) || compteurId <= 0) {
      setError('Identifiant du compteur indisponible. Rechargez la mission.');
      return;
    }

    const motif = observation.trim();

    if (resultat === RESULTAT_CONTROLE) {
      if (nouvelIndex.trim() === '') {
        setError('Saisissez le nouvel index réellement lu sur le compteur.');
        return;
      }

      if (nouveauIndexNombre === null || nouveauIndexNombre < 0) {
        setError('Le nouvel index doit être un nombre positif.');
        return;
      }

      if (indexInferieur && !indexInferieurConfirme) {
        setError(
          'Le nouvel index est inférieur à l’ancien index validé. Vérifiez le compteur puis cochez la confirmation de lecture.',
        );
        return;
      }
    } else if (motif.length < 3) {
      setError(
        'Précisez la situation constatée (3 caractères minimum) pour justifier l’absence de relevé.',
      );
      return;
    }

    Alert.alert(
      'Valider le contrôle ?',
      resultat === RESULTAT_CONTROLE
        ? `Nouvel index ${nouvelIndex.trim()} ${unite} pour ${nomAbonne(mission)}. Cette validation transmet le résultat au Responsable.`
        : `Résultat « ${RESULTATS_VISITE_MOBILE.find((item) => item.value === resultat)?.label || resultat} » transmis sans nouvel index.`,
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Valider', onPress: () => void envoyer() },
      ],
    );
  };

  const envoyer = async () => {
    setSaving(true);
    setError('');

    try {
      if (resultat === RESULTAT_CONTROLE) {
        const response = await createAgentReleve({
          mission_id: mission.id,
          compteur_id: Number(mission.compteur_id),
          nouvel_index: Number(nouvelIndex.trim().replace(',', '.')),
          date_visite_reelle: localDateString(),
          observation: observation.trim() || null,
        });

        if (response?.status !== 'success' || !response?.releve_id) {
          throw new Error(
            response?.message ||
              'Le serveur n’a pas confirmé l’enregistrement du relevé.',
          );
        }
      } else {
        await reportUnsuccessfulVisit(mission.id, resultat, observation.trim());
      }

      await deleteDescenteBrouillon(mission.id, agentId).catch(() => undefined);

      setSuccess(
        resultat === RESULTAT_CONTROLE
          ? 'Visite enregistrée – résultat à examiner. L’ancien index est conservé et le nouvel index observé a été transmis.'
          : 'Visite enregistrée – résultat à examiner. Aucun nouvel index n’a été créé.',
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de transmettre le contrôle.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable onPress={onBack} style={styles.back} disabled={saving}>
          <Text style={styles.backText}>← Annuler et revenir au contrôle</Text>
        </Pressable>

        <Text style={styles.title}>Descente sur terrain</Text>
        <Text style={styles.subtitle}>
          Jour 2 · Enregistrez uniquement la situation réellement constatée chez
          l’abonné.
        </Text>

        <View style={styles.meterCard}>
          <Text style={styles.cardLabel}>ABONNÉ</Text>
          <Text style={styles.meterValue}>{nomAbonne(mission)}</Text>
          <Text style={styles.meterMeta}>
            Réf. {mission.numero_abonne || '—'} · {mission.quartier || 'Quartier non renseigné'}
          </Text>

          <View style={styles.divider} />

          <Text style={styles.cardLabel}>COMPTEUR</Text>
          <Text style={styles.meterValue}>{mission.numero_compteur || '—'}</Text>
          <Text style={styles.meterMeta}>
            {typeCompteurLabel(mission.type_compteur)}
            {unite ? ` · ${unite}` : ''}
          </Text>

          <View style={styles.divider} />

          <Text style={styles.cardLabel}>ANCIEN INDEX VALIDÉ · LECTURE SEULE</Text>
          <Text style={styles.previous}>
            {formatIndex(mission.dernier_index, mission.type_compteur)}
          </Text>
          <Text style={styles.meterMeta}>
            Dernier relevé : {mission.dernier_releve || 'Non disponible'}
          </Text>
        </View>

        <View style={styles.formCard}>
          <Text style={styles.cardLabel}>RÉSULTAT DE VISITE</Text>

          {RESULTATS_VISITE_MOBILE.map((option) => {
            const active = resultat === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => {
                  setResultat(option.value);
                  setError('');
                }}
                style={[styles.choice, active && styles.choiceActive]}
              >
                <View style={[styles.radio, active && styles.radioActive]}>
                  {active && <View style={styles.radioDot} />}
                </View>
                <Text style={[styles.choiceText, active && styles.choiceTextActive]}>
                  {option.label}
                </Text>
              </Pressable>
            );
          })}

          <View style={styles.divider} />

          <Text style={styles.cardLabel}>DATE ET HEURE DE LA VISITE</Text>
          <View style={styles.readonlyRow}>
            <Ionicons name="time-outline" size={16} color={COLORS.blue} />
            <Text style={styles.readonlyValue}>{heureJirama()}</Text>
          </View>

          {resultat === RESULTAT_CONTROLE && (
            <>
              <Text style={[styles.cardLabel, { marginTop: 14 }]}>
                NOUVEL INDEX LU SUR LE COMPTEUR *
              </Text>
              <TextInput
                value={nouvelIndex}
                onChangeText={(value) => {
                  setNouvelIndex(value.replace(/[^0-9.,]/g, ''));
                  setError('');
                }}
                keyboardType="decimal-pad"
                placeholder="Ex. 1250"
                placeholderTextColor={COLORS.subtle}
                style={styles.indexInput}
                editable={!saving && !success}
              />
              <Text style={styles.hint}>
                Recopiez la valeur affichée au compteur. Aucun index n’est généré
                automatiquement.
              </Text>

              {indexInferieur && (
                <View style={styles.warningBox}>
                  <Text style={styles.warningTitle}>
                    Nouvel index inférieur à l’ancien index
                  </Text>
                  <Text style={styles.warningText}>
                    {ancienIndex} → {nouveauIndexNombre}. Vérifiez le compteur
                    (compteur remplacé, inversion de chiffres ou anomalie) avant
                    de valider.
                  </Text>
                  <Pressable
                    onPress={() => setIndexInferieurConfirme((value) => !value)}
                    style={styles.checkRow}
                  >
                    <View
                      style={[
                        styles.checkbox,
                        indexInferieurConfirme && styles.checkboxOn,
                      ]}
                    >
                      {indexInferieurConfirme && (
                        <Text style={styles.checkboxMark}>✓</Text>
                      )}
                    </View>
                    <Text style={styles.checkText}>
                      J’ai vérifié le compteur et je confirme cette lecture.
                    </Text>
                  </Pressable>
                </View>
              )}
            </>
          )}

          <Text style={[styles.cardLabel, { marginTop: 14 }]}>
            OBSERVATION {resultat === RESULTAT_CONTROLE ? '(FACULTATIVE)' : '*'}
          </Text>
          <TextInput
            value={observation}
            onChangeText={(value) => {
              setObservation(value);
              setError('');
            }}
            placeholder={
              resultat === RESULTAT_CONTROLE
                ? 'Ex. cadran lisible, compteur accessible…'
                : 'Décrivez la situation constatée…'
            }
            placeholderTextColor={COLORS.subtle}
            multiline
            style={styles.observation}
            editable={!saving && !success}
          />

          <Text style={styles.hint}>
            La photo du compteur n’est pas proposée : aucun module caméra n’est
            installé dans cette application.
          </Text>
        </View>

        {!!draftNotice && <Text style={styles.draft}>{draftNotice}</Text>}

        {!!error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {!!success && (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{success}</Text>
          </View>
        )}

        {!success ? (
          <View style={styles.actions}>
            <Pressable
              disabled={saving}
              onPress={() => void enregistrerBrouillon()}
              style={[styles.secondary, saving && styles.disabled]}
            >
              <Text style={styles.secondaryText}>Enregistrer le brouillon</Text>
            </Pressable>

            <Pressable
              disabled={saving}
              onPress={() => void valider()}
              style={[styles.primary, saving && styles.disabled]}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryText}>Valider le contrôle</Text>
              )}
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={onSaved} style={styles.primary}>
            <Text style={styles.primaryText}>Terminer et revenir au contrôle</Text>
          </Pressable>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 40, gap: 12 },
  back: { paddingVertical: 8 },
  backText: { color: COLORS.blue, fontSize: 12, fontWeight: '900' },
  title: { color: COLORS.text, fontSize: 23, fontWeight: '900' },
  subtitle: { color: COLORS.muted, fontSize: 12, lineHeight: 18 },
  meterCard: { backgroundColor: COLORS.navy, borderRadius: 17, padding: 17 },
  cardLabel: {
    color: COLORS.subtle,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  meterValue: { color: '#FFFFFF', fontSize: 20, fontWeight: '900', marginTop: 6 },
  meterMeta: { color: '#C9E3ED', fontSize: 10, marginTop: 3 },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 13 },
  previous: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', marginTop: 6 },
  formCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 15,
  },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 46,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 11,
    marginTop: 7,
    backgroundColor: COLORS.field,
  },
  choiceActive: { borderColor: COLORS.blue, backgroundColor: COLORS.blueLight },
  radio: {
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { borderColor: COLORS.blue },
  radioDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.blue,
  },
  choiceText: { color: COLORS.text, fontSize: 12, fontWeight: '700', flex: 1 },
  choiceTextActive: { color: COLORS.navy, fontWeight: '900' },
  readonlyRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 7 },
  readonlyValue: { color: COLORS.text, fontSize: 12, fontWeight: '800' },
  indexInput: {
    height: 68,
    borderWidth: 2,
    borderColor: COLORS.blue,
    borderRadius: 12,
    marginTop: 8,
    paddingHorizontal: 16,
    fontSize: 29,
    fontWeight: '900',
    color: COLORS.navy,
    textAlign: 'center',
    backgroundColor: '#F8FCFE',
  },
  hint: { color: COLORS.muted, fontSize: 10, lineHeight: 16, marginTop: 7 },
  observation: {
    minHeight: 88,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 11,
    color: COLORS.text,
    textAlignVertical: 'top',
    marginTop: 8,
  },
  warningBox: {
    backgroundColor: COLORS.warningBg,
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
    gap: 5,
  },
  warningTitle: { color: COLORS.warning, fontSize: 11, fontWeight: '900' },
  warningText: { color: COLORS.text, fontSize: 10, lineHeight: 16 },
  checkRow: { flexDirection: 'row', gap: 9, alignItems: 'center', marginTop: 5 },
  checkbox: {
    width: 21,
    height: 21,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
  },
  checkboxOn: { backgroundColor: COLORS.blue, borderColor: COLORS.blue },
  checkboxMark: { color: COLORS.white, fontSize: 12, fontWeight: '900' },
  checkText: { flex: 1, color: COLORS.text, fontSize: 10, lineHeight: 16 },
  draft: { color: COLORS.blue, fontSize: 10, fontWeight: '700' },
  errorBox: {
    backgroundColor: COLORS.dangerBg,
    borderRadius: 12,
    padding: 12,
  },
  errorText: { color: COLORS.danger, fontSize: 11, fontWeight: '700', lineHeight: 17 },
  successBox: { backgroundColor: COLORS.successBg, borderRadius: 12, padding: 12 },
  successText: { color: COLORS.success, fontSize: 12, fontWeight: '900', lineHeight: 18 },
  actions: { gap: 9 },
  secondary: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { color: COLORS.blue, fontSize: 12, fontWeight: '800' },
  primary: {
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: COLORS.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: COLORS.white, fontSize: 12, fontWeight: '900' },
  disabled: { opacity: 0.5 },
});
