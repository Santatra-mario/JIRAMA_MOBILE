import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { fetchAgentMissions } from '../../api/agentService';
import { EmptyState, ErrorState, LoadingState } from '../../components/ScreenState';
import type { AgentMission } from '../../types/agent';
import { COLORS } from '../../theme/colors';

type DueStatus = 'A_VENIR' | 'EN_COURS' | 'EFFECTUE' | 'EN_RETARD' | string;

const STATUS_LABEL: Record<string, string> = {
  A_VENIR: 'À venir', EN_COURS: 'En cours', EFFECTUE: 'Effectué', EN_RETARD: 'En retard',
};
const STATUS_COLOR: Record<string, string> = {
  A_VENIR: COLORS.blue, EN_COURS: COLORS.warning, EFFECTUE: COLORS.success, EN_RETARD: COLORS.danger,
};

export default function MissionsScreen({ onSelect }: { onSelect: (mission: AgentMission) => void }) {
  const [missions, setMissions] = useState<AgentMission[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('TOUTES');

  const load = useCallback(async () => {
    setError('');
    try { setMissions(await fetchAgentMissions()); }
    catch (err: any) { setError(err?.message || 'Impossible de charger les missions.'); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const visible = useMemo(() => missions.filter((m) => {
    const term = search.trim().toLowerCase();
    const matchText = !term || [m.numero_abonne, m.abonne_nom, m.abonne_prenom, m.numero_compteur, m.quartier, m.adresse, String(m.id)].some((v) => String(v || '').toLowerCase().includes(term));
    const status = String(m.statut || '').toUpperCase();
    const matchFilter = filter === 'TOUTES'
      || (filter === 'A_FAIRE' && ['PLANIFIEE', 'EN_COURS'].includes(status))
      || (filter === 'TERMINEES' && status === 'TERMINEE')
      || (filter === 'A_REPROGRAMMER' && status === 'A_REPROGRAMMER');
    return matchText && matchFilter;
  }), [missions, search, filter]);

  if (loading) return <LoadingState label="Chargement des missions..." />;
  if (error && !missions.length) return <ErrorState message={error} onRetry={load} />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={COLORS.blue} />}>
      <Text style={styles.title}>Mes missions</Text>
      <Text style={styles.subtitle}>Missions publiées et attribuées à votre compte Agent. Chaque fiche présente la descente du Jour 2 et la finalisation du Jour 3.</Text>
      <TextInput value={search} onChangeText={setSearch} placeholder="Rechercher abonné, compteur, quartier..." placeholderTextColor={COLORS.muted} style={styles.search} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {([['TOUTES', 'Toutes'], ['A_FAIRE', 'À faire'], ['TERMINEES', 'Terminées'], ['A_REPROGRAMMER', 'À revoir']] as const).map(([value, label]) => <Pressable key={value} onPress={() => setFilter(value)} style={[styles.filter, filter === value && styles.filterActive]}><Text style={[styles.filterText, filter === value && styles.filterTextActive]}>{label}</Text></Pressable>)}
      </ScrollView>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {visible.length === 0 ? <EmptyState title="Aucune mission trouvée" message="Aucune mission ne correspond à votre recherche ou à ce filtre. Vérifiez aussi que le Responsable a publié le planning." /> : visible.map((mission) => <MissionCard key={mission.id} mission={mission} onPress={() => onSelect(mission)} />)}
    </ScrollView>
  );
}

function MissionCard({ mission, onPress }: { mission: AgentMission; onPress: () => void }) {
  const status = String(mission.statut || '').toUpperCase();
  const statusColor = status === 'TERMINEE' ? COLORS.success : status === 'A_REPROGRAMMER' ? COLORS.danger : status === 'EN_COURS' ? COLORS.blue : COLORS.warning;
  const customer = [mission.abonne_prenom, mission.abonne_nom].filter(Boolean).join(' ') || 'Abonné';
  return <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}>
    <View style={styles.cardTop}><Text style={styles.missionId}>MISSION #{mission.id}</Text><View style={[styles.badge, { backgroundColor: statusColor + '18' }]}><Text style={[styles.badgeText, { color: statusColor }]}>{status.replaceAll('_', ' ')}</Text></View></View>
    <Text style={styles.customer}>{customer}</Text>
    <Text style={styles.secondary}>Abonné : {mission.numero_abonne || '—'} · Compteur : {mission.numero_compteur || '—'}</Text>
    <Text style={styles.meta}>{mission.type_compteur || 'Type non précisé'} · {mission.quartier || 'Quartier non renseigné'} · {mission.adresse || 'Adresse non renseignée'}</Text>
    <View style={styles.calendarTitle}><Text style={styles.calendarTitleText}>CALENDRIER DU SUIVI DE CONSOMMATION</Text></View>
    <View style={styles.dueRow}>
      <DueBlock title="JOUR 2 · DESCENTE" date={mission.date_jour2 || mission.date_prevue} status={mission.statut_jour2 || legacyStatus(mission, 2)} realDate={mission.date_visite_reelle} />
      <DueBlock title="JOUR 3 · FINALISATION" date={mission.date_jour3 || mission.date_limite} status={mission.statut_jour3 || legacyStatus(mission, 3)} realDate={mission.date_finalisation_reelle} />
    </View>
    {mission.statut_jour2 === 'EN_RETARD' || mission.statut_jour3 === 'EN_RETARD' ? <Text style={styles.lateText}>Une échéance de cette mission est en retard. Ouvrez le détail pour consulter l’action attendue.</Text> : null}
    <Text style={styles.link}>Ouvrir la mission →</Text>
  </Pressable>;
}

function legacyStatus(mission: AgentMission, day: 2 | 3): DueStatus {
  const general = String(mission.statut || '').toUpperCase();
  if (day === 2 && (mission.date_visite_reelle || mission.releve_id)) return 'EFFECTUE';
  if (day === 3 && (mission.date_finalisation_reelle || (general === 'TERMINEE' && mission.date_visite_reelle))) return 'EFFECTUE';
  const date = day === 2 ? (mission.date_jour2 || mission.date_prevue) : (mission.date_jour3 || mission.date_limite);
  if (!date) return 'A_VENIR';
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Indian/Antananarivo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const values: Record<string, string> = {};
  parts.forEach((part) => { values[part.type] = part.value; });
  const today = `${values.year}-${values.month}-${values.day}`;
  if (date < today) return 'EN_RETARD';
  if (date === today) return 'EN_COURS';
  return 'A_VENIR';
}

function DueBlock({ title, date, status, realDate }: { title: string; date?: string | null; status: DueStatus; realDate?: string | null }) {
  const key = String(status || 'A_VENIR').toUpperCase();
  const color = STATUS_COLOR[key] || COLORS.muted;
  return <View style={styles.dueBlock}>
    <Text style={styles.dueTitle}>{title}</Text>
    <Text style={styles.dueDate}>{date || 'Date à confirmer'}</Text>
    <View style={[styles.dueBadge, { backgroundColor: color + '18' }]}><Text style={[styles.dueBadgeText, { color }]}>{STATUS_LABEL[key] || key.replaceAll('_', ' ')}</Text></View>
    {realDate ? <Text style={styles.realDate}>Réalisé : {realDate}</Text> : <Text style={styles.realDate}>Non confirmé</Text>}
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background }, content: { padding: 16, paddingBottom: 30 }, title: { color: COLORS.text, fontSize: 24, fontWeight: '900' }, subtitle: { color: COLORS.muted, fontSize: 12, lineHeight: 18, marginTop: 5, marginBottom: 14 }, search: { height: 48, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: '#FFFFFF', paddingHorizontal: 14, color: COLORS.text }, filters: { gap: 8, paddingVertical: 13 }, filter: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 20, backgroundColor: '#FFFFFF', paddingVertical: 8, paddingHorizontal: 13 }, filterActive: { backgroundColor: COLORS.navy, borderColor: COLORS.navy }, filterText: { color: COLORS.muted, fontSize: 11, fontWeight: '800' }, filterTextActive: { color: '#FFFFFF' }, card: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: COLORS.border, borderRadius: 15, padding: 15, marginBottom: 11 }, cardPressed: { opacity: 0.85 }, cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, missionId: { color: COLORS.muted, fontSize: 10, fontWeight: '900', letterSpacing: 0.6 }, badge: { paddingVertical: 5, paddingHorizontal: 8, borderRadius: 20 }, badgeText: { fontSize: 9, fontWeight: '900' }, customer: { color: COLORS.text, fontSize: 17, fontWeight: '900', marginTop: 12 }, secondary: { color: COLORS.muted, fontSize: 11, marginTop: 5 }, meta: { color: COLORS.muted, fontSize: 10, marginTop: 5 }, calendarTitle: { borderTopWidth: 1, borderTopColor: COLORS.border, marginTop: 13, paddingTop: 11 }, calendarTitleText: { color: COLORS.navy, fontSize: 9, fontWeight: '900', letterSpacing: 0.6 }, dueRow: { flexDirection: 'row', gap: 8, marginTop: 9 }, dueBlock: { flex: 1, minWidth: 0, backgroundColor: '#F7FAFC', borderRadius: 11, borderWidth: 1, borderColor: COLORS.border, padding: 10 }, dueTitle: { color: COLORS.muted, fontSize: 8, fontWeight: '900' }, dueDate: { color: COLORS.text, fontSize: 12, fontWeight: '900', marginTop: 7 }, dueBadge: { alignSelf: 'flex-start', borderRadius: 12, paddingVertical: 4, paddingHorizontal: 7, marginTop: 7 }, dueBadgeText: { fontSize: 9, fontWeight: '900' }, realDate: { color: COLORS.muted, fontSize: 9, marginTop: 6 }, lateText: { color: COLORS.danger, fontSize: 10, fontWeight: '800', marginTop: 9 }, link: { color: COLORS.blue, fontSize: 12, fontWeight: '900', marginTop: 13 }, error: { color: COLORS.danger, marginBottom: 8, fontSize: 12 },
});
