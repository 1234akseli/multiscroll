/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export interface BackupSnapshotMeta {
  backupId: string;
  createdAt: string;
  filesBackedUp: string[];
  totalBytes: number;
  sha256: string;
}

const BACKUP_TARGETS = [
  'server_posts.json',
  'server_comments.json',
  'server_likes.json',
  'server_stories.json',
  'server_users.json',
  'server_friends.json',
  'server_bans.json',
  'server_chats.json',
  'server_reports.json',
  'server_revenue.json',
  'server_ads.json',
  'server_game_scores.json',
  'server_user_prefs.json',
  'server_series.json',
  'server_series_autosave.json',
  'engagement.json',
];

export function runDataBackupSnapshot(dataDir: string, uploadsDir: string): BackupSnapshotMeta {
  const backupsRoot = path.join(dataDir, 'backups');
  if (!fs.existsSync(backupsRoot)) {
    fs.mkdirSync(backupsRoot, { recursive: true });
  }

  const backupId = `bkp_${new Date().toISOString().replace(/[:.]/g, '-')}`;
  const targetDir = path.join(backupsRoot, backupId);
  fs.mkdirSync(targetDir, { recursive: true });

  const hash = crypto.createHash('sha256');
  const filesBackedUp: string[] = [];
  let totalBytes = 0;

  for (const filename of BACKUP_TARGETS) {
    const src = path.join(dataDir, filename);
    if (fs.existsSync(src)) {
      try {
        const content = fs.readFileSync(src);
        fs.writeFileSync(path.join(targetDir, filename), content);
        hash.update(filename);
        hash.update(content);
        filesBackedUp.push(filename);
        totalBytes += content.length;
      } catch {
        // skip unreadable individual file
      }
    }
  }

  // Record uploads media inventory manifest for integrity audit
  try {
    const mediaFiles = fs.existsSync(uploadsDir) ? fs.readdirSync(uploadsDir) : [];
    const manifestJson = JSON.stringify({ count: mediaFiles.length, files: mediaFiles.slice(0, 5000) }, null, 2);
    fs.writeFileSync(path.join(targetDir, 'uploads_manifest.json'), manifestJson, 'utf-8');
    hash.update(manifestJson);
    filesBackedUp.push('uploads_manifest.json');
    totalBytes += Buffer.byteLength(manifestJson);
  } catch {
    // ignore uploads listing failure
  }

  const meta: BackupSnapshotMeta = {
    backupId,
    createdAt: new Date().toISOString(),
    filesBackedUp,
    totalBytes,
    sha256: hash.digest('hex'),
  };
  fs.writeFileSync(path.join(targetDir, 'manifest.json'), JSON.stringify(meta, null, 2), 'utf-8');

  // Keep latest 12 snapshots so storage remains bounded
  try {
    const dirs = fs
      .readdirSync(backupsRoot)
      .filter((d) => d.startsWith('bkp_'))
      .sort()
      .reverse();
    for (const stale of dirs.slice(12)) {
      fs.rmSync(path.join(backupsRoot, stale), { recursive: true, force: true });
    }
  } catch {
    // ignore pruning failure
  }

  return meta;
}

export function listBackups(dataDir: string): BackupSnapshotMeta[] {
  const backupsRoot = path.join(dataDir, 'backups');
  if (!fs.existsSync(backupsRoot)) return [];
  const results: BackupSnapshotMeta[] = [];
  for (const dirName of fs.readdirSync(backupsRoot)) {
    const manifestPath = path.join(backupsRoot, dirName, 'manifest.json');
    if (fs.existsSync(manifestPath)) {
      try {
        results.push(JSON.parse(fs.readFileSync(manifestPath, 'utf-8')));
      } catch {
        // ignore corrupt manifest
      }
    }
  }
  return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function restoreBackupSnapshot(
  dataDir: string,
  backupId: string
): { restoredFiles: string[] } {
  const safeId = path.basename(backupId);
  const sourceDir = path.join(dataDir, 'backups', safeId);
  if (!fs.existsSync(sourceDir)) {
    throw new Error('Sauvegarde introuvable.');
  }

  const restoredFiles: string[] = [];
  for (const filename of BACKUP_TARGETS) {
    const src = path.join(sourceDir, filename);
    if (fs.existsSync(src)) {
      const content = fs.readFileSync(src, 'utf-8');
      JSON.parse(content); // verify valid JSON before restoring
      fs.writeFileSync(path.join(dataDir, filename), content, 'utf-8');
      restoredFiles.push(filename);
    }
  }
  return { restoredFiles };
}

/**
 * Reads a JSON data file safely, automatically falling back to the most recent clean backup if corruption occurs.
 */
export function safeReadJsonWithRecovery<T>(dataDir: string, filename: string, fallback: T): T {
  const filePath = path.join(dataDir, filename);
  if (fs.existsSync(filePath)) {
    try {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
    } catch {
      console.warn(`[BackupRecovery] Detected corrupt ${filename}, attempting auto-recovery from backup...`);
      const backups = listBackups(dataDir);
      for (const b of backups) {
        const candidate = path.join(dataDir, 'backups', b.backupId, filename);
        if (fs.existsSync(candidate)) {
          try {
            const recovered = JSON.parse(fs.readFileSync(candidate, 'utf-8')) as T;
            fs.writeFileSync(filePath, JSON.stringify(recovered, null, 2), 'utf-8');
            console.log(`[BackupRecovery] Auto-restored ${filename} from ${b.backupId}`);
            return recovered;
          } catch {
            // keep searching older snapshot
          }
        }
      }
    }
  }
  return fallback;
}

export function getStorageStats(dataDir: string, uploadsDir: string) {
  let uploadsCount = 0;
  let uploadsBytes = 0;
  if (fs.existsSync(uploadsDir)) {
    for (const f of fs.readdirSync(uploadsDir)) {
      if (f === '_chunks') continue;
      try {
        const st = fs.statSync(path.join(uploadsDir, f));
        if (st.isFile()) {
          uploadsCount++;
          uploadsBytes += st.size;
        }
      } catch {
        // ignore
      }
    }
  }

  let diskFreeMb = 0;
  let diskTotalMb = 0;
  try {
    const statfs = (fs as any).statfsSync?.(dataDir);
    if (statfs) {
      diskFreeMb = Math.round((Number(statfs.bavail) * Number(statfs.bsize)) / 1048576);
      diskTotalMb = Math.round((Number(statfs.blocks) * Number(statfs.bsize)) / 1048576);
    }
  } catch {
    // ignore unsupported platform
  }

  const backups = listBackups(dataDir);
  return {
    uploadsCount,
    uploadsMb: Number((uploadsBytes / 1048576).toFixed(2)),
    backupCount: backups.length,
    latestBackupAt: backups[0]?.createdAt || null,
    diskFreeMb,
    diskTotalMb,
  };
}

let backupIntervalStarted = false;
export function startAutomatedBackupScheduler(dataDir: string, uploadsDir: string): void {
  if (backupIntervalStarted) return;
  backupIntervalStarted = true;
  // Initial clean backup 8 seconds after boot
  setTimeout(() => {
    try {
      runDataBackupSnapshot(dataDir, uploadsDir);
    } catch {
      // ignore initial backup error
    }
  }, 8000).unref();

  // Periodic backup every 10 minutes
  setInterval(() => {
    try {
      runDataBackupSnapshot(dataDir, uploadsDir);
    } catch {
      // ignore
    }
  }, 10 * 60 * 1000).unref();
}
