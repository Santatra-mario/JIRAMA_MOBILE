import * as SQLite from 'expo-sqlite';

/**
 * Brouillons locaux de descente sur terrain.
 *
 * Table strictement additive, créée dans la même base locale que les autres
 * données hors ligne de l'Agent. Aucune table existante n'est modifiée.
 */

export type DescenteBrouillon = {
  missionId: string;
  agentId: string;
  resultat: string;
  nouvelIndex: string;
  observation: string;
  updatedAt: string;
};

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;
let schemaReady: Promise<void> | null = null;

async function getDatabase() {
  if (!databasePromise) {
    databasePromise = SQLite.openDatabaseAsync('jirama_agent_local.db');
  }
  return databasePromise;
}

async function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      const db = await getDatabase();
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS agent_descente_brouillons (
          mission_id TEXT PRIMARY KEY NOT NULL,
          owner_agent_id TEXT NULL,
          payload_json TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  await schemaReady;
}

export async function saveDescenteBrouillon(
  missionId: number | string,
  agentId: number | string,
  draft: {
    resultat: string;
    nouvelIndex: string;
    observation: string;
  },
): Promise<void> {
  await ensureSchema();
  const db = await getDatabase();

  await db.runAsync(
    `INSERT INTO agent_descente_brouillons (mission_id, owner_agent_id, payload_json, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(mission_id) DO UPDATE SET
       owner_agent_id = excluded.owner_agent_id,
       payload_json = excluded.payload_json,
       updated_at = excluded.updated_at`,
    String(missionId),
    String(agentId),
    JSON.stringify(draft),
    new Date().toISOString(),
  );
}

export async function getDescenteBrouillon(
  missionId: number | string,
  agentId: number | string,
): Promise<DescenteBrouillon | null> {
  await ensureSchema();
  const db = await getDatabase();

  const row = await db.getFirstAsync<{
    payload_json: string;
    updated_at: string;
  }>(
    'SELECT payload_json, updated_at FROM agent_descente_brouillons WHERE mission_id = ? AND owner_agent_id = ?',
    String(missionId),
    String(agentId),
  );

  if (!row) return null;

  try {
    const parsed = JSON.parse(row.payload_json);
    return {
      missionId: String(missionId),
      agentId: String(agentId),
      resultat: String(parsed?.resultat || 'CONTROLE_EFFECTUE'),
      nouvelIndex: String(parsed?.nouvelIndex || ''),
      observation: String(parsed?.observation || ''),
      updatedAt: row.updated_at,
    };
  } catch {
    return null;
  }
}

export async function deleteDescenteBrouillon(
  missionId: number | string,
  agentId: number | string,
): Promise<void> {
  await ensureSchema();
  const db = await getDatabase();

  await db.runAsync(
    'DELETE FROM agent_descente_brouillons WHERE mission_id = ? AND owner_agent_id = ?',
    String(missionId),
    String(agentId),
  );
}
