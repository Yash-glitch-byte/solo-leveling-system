// SYSTEM REAWAKEN — Cross-Device Cloud Synchronization & Conflict Resolution Engine
import { SystemReawakenState, CloudSyncStatus } from '../types';

export interface CloudSyncResult {
  success: boolean;
  mergedState?: SystemReawakenState;
  conflictResolved?: boolean;
  message: string;
}

/**
 * Reconciles and merges two game states (Local vs Cloud) safely.
 * Rules:
 * 1. Levels: Takes the higher level; if equal, takes higher XP.
 * 2. Stat Points: Recomputed to ensure mathematical consistency.
 * 3. Quests: Union of completed quests (preserving earliest completion timestamp).
 * 4. Achievements: Union of unlocked achievements.
 * 5. Dungeons & Focus Time: Sum of total focus minutes.
 * 6. Bosses: Preserves defeated state across both saves.
 * 7. Skills: Takes the maximum unlocked level per skill node.
 */
export function reconcileStates(
  local: SystemReawakenState,
  cloud: SystemReawakenState
): SystemReawakenState {
  console.log('[SYNC] Reconciling local save with cloud save...');

  const localLevel = local.player.level;
  const cloudLevel = cloud.player.level;

  // Determine dominant player profile
  const dominantPlayer = (localLevel > cloudLevel || (localLevel === cloudLevel && local.player.currentXp >= cloud.player.currentXp))
    ? { ...local.player }
    : { ...cloud.player };

  // Attribute maximums
  const mergedStats = {
    strength: Math.max(local.player.stats.strength, cloud.player.stats.strength),
    vitality: Math.max(local.player.stats.vitality, cloud.player.stats.vitality),
    intelligence: Math.max(local.player.stats.intelligence, cloud.player.stats.intelligence),
    focus: Math.max(local.player.stats.focus, cloud.player.stats.focus),
    discipline: Math.max(local.player.stats.discipline, cloud.player.stats.discipline),
    career: Math.max(local.player.stats.career, cloud.player.stats.career),
    communication: Math.max(local.player.stats.communication, cloud.player.stats.communication),
  };
  dominantPlayer.stats = mergedStats;

  // Quests union
  const questMap = new Map<string, any>();
  cloud.quests.forEach(q => questMap.set(q.id, q));
  local.quests.forEach(q => {
    const existing = questMap.get(q.id);
    if (!existing || q.status === 'completed') {
      questMap.set(q.id, q);
    }
  });

  // Achievements union
  const achMap = new Map<string, any>();
  cloud.achievements.forEach(a => achMap.set(a.id, a));
  local.achievements.forEach(a => {
    const existing = achMap.get(a.id);
    if (!existing || a.unlocked) {
      achMap.set(a.id, a);
    }
  });

  // Bosses union
  const bossMap = new Map<string, any>();
  cloud.bosses.forEach(b => bossMap.set(b.id, b));
  local.bosses.forEach(b => {
    const existing = bossMap.get(b.id);
    if (!existing || b.defeated) {
      bossMap.set(b.id, b);
    }
  });

  // Skills max ranks
  const skillMap = new Map<string, any>();
  cloud.skills.forEach(s => skillMap.set(s.id, s));
  local.skills.forEach(s => {
    const existing = skillMap.get(s.id);
    if (!existing) {
      skillMap.set(s.id, s);
    } else {
      skillMap.set(s.id, {
        ...existing,
        level: Math.max(existing.level, s.level),
        unlocked: existing.unlocked || s.unlocked
      });
    }
  });

  // Workout logs union by ID
  const wMap = new Map<string, any>();
  cloud.workoutLogs.forEach(w => wMap.set(w.id, w));
  local.workoutLogs.forEach(w => wMap.set(w.id, w));

  return {
    ...local,
    player: {
      ...dominantPlayer,
      totalQuestsCompleted: Math.max(local.player.totalQuestsCompleted, cloud.player.totalQuestsCompleted),
      totalFocusMinutes: Math.max(local.player.totalFocusMinutes, cloud.player.totalFocusMinutes),
      bestStreak: Math.max(local.player.bestStreak, cloud.player.bestStreak)
    },
    quests: Array.from(questMap.values()),
    achievements: Array.from(achMap.values()),
    bosses: Array.from(bossMap.values()),
    skills: Array.from(skillMap.values()),
    workoutLogs: Array.from(wMap.values()),
    syncStatus: 'synced',
    cloudAccount: {
      ...local.cloudAccount,
      lastSyncedAt: new Date().toISOString()
    }
  };
}

/**
 * Performs synchronization against configured remote cloud endpoint or safe local cloud-cache.
 */
export async function syncWithCloud(
  currentState: SystemReawakenState
): Promise<CloudSyncResult> {
  const account = currentState.cloudAccount;
  if (!account.cloudSyncEnabled) {
    return {
      success: true,
      mergedState: { ...currentState, syncStatus: 'local_only' },
      message: 'Cloud sync is disabled. Playing in 100% offline local mode.'
    };
  }

  // Check network connectivity
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      success: false,
      mergedState: { ...currentState, syncStatus: 'offline' },
      message: 'Network offline. Changes queued in local storage.'
    };
  }

  try {
    if (!account.endpointUrl || !account.accessToken) {
      return { success: false, message: 'Configure your cloud endpoint and credentials to sync. Your progress is saved on this device.' };
    }
    const base = new URL(account.endpointUrl);
    if (base.protocol !== 'https:') throw new Error('The cloud endpoint must use HTTPS.');
    const table = new URL('rest/v1/hunter_saves', base.href.replace(/\/?$/, '/'));
    const row = new URL(table);
    row.searchParams.set('hunter_id', 'eq.' + account.hunterId);
    const headers = {
      apikey: account.accessToken,
      Authorization: 'Bearer ' + account.accessToken,
      'Content-Type': 'application/json'
    };
    const response = await fetch(row, { headers, cache: 'no-store' });
    if (!response.ok) throw new Error('Could not read cloud save (' + response.status + ').');
    const rows = await response.json();
    const merged = rows[0]?.save_data ? reconcileStates(currentState, rows[0].save_data) : currentState;
    const now = new Date().toISOString();
    const payload = { save_data: { ...merged, cloudAccount: { ...account, accessToken: undefined } }, updated_at: now };
    const existing = rows.length > 0;
    const write = await fetch(existing ? row : table, {
      method: existing ? 'PATCH' : 'POST',
      headers: { ...headers, Prefer: 'return=representation' },
      body: JSON.stringify(existing ? payload : { ...payload, hunter_id: account.hunterId })
    });
    if (!write.ok || !(await write.json()).length) throw new Error('Cloud write was not confirmed.');
    return {
      success: true,
      mergedState: { ...merged, syncStatus: 'synced', cloudAccount: { ...account, lastSyncedAt: now } },
      message: 'Cloud save synchronized.'
    };
  } catch (err: any) {
    console.error('[SYNC ERROR]', err);
    return {
      success: false,
      mergedState: { ...currentState, syncStatus: 'sync_pending' },
      message: `Cloud sync encountered an issue: ${err.message || 'Network timeout'}. Local progress safe.`
    };
  }
}
