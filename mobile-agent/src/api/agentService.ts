import { apiRequest } from './apiClient';
import type {
  AgentAbonne,
  AgentAnomalie,
  AgentCompteur,
  AgentDashboardData,
  AgentMission,
  AgentNotification,
  AgentPasswordPayload,
  AgentProfilePayload,
  AgentReleve,
  AgentSettingsPayload,
  AgentSettingsResponse,
} from '../types/agent';

export type {
  AgentAbonne,
  AgentAnomalie,
  AgentCompteur,
  AgentDashboardData,
  AgentNotification,
} from '../types/agent';

type ListResponse<T> = { status: string; data?: T[]; total?: number };
type ItemResponse<T> = { status: string; data?: T; message?: string };

type NotificationListResponse = {
  status: string;
  data?: AgentNotification[];
  unreadCount?: number;
  total?: number;
};

export type AgentNotificationSnapshot = {
  items: AgentNotification[];
  unreadCount: number;
};

export async function fetchAgentMissions(): Promise<AgentMission[]> {
  const response = await apiRequest<ListResponse<AgentMission>>('/agent/missions');
  return Array.isArray(response.data) ? response.data : [];
}

export async function fetchAgentMission(id: number): Promise<AgentMission> {
  const response = await apiRequest<ItemResponse<AgentMission>>(`/agent/missions/${id}`);
  if (!response.data) throw new Error(response.message || 'Détail de mission indisponible.');
  return response.data;
}

export async function startAgentMission(id: number): Promise<void> {
  await apiRequest(`/agent/missions/${id}/statut`, {
    method: 'PATCH',
    body: { statut: 'EN_COURS' },
  });
}

export async function finaliserAgentMission(id: number): Promise<void> {
  await apiRequest(`/agent/missions/${id}/finaliser`, { method: 'PATCH' });
}

export async function reportUnsuccessfulVisit(
  id: number,
  resultatVisite: string,
  motif: string,
): Promise<void> {
  await apiRequest(`/agent/missions/${id}/statut`, {
    method: 'PATCH',
    body: {
      statut: 'A_REPROGRAMMER',
      motif,
      resultat_visite: resultatVisite,
      date_visite_reelle: localDateString(),
    },
  });
}

export async function createAgentReleve(payload: {
  mission_id: number;
  compteur_id: number;
  nouvel_index: number;
  date_visite_reelle: string;
  observation?: string | null;
}): Promise<any> {
  return apiRequest('/agent/releves', { method: 'POST', body: payload });
}

export async function fetchAgentReleves(): Promise<AgentReleve[]> {
  const response = await apiRequest<ListResponse<AgentReleve>>('/agent/releves');
  return Array.isArray(response.data) ? response.data : [];
}

export async function updateAgentReleve(
  id: number,
  payload: {
    date_releve: string;
    date_ancien_releve?: string;
    nouvel_index: number;
    observation?: string | null;
  },
): Promise<ItemResponse<AgentReleve>> {
  return apiRequest<ItemResponse<AgentReleve>>(`/agent/releves/${id}`, {
    method: 'PUT',
    body: payload,
  });
}

export async function fetchAgentAnomalies(): Promise<AgentAnomalie[]> {
  const response = await apiRequest<ListResponse<AgentAnomalie>>('/agent/anomalies');
  return Array.isArray(response.data) ? response.data : [];
}

export async function fetchAgentDashboard(): Promise<AgentDashboardData> {
  return apiRequest<AgentDashboardData>('/agent/dashboard');
}

export async function fetchAgentCompteurs(): Promise<ListResponse<AgentCompteur>> {
  return apiRequest<ListResponse<AgentCompteur>>('/agent/compteurs');
}

export async function fetchAgentAbonnes(): Promise<ListResponse<AgentAbonne>> {
  return apiRequest<ListResponse<AgentAbonne>>('/agent/abonnes');
}

export async function createAgentCompteur(payload: {
  numero_compteur: string;
  type: 'EAU' | 'ELECTRICITE';
  date_installation?: string | null;
  statut?: string;
  abonne_id: number;
}): Promise<ItemResponse<AgentCompteur>> {
  return apiRequest<ItemResponse<AgentCompteur>>('/compteurs', {
    method: 'POST',
    body: payload,
  });
}

export async function fetchAgentNotifications(): Promise<NotificationListResponse> {
  return apiRequest<NotificationListResponse>('/agent/notifications');
}

/**
 * Charge en une seule requête les notifications et le compteur de non-lues
 * utilisés par la cloche et l'aperçu du tableau de bord.
 */
export async function fetchAgentNotificationSnapshot(): Promise<AgentNotificationSnapshot> {
  const response = await fetchAgentNotifications();
  const items = Array.isArray(response.data) ? response.data : [];
  const unreadCount = Number(response.unreadCount);

  return {
    items,
    unreadCount: Number.isFinite(unreadCount)
      ? unreadCount
      : items.filter((item) => String(item.statut || '').toUpperCase() === 'EN_ATTENTE').length,
  };
}

export async function markAgentNotificationAsRead(id: number | string): Promise<void> {
  await apiRequest(`/agent/notifications/${id}/lue`, { method: 'PATCH' });
}

export async function markAllAgentNotificationsAsRead(): Promise<void> {
  await apiRequest('/agent/notifications/lire-tout', { method: 'PATCH' });
}

export async function archiveAgentNotification(id: number | string): Promise<void> {
  await apiRequest(`/notifications/${id}/archiver`, { method: 'PATCH' });
}

export async function deleteAgentNotification(id: number | string): Promise<void> {
  await apiRequest(`/notifications/${id}`, { method: 'DELETE' });
}

export async function fetchAgentArchivedNotifications(): Promise<NotificationListResponse> {
  return apiRequest<NotificationListResponse>('/notifications?vue=archivees');
}

export async function fetchAgentAuditLogs(): Promise<{ status: string; logs?: unknown[] }> {
  return apiRequest<{ status: string; logs?: unknown[] }>('/settings/audit');
}

export async function fetchAgentSettings(): Promise<AgentSettingsResponse> {
  return apiRequest<AgentSettingsResponse>('/settings');
}

export async function saveAgentProfile(
  payload: AgentProfilePayload,
): Promise<AgentSettingsResponse> {
  return apiRequest<AgentSettingsResponse>('/settings/profile', {
    method: 'PATCH',
    body: payload,
  });
}

export async function saveAgentPreferences(
  payload: AgentSettingsPayload,
): Promise<AgentSettingsResponse> {
  return apiRequest<AgentSettingsResponse>('/settings/preferences', {
    method: 'PATCH',
    body: payload,
  });
}

export async function changeAgentPassword(
  payload: AgentPasswordPayload,
): Promise<AgentSettingsResponse> {
  return apiRequest<AgentSettingsResponse>('/settings/password', {
    method: 'PATCH',
    body: payload,
  });
}

export function localDateString(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
