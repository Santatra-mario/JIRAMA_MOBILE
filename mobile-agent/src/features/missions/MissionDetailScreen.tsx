import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { fetchAgentMission, finaliserAgentMission, reportUnsuccessfulVisit, startAgentMission } from '../../api/agentService';
import { ErrorState, LoadingState } from '../../components/ScreenState';
import type { AgentMission } from '../../types/agent';
import { COLORS } from '../../theme/colors';

const VISIT_RESULTS = [
  ['ABONNE_ABSENT', 'Abonné absent'],
  ['COMPTEUR_INACCESSIBLE', 'Compteur inaccessible'],
  ['INDEX_ILLISIBLE', 'Index illisible'],
  ['COMPTEUR_A_INTERVENIR', 'Compteur à faire intervenir'],
  ['AUTRE', 'Autre situation'],
] as const;
const STATUS_LABEL: Record<string, string> = { A_VENIR: 'À venir', EN_COURS: 'En cours', EFFECTUE: 'Effectué', EN_RETARD: 'En retard' };
const STATUS_COLOR: Record<string, string> = { A_VENIR: COLORS.blue, EN_COURS: COLORS.warning, EFFECTUE: COLORS.success, EN_RETARD: COLORS.danger };

export default function MissionDetailScreen({ missionId, onBack, onRead, onUpdated }: { missionId: number; onBack: () => void; onRead: (mission: AgentMission) => void; onUpdated: () => void }) {
  const [mission, setMission] = useState<AgentMission | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [result, setResult] = useState<string>('ABONNE_ABSENT');
  const [reason, setReason] = useState('');

  const load = async () => {
    setLoading(true); setError('');
    try { setMission(await fetchAgentMission(missionId)); }
    catch (err: any) { setError(err?.message || 'Mission indisponible.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [missionId]);

  const start = async () => {
    if (!mission) return;
    setSaving(true); setError('');
    try { await startAgentMission(mission.id); await load(); onUpdated(); }
    catch (err: any) { setError(err?.message || 'Impossible de démarrer la mission.'); }
    finally { setSaving(false); }
  };

  const sendReport = async () => {
    if (!mission || reason.trim().length < 3) { setError('Décrivez brièvement la situation (3 caractères minimum).'); return; }
    setSaving(true); setError('');
    try { await reportUnsuccessfulVisit(mission.id, result, reason.trim()); setReporting(false); setReason(''); await load(); onUpdated(); }
    catch (err: any) { setError(err?.message || 'Impossible de transmettre le résultat de visite.'); }
    finally { setSaving(false); }
  };

  const finalize = async () => {
    if (!mission) return;
    setSaving(true); setError('');
    try { await finaliserAgentMission(mission.id); await load(); onUpdated(); }
    catch (err: any) { setError(err?.message || 'Impossible de finaliser la mission.'); }
    finally { setSaving(false); }
  };

  if (loading) return <LoadingState label="Chargement du détail de mission..." />;
  if (error && !mission) return <ErrorState message={error} onRetry={load} />;
  if (!mission) return <ErrorState message="Mission introuvable." onRetry={load} />;

  const customer = [mission.abonne_prenom, mission.abonne_nom].filter(Boolean).join(' ') || 'Abonné';
  const status = String(mission.statut || '').toUpperCase();
  const day2Status = String(mission.statut_jour2 || fallbackStatus(mission, 2)).toUpperCase();
  const day3Status = String(mission.statut_jour3 || fallbackStatus(mission, 3)).toUpperCase();
  const visitRecorded = Boolean(mission.date_visite_reelle) || Boolean(mission.releve_id);
  const day3Date = mission.date_jour3 || mission.date_limite;
  const day2IsDue = ['EN_COURS', 'EN_RETARD'].includes(day2Status);
  const day3IsDue = ['EN_COURS', 'EN_RETARD'].includes(day3Status);
  const canFinalize = visitRecorded && !mission.date_finalisation_reelle && Boolean(day3Date) && day3IsDue && ['EN_COURS', 'A_REPROGRAMMER', 'TERMINEE'].includes(status);
  const canRead = ['PLANIFIEE', 'EN_COURS'].includes(status) && day2IsDue && !mission.releve_id && !mission.date_visite_reelle;
  const canStart = status === 'PLANIFIEE' && day2IsDue && !visitRecorded;

  return <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
    <Pressable onPress={onBack} style={styles.back}><Text style={styles.backText}>← Retour aux missions</Text></Pressable>
    <View style={styles.header}><Text style={styles.eyebrow}>MISSION #{mission.id}</Text><Text style={styles.title}>{customer}</Text><Text style={styles.sub}>Abonné {mission.numero_abonne || '—'}</Text></View>
    <Info label="Adresse" value={mission.adresse || 'Non renseignée'} />
    <Info label="Fokontany" value={String(mission.fokontany || '').trim() || 'Non renseigné'} />
    <Info label="Quartier / Commune" value={[mission.quartier, mission.commune].filter(Boolean).join(' · ') || 'Non renseigné'} />
    <Info label="Compteur" value={`${mission.numero_compteur || '—'} · ${mission.type_compteur || 'Type non précisé'}`} />
    <Info label="Statut général" value={status.replaceAll('_', ' ')} />

    <View style={styles.calendarCard}>
      <Text style={styles.calendarTitle}>CALENDRIER DU SUIVI DE CONSOMMATION</Text>
      <DueLine title="JOUR 2 · DEUXIÈME DESCENTE TERRAIN" date={mission.date_jour2 || mission.date_prevue} status={day2Status} realDate={mission.date_visite_reelle} />
      <View style={styles.separator} />
      <DueLine title="JOUR 3 · CONTRÔLE ET FINALISATION" date={day3Date} status={day3Status} realDate={mission.date_finalisation_reelle} />
      <Text style={styles.calendarHint}>Le Jour 3 concerne la vérification et la finalisation du dossier du Jour 2. Il ne correspond pas à une nouvelle lecture automatique du compteur.</Text>
    </View>
    {!day2IsDue && !visitRecorded ? <View style={styles.pendingBox}><Text style={styles.pendingText}>La descente terrain sera disponible à partir du {mission.date_jour2 || mission.date_prevue || 'Jour 2 prévu'}. Aucun index ne doit être saisi avant cette échéance.</Text></View> : null}

    <View style={styles.readingCard}><Text style={styles.readingLabel}>DERNIER INDEX DE RÉFÉRENCE</Text><Text style={styles.readingValue}>{mission.dernier_index ?? 'Premier relevé'} <Text style={styles.unit}>{mission.type_compteur === 'EAU' ? 'm³' : 'kWh'}</Text></Text><Text style={styles.readingDate}>Date : {mission.dernier_releve || 'Aucun relevé antérieur'}</Text><Text style={styles.readingHint}>Valeur fournie par le serveur · Lecture seule</Text></View>
    {!!mission.observations && <Info label="Consignes" value={mission.observations} />}
    {!!mission.resultat_visite && <Info label="Résultat de la visite" value={mission.resultat_visite.replaceAll('_', ' ')} />}
    {!!mission.motif_reprogrammation && <Info label="Motif / observation de visite" value={mission.motif_reprogrammation} />}
    {mission.releve_id ? <Info label="Relevé enregistré" value={`Relevé #${mission.releve_id}${mission.index_releve !== undefined ? ` · nouvel index ${mission.index_releve}` : ''}`} /> : null}
    {!!error && <Text style={styles.error}>{error}</Text>}

    {canStart ? <ActionButton title="Démarrer la descente du Jour 2" onPress={start} loading={saving} /> : null}
    {canRead ? <ActionButton title="Saisir le nouvel index du Jour 2" onPress={() => onRead(mission)} /> : null}
    {canRead && <Pressable style={styles.outlineButton} onPress={() => setReporting((v) => !v)}><Text style={styles.outlineText}>{reporting ? 'Fermer le formulaire' : 'Signaler une visite sans relevé'}</Text></Pressable>}
    {reporting && canRead && <View style={styles.reportCard}><Text style={styles.reportTitle}>Résultat de la visite</Text>{VISIT_RESULTS.map(([value, label]) => <Pressable key={value} onPress={() => setResult(value)} style={styles.choice}><View style={[styles.radio, result === value && styles.radioActive]} /> <Text style={styles.choiceText}>{label}</Text></Pressable>)}<TextInput value={reason} onChangeText={setReason} placeholder="Décrivez la situation constatée..." placeholderTextColor={COLORS.muted} multiline style={styles.textarea} /><ActionButton title="Transmettre le résultat au Responsable" onPress={sendReport} loading={saving} /></View>}

    {canFinalize ? <View style={styles.finalizeBox}><Text style={styles.finalizeTitle}>Finalisation du Jour 3 disponible</Text><Text style={styles.finalizeText}>Vérifiez les données de la visite du Jour 2, puis confirmez la finalisation de ce dossier.</Text><ActionButton title="Confirmer la finalisation" onPress={finalize} loading={saving} /></View> : null}
    {visitRecorded && !mission.date_finalisation_reelle && !canFinalize ? <View style={styles.pendingBox}><Text style={styles.pendingText}>Le résultat du Jour 2 est enregistré. La finalisation sera disponible à partir du {day3Date || 'Jour 3 prévu'}.</Text></View> : null}
    {mission.date_finalisation_reelle ? <View style={styles.closed}><Text style={styles.closedText}>Finalisation confirmée le {mission.date_finalisation_reelle}.</Text></View> : null}
    {!canRead && !canFinalize && !mission.date_finalisation_reelle && !visitRecorded ? <View style={styles.closed}><Text style={styles.closedText}>Cette mission n'est pas actuellement ouverte à la saisie.</Text></View> : null}
    {status === 'A_REPROGRAMMER' && mission.date_finalisation_reelle ? <View style={styles.pendingBox}><Text style={styles.pendingText}>La vérification est finalisée, mais une contre-visite ou une décision du Responsable reste nécessaire.</Text></View> : null}
  </ScrollView>;
}

function todayIso(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Indian/Antananarivo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values: Record<string, string> = {};
  parts.forEach((part) => { values[part.type] = part.value; });
  return `${values.year}-${values.month}-${values.day}`;
}

function fallbackStatus(mission: AgentMission, day: 2 | 3): string {
  if (day === 2 && (mission.date_visite_reelle || mission.releve_id)) return 'EFFECTUE';
  if (day === 3 && (mission.date_finalisation_reelle || (mission.statut === 'TERMINEE' && mission.date_visite_reelle))) return 'EFFECTUE';
  const date = day === 2 ? mission.date_prevue : mission.date_limite;
  if (!date) return 'A_VENIR';
  const today = todayIso();
  if (date < today) return 'EN_RETARD';
  if (date === today) return 'EN_COURS';
  return 'A_VENIR';
}

function DueLine({ title, date, status, realDate }: { title: string; date?: string | null; status: string; realDate?: string | null }) {
  const key = STATUS_COLOR[status] ? status : 'A_VENIR';
  return <View style={styles.dueLine}>
    <View style={styles.dueTextWrap}><Text style={styles.dueTitle}>{title}</Text><Text style={styles.dueDate}>{date || 'Date non renseignée'}</Text><Text style={styles.dueReal}>{realDate ? `Réalisé le ${realDate}` : 'Réalisation non confirmée'}</Text></View>
    <View style={[styles.dueBadge, { backgroundColor: STATUS_COLOR[key] + '18' }]}><Text style={[styles.dueBadgeText, { color: STATUS_COLOR[key] }]}>{STATUS_LABEL[key] || key}</Text></View>
  </View>;
}

function Info({ label, value }: { label: string; value: string }) { return <View style={styles.info}><Text style={styles.infoLabel}>{label}</Text><Text style={styles.infoValue}>{value}</Text></View>; }
function ActionButton({ title, onPress, loading = false }: { title: string; onPress: () => void; loading?: boolean }) { return <Pressable disabled={loading} onPress={onPress} style={[styles.primary, loading && { opacity: 0.6 }]}>{loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>{title}</Text>}</Pressable>; }

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background }, content: { padding: 16, paddingBottom: 35 }, back: { paddingVertical: 9 }, backText: { color: COLORS.blue, fontSize: 12, fontWeight: '900' }, header: { backgroundColor: COLORS.navy, borderRadius: 18, padding: 19, marginBottom: 12 }, eyebrow: { color: '#9DDDE9', fontSize: 10, fontWeight: '900' }, title: { color: '#FFFFFF', fontSize: 21, fontWeight: '900', marginTop: 8 }, sub: { color: '#D6E5ED', marginTop: 5, fontSize: 12 }, info: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: COLORS.border, padding: 13, borderRadius: 12, marginBottom: 8 }, infoLabel: { color: COLORS.muted, fontSize: 10, fontWeight: '800' }, infoValue: { color: COLORS.text, fontSize: 13, fontWeight: '700', marginTop: 5 }, calendarCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: COLORS.border, borderRadius: 15, padding: 15, marginBottom: 10 }, calendarTitle: { color: COLORS.navy, fontSize: 10, fontWeight: '900', letterSpacing: 0.6, marginBottom: 13 }, dueLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, dueTextWrap: { flex: 1 }, dueTitle: { color: COLORS.muted, fontSize: 9, fontWeight: '900' }, dueDate: { color: COLORS.text, fontSize: 15, fontWeight: '900', marginTop: 5 }, dueReal: { color: COLORS.muted, fontSize: 10, marginTop: 3 }, dueBadge: { borderRadius: 15, paddingVertical: 6, paddingHorizontal: 9 }, dueBadgeText: { fontSize: 9, fontWeight: '900' }, separator: { height: 1, backgroundColor: COLORS.border, marginVertical: 13 }, calendarHint: { color: COLORS.muted, fontSize: 10, lineHeight: 15, marginTop: 12 }, readingCard: { backgroundColor: COLORS.blueLight, borderColor: '#B9DDEB', borderWidth: 1, borderRadius: 15, padding: 16, marginVertical: 8 }, readingLabel: { color: COLORS.blue, fontWeight: '900', fontSize: 10, letterSpacing: 0.8 }, readingValue: { color: COLORS.navy, fontSize: 30, fontWeight: '900', marginTop: 9 }, unit: { fontSize: 15 }, readingDate: { color: COLORS.text, fontSize: 11, marginTop: 4 }, readingHint: { color: COLORS.muted, fontSize: 10, marginTop: 7 }, primary: { minHeight: 50, backgroundColor: COLORS.blue, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 10, paddingHorizontal: 12 }, primaryText: { color: '#FFFFFF', fontSize: 13, fontWeight: '900' }, outlineButton: { borderWidth: 1, borderColor: COLORS.border, backgroundColor: '#FFFFFF', borderRadius: 12, minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 10 }, outlineText: { color: COLORS.text, fontSize: 12, fontWeight: '800' }, reportCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: COLORS.border, borderRadius: 15, padding: 14, marginTop: 12 }, reportTitle: { color: COLORS.text, fontSize: 15, fontWeight: '900', marginBottom: 8 }, choice: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, gap: 10 }, radio: { width: 17, height: 17, borderRadius: 9, borderWidth: 1.5, borderColor: COLORS.muted }, radioActive: { borderWidth: 5, borderColor: COLORS.blue }, choiceText: { color: COLORS.text, fontSize: 12 }, textarea: { borderColor: COLORS.border, borderWidth: 1, borderRadius: 10, minHeight: 80, padding: 11, textAlignVertical: 'top', color: COLORS.text, marginTop: 8 }, error: { color: COLORS.danger, fontSize: 12, marginVertical: 8 }, finalizeBox: { backgroundColor: COLORS.blueLight, borderColor: '#B9DDEB', borderWidth: 1, padding: 14, borderRadius: 13, marginTop: 13 }, finalizeTitle: { color: COLORS.navy, fontSize: 14, fontWeight: '900' }, finalizeText: { color: COLORS.text, fontSize: 11, lineHeight: 16, marginTop: 5 }, pendingBox: { backgroundColor: COLORS.warningBg, borderRadius: 12, padding: 13, marginTop: 12 }, pendingText: { color: COLORS.warning, fontSize: 11, lineHeight: 16, fontWeight: '700' }, closed: { padding: 14, backgroundColor: COLORS.successBg, borderRadius: 12, marginTop: 12 }, closedText: { color: COLORS.success, fontSize: 12, fontWeight: '700' },
});
