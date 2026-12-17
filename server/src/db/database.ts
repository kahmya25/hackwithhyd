import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dbPath = process.env.DB_PATH || path.join(process.cwd(), 'data', 'resolveiq.db');
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  initializeSchema(db);
  dbInstance = db;
  return db;
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      workspace TEXT NOT NULL DEFAULT 'Production — Core Platform',
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      error_logs TEXT NOT NULL DEFAULT '',
      affected_service TEXT NOT NULL,
      severity TEXT NOT NULL,
      status TEXT NOT NULL,
      assigned_engineer TEXT NOT NULL DEFAULT 'Unassigned',
      ai_status TEXT NOT NULL DEFAULT 'pending',
      confidence_score INTEGER NOT NULL DEFAULT 0,
      detected_symptoms TEXT NOT NULL DEFAULT '[]',
      ai_analysis TEXT NOT NULL DEFAULT '{}',
      suspected_root_causes TEXT NOT NULL DEFAULT '[]',
      recommended_solutions TEXT NOT NULL DEFAULT '[]',
      similar_incidents TEXT NOT NULL DEFAULT '[]',
      linked_runbook_ids TEXT NOT NULL DEFAULT '[]',
      root_cause TEXT NOT NULL DEFAULT '',
      resolution_summary TEXT NOT NULL DEFAULT '',
      resolution_steps_tried TEXT NOT NULL DEFAULT '[]',
      resolution_minutes INTEGER DEFAULT NULL,
      fix_successful INTEGER DEFAULT NULL,
      is_historical INTEGER NOT NULL DEFAULT 0,
      embedding TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      resolved_at TEXT DEFAULT NULL
    );

    CREATE TABLE IF NOT EXISTS timeline_events (
      id TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      actor TEXT NOT NULL,
      actor_type TEXT NOT NULL,
      event_type TEXT NOT NULL,
      title TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      metadata TEXT NOT NULL DEFAULT '{}',
      FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS runbooks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      service TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      steps TEXT NOT NULL DEFAULT '[]',
      linked_root_causes TEXT NOT NULL DEFAULT '[]',
      success_rate INTEGER NOT NULL DEFAULT 90,
      times_used INTEGER NOT NULL DEFAULT 0,
      avg_duration_mins INTEGER NOT NULL DEFAULT 15,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS post_mortems (
      id TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL,
      title TEXT NOT NULL,
      service TEXT NOT NULL,
      severity TEXT NOT NULL,
      author TEXT NOT NULL,
      summary TEXT NOT NULL,
      root_cause TEXT NOT NULL,
      what_worked TEXT NOT NULL DEFAULT '[]',
      what_failed TEXT NOT NULL DEFAULT '[]',
      action_items TEXT NOT NULL DEFAULT '[]',
      lessons_learned TEXT NOT NULL,
      committed_to_memory INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents(status);
    CREATE INDEX IF NOT EXISTS idx_incidents_service ON incidents(affected_service);
    CREATE INDEX IF NOT EXISTS idx_timeline_incident ON timeline_events(incident_id);
  `);
}
