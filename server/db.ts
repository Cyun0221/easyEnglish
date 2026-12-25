import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ROOT_DIR } from './env';
import { schedule, type ReviewRating } from './srs';

const dataDir = process.env.LINGO_DATA_DIR?.trim() || path.join(ROOT_DIR, 'data');
fs.mkdirSync(dataDir, { recursive: true });
export const db = new DatabaseSync(path.join(dataDir, 'lingo.db'));
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vocab (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  word TEXT NOT NULL COLLATE NOCASE UNIQUE,
  phonetic TEXT NOT NULL DEFAULT '',
  part_of_speech TEXT NOT NULL DEFAULT '',
  meaning TEXT NOT NULL DEFAULT '',
  example TEXT NOT NULL DEFAULT '',
  example_zh TEXT NOT NULL DEFAULT '',
  collocations TEXT NOT NULL DEFAULT '[]',
  topic TEXT NOT NULL DEFAULT '',
  level TEXT NOT NULL DEFAULT '',
  ease REAL NOT NULL DEFAULT 2.5,
  interval_days INTEGER NOT NULL DEFAULT 0,
  repetitions INTEGER NOT NULL DEFAULT 0,
  due_at TEXT NOT NULL,
  last_reviewed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scenario_id TEXT NOT NULL DEFAULT '',
  scenario_title TEXT NOT NULL DEFAULT '',
  emoji TEXT NOT NULL DEFAULT '💬',
  level TEXT NOT NULL DEFAULT 'B1',
  summary TEXT,
  created_at TEXT NOT NULL,
  finished_at TEXT
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  feedback TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id);

CREATE TABLE IF NOT EXISTS mistakes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  original TEXT NOT NULL,
  corrected TEXT NOT NULL,
  explanation TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  session_id INTEGER,
  resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS writing_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  input TEXT NOT NULL,
  result TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_activity (
  day TEXT PRIMARY KEY,
  reviews INTEGER NOT NULL DEFAULT 0,
  chat_messages INTEGER NOT NULL DEFAULT 0,
  writing_checks INTEGER NOT NULL DEFAULT 0,
  words_added INTEGER NOT NULL DEFAULT 0
);
`);

const nowIso = () => new Date().toISOString();

export function localDay(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/* ---------------- settings ---------------- */

export function getSetting(key: string, fallback = ''): string {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : fallback;
}

export function setSetting(key: string, value: string) {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(key, value);
}

export type PublicSettings = {
  userName: string;
  level: string;
  dailyGoal: number;
  model: string;
  autoSpeak: boolean;
  voiceRate: number;
  voiceName: string;
};

export function getPublicSettings(): PublicSettings {
  const defaultModel = process.env.LLM_MODEL?.trim() || 'deepseek-v4.1-flash';
  return {
    userName: getSetting('userName', ''),
    level: getSetting('level', 'B1'),
    dailyGoal: Number(getSetting('dailyGoal', '10')) || 10,
    model: getSetting('model', '') || defaultModel,
    autoSpeak: getSetting('autoSpeak', '1') === '1',
    voiceRate: Number(getSetting('voiceRate', '0.95')) || 0.95,
    voiceName: getSetting('voiceName', ''),
  };
}

export function updatePublicSettings(patch: Record<string, unknown>) {
  if (typeof patch.userName === 'string') {
    setSetting('userName', patch.userName.trim().slice(0, 40));
  }
  if (typeof patch.level === 'string' && ['A2', 'B1', 'B2', 'C1'].includes(patch.level)) {
    setSetting('level', patch.level);
  }
  if (patch.dailyGoal !== undefined) {
    const n = Number(patch.dailyGoal);
    if (Number.isFinite(n)) setSetting('dailyGoal', String(Math.min(50, Math.max(3, Math.round(n)))));
  }
  if (typeof patch.model === 'string' && /^[a-z0-9._-]{1,80}$/i.test(patch.model.trim())) {
    setSetting('model', patch.model.trim());
  }
  if (typeof patch.autoSpeak === 'boolean') {
    setSetting('autoSpeak', patch.autoSpeak ? '1' : '0');
  }
  if (patch.voiceRate !== undefined) {
    const n = Number(patch.voiceRate);
    if (Number.isFinite(n)) setSetting('voiceRate', String(Math.min(1.5, Math.max(0.5, n))));
  }
  if (typeof patch.voiceName === 'string') {
    setSetting('voiceName', patch.voiceName.slice(0, 200));
  }
  return getPublicSettings();
}

/* ---------------- activity & dashboard ---------------- */

export type ActivityField = 'reviews' | 'chat_messages' | 'writing_checks' | 'words_added';

export function bumpActivity(field: ActivityField, amount = 1) {
  if (amount <= 0) return;
  const day = localDay();
  db.prepare(
    `INSERT INTO daily_activity (day, ${field}) VALUES (?, ?)
     ON CONFLICT(day) DO UPDATE SET ${field} = ${field} + excluded.${field}`,
  ).run(day, amount);
}

function computeStreak(): number {
  const rows = db
    .prepare(
      'SELECT day FROM daily_activity WHERE reviews + chat_messages + writing_checks + words_added > 0 ORDER BY day DESC',
    )
    .all() as { day: string }[];
  const active = new Set(rows.map((r) => r.day));
  if (active.size === 0) return 0;
  const today = new Date();
  let cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!active.has(localDay(cursor))) {
    cursor = new Date(cursor.getTime() - 24 * 60 * 60 * 1000);
    if (!active.has(localDay(cursor))) return 0;
  }
  let streak = 0;
  while (active.has(localDay(cursor))) {
    streak += 1;
    cursor = new Date(cursor.getTime() - 24 * 60 * 60 * 1000);
  }
  return streak;
}

export function getDashboard() {
  const now = nowIso();
  const wordStats = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN due_at <= ? THEN 1 ELSE 0 END) AS due,
              SUM(CASE WHEN repetitions >= 3 AND interval_days >= 14 THEN 1 ELSE 0 END) AS mastered
       FROM vocab`,
    )
    .get(now) as { total: number; due: number | null; mastered: number | null };

  const totals = db
    .prepare(
      `SELECT COALESCE(SUM(reviews), 0) AS reviews,
              COALESCE(SUM(chat_messages), 0) AS chatMessages,
              COALESCE(SUM(writing_checks), 0) AS writingChecks
       FROM daily_activity`,
    )
    .get() as { reviews: number; chatMessages: number; writingChecks: number };

  const todayRow = db
    .prepare('SELECT * FROM daily_activity WHERE day = ?')
    .get(localDay()) as
    | { day: string; reviews: number; chat_messages: number; writing_checks: number; words_added: number }
    | undefined;

  const sessionCount = (db.prepare('SELECT COUNT(*) AS c FROM sessions').get() as { c: number }).c;
  const mistakesOpen = (
    db.prepare('SELECT COUNT(*) AS c FROM mistakes WHERE resolved = 0').get() as { c: number }
  ).c;

  const recentSessions = (
    db.prepare('SELECT * FROM sessions ORDER BY created_at DESC LIMIT 5').all() as SessionRow[]
  ).map(rowToSession);

  return {
    streak: computeStreak(),
    totalWords: wordStats.total,
    dueWords: wordStats.due ?? 0,
    masteredWords: wordStats.mastered ?? 0,
    totalReviews: totals.reviews,
    totalChatMessages: totals.chatMessages,
    totalWritingChecks: totals.writingChecks,
    sessionCount,
    mistakesOpen,
    today: {
      day: localDay(),
      reviews: todayRow?.reviews ?? 0,
      chatMessages: todayRow?.chat_messages ?? 0,
      writingChecks: todayRow?.writing_checks ?? 0,
      wordsAdded: todayRow?.words_added ?? 0,
    },
    recentSessions,
  };
}

/* ---------------- vocab ---------------- */

export type VocabWord = {
  id: number;
  word: string;
  phonetic: string;
  partOfSpeech: string;
  meaning: string;
  example: string;
  exampleZh: string;
  collocations: string[];
  topic: string;
  level: string;
  ease: number;
  intervalDays: number;
  repetitions: number;
  dueAt: string;
  lastReviewedAt: string | null;
  createdAt: string;
};

type VocabRow = {
  id: number;
  word: string;
  phonetic: string;
  part_of_speech: string;
  meaning: string;
  example: string;
  example_zh: string;
  collocations: string;
  topic: string;
  level: string;
  ease: number;
  interval_days: number;
  repetitions: number;
  due_at: string;
  last_reviewed_at: string | null;
  created_at: string;
};

function rowToVocab(row: VocabRow): VocabWord {
  let collocations: string[] = [];
  try {
    const parsed = JSON.parse(row.collocations);
    if (Array.isArray(parsed)) collocations = parsed.map(String);
  } catch {
    collocations = [];
  }
  return {
    id: row.id,
    word: row.word,
    phonetic: row.phonetic,
    partOfSpeech: row.part_of_speech,
    meaning: row.meaning,
    example: row.example,
    exampleZh: row.example_zh,
    collocations,
    topic: row.topic,
    level: row.level,
    ease: row.ease,
    intervalDays: row.interval_days,
    repetitions: row.repetitions,
    dueAt: row.due_at,
    lastReviewedAt: row.last_reviewed_at,
    createdAt: row.created_at,
  };
}

export function listVocab(opts: { dueOnly?: boolean; search?: string; limit?: number } = {}): VocabWord[] {
  const limit = Math.min(500, Math.max(1, opts.limit ?? 200));
  const params: (string | number)[] = [];
  let sql = 'SELECT * FROM vocab';
  const where: string[] = [];
  if (opts.dueOnly) {
    where.push('due_at <= ?');
    params.push(nowIso());
  }
  if (opts.search?.trim()) {
    where.push('(word LIKE ? OR meaning LIKE ?)');
    const q = `%${opts.search.trim()}%`;
    params.push(q, q);
  }
  if (where.length) sql += ` WHERE ${where.join(' AND ')}`;
  sql += opts.dueOnly ? ' ORDER BY due_at ASC LIMIT ?' : ' ORDER BY created_at DESC LIMIT ?';
  params.push(limit);
  const rows = db.prepare(sql).all(...params) as VocabRow[];
  return rows.map(rowToVocab);
}

export type NewVocab = {
  word: string;
  phonetic?: string;
  partOfSpeech?: string;
  meaning: string;
  example?: string;
  exampleZh?: string;
  collocations?: string[];
  topic?: string;
  level?: string;
};

export function insertVocabWords(words: NewVocab[]): { added: VocabWord[]; skipped: number } {
  const now = nowIso();
  const insert = db.prepare(
    `INSERT OR IGNORE INTO vocab
      (word, phonetic, part_of_speech, meaning, example, example_zh, collocations, topic, level, ease, interval_days, repetitions, due_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 2.5, 0, 0, ?, ?)`,
  );
  const added: VocabWord[] = [];
  let skipped = 0;
  for (const w of words) {
    const word = String(w.word ?? '').trim();
    const meaning = String(w.meaning ?? '').trim();
    if (!word || !meaning) {
      skipped += 1;
      continue;
    }
    const collocations = Array.isArray(w.collocations) ? w.collocations.map(String).slice(0, 6) : [];
    const res = insert.run(
      word,
      String(w.phonetic ?? '').slice(0, 80),
      String(w.partOfSpeech ?? '').slice(0, 40),
      meaning.slice(0, 300),
      String(w.example ?? '').slice(0, 500),
      String(w.exampleZh ?? '').slice(0, 500),
      JSON.stringify(collocations),
      String(w.topic ?? '').slice(0, 80),
      String(w.level ?? '').slice(0, 10),
      now,
      now,
    );
    if (Number(res.changes) > 0) {
      const id = Number(res.lastInsertRowid);
      const row = db.prepare('SELECT * FROM vocab WHERE id = ?').get(id) as VocabRow | undefined;
      if (row) added.push(rowToVocab(row));
    } else {
      skipped += 1;
    }
  }
  if (added.length) bumpActivity('words_added', added.length);
  return { added, skipped };
}

export function reviewVocab(id: number, rating: ReviewRating): VocabWord | null {
  const row = db.prepare('SELECT * FROM vocab WHERE id = ?').get(id) as VocabRow | undefined;
  if (!row) return null;
  const next = schedule(
    { ease: row.ease, interval_days: row.interval_days, repetitions: row.repetitions },
    rating,
  );
  const now = nowIso();
  db.prepare(
    `UPDATE vocab SET ease = ?, interval_days = ?, repetitions = ?, due_at = ?, last_reviewed_at = ? WHERE id = ?`,
  ).run(next.ease, next.interval_days, next.repetitions, next.due_at, now, id);
  bumpActivity('reviews', 1);
  const updated = db.prepare('SELECT * FROM vocab WHERE id = ?').get(id) as VocabRow;
  return rowToVocab(updated);
}

export function deleteVocab(id: number): boolean {
  const res = db.prepare('DELETE FROM vocab WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

/* ---------------- chat sessions ---------------- */

export type SessionRow = {
  id: number;
  scenario_id: string;
  scenario_title: string;
  emoji: string;
  level: string;
  summary: string | null;
  created_at: string;
  finished_at: string | null;
};

export type ChatSession = {
  id: number;
  scenarioId: string;
  scenarioTitle: string;
  emoji: string;
  level: string;
  summary: SessionSummary | null;
  createdAt: string;
  finishedAt: string | null;
};

export type SessionSummary = {
  overview: string;
  ratings: { grammar: number; vocabulary: number; fluency: number };
  strengths: string[];
  improvements: string[];
  keyPhrases: { phrase: string; meaning: string }[];
  practicePlan: string[];
};

function rowToSession(row: SessionRow): ChatSession {
  let summary: SessionSummary | null = null;
  if (row.summary) {
    try {
      summary = JSON.parse(row.summary) as SessionSummary;
    } catch {
      summary = null;
    }
  }
  return {
    id: row.id,
    scenarioId: row.scenario_id,
    scenarioTitle: row.scenario_title,
    emoji: row.emoji,
    level: row.level,
    summary,
    createdAt: row.created_at,
    finishedAt: row.finished_at,
  };
}

export function createSession(input: {
  scenarioId: string;
  scenarioTitle: string;
  emoji: string;
  level: string;
}): ChatSession {
  const res = db
    .prepare(
      'INSERT INTO sessions (scenario_id, scenario_title, emoji, level, created_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run(input.scenarioId, input.scenarioTitle, input.emoji, input.level, nowIso());
  const id = Number(res.lastInsertRowid);
  return getSession(id)!;
}

export function getSession(id: number): ChatSession | null {
  const row = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as SessionRow | undefined;
  return row ? rowToSession(row) : null;
}

export function listSessions(limit = 50): ChatSession[] {
  const rows = db.prepare('SELECT * FROM sessions ORDER BY created_at DESC LIMIT ?').all(limit) as SessionRow[];
  return rows.map(rowToSession);
}

export function reopenSession(id: number) {
  db.prepare('UPDATE sessions SET finished_at = NULL, summary = NULL WHERE id = ?').run(id);
}

export function saveSessionSummary(id: number, summary: SessionSummary) {
  db.prepare('UPDATE sessions SET summary = ?, finished_at = ? WHERE id = ?').run(
    JSON.stringify(summary),
    nowIso(),
    id,
  );
}

export function deleteSession(id: number) {
  db.prepare('DELETE FROM messages WHERE session_id = ?').run(id);
  db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
}

export type Feedback = {
  praise: string;
  corrections: { original: string; corrected: string; explanation: string }[];
  betterPhrases: { phrase: string; note: string }[];
  newWords: { word: string; meaning: string }[];
};

export type ChatMessage = {
  id: number;
  sessionId: number;
  role: 'user' | 'assistant';
  content: string;
  feedback: Feedback | null;
  createdAt: string;
};

type MessageRow = {
  id: number;
  session_id: number;
  role: string;
  content: string;
  feedback: string | null;
  created_at: string;
};

function rowToMessage(row: MessageRow): ChatMessage {
  let feedback: Feedback | null = null;
  if (row.feedback) {
    try {
      feedback = JSON.parse(row.feedback) as Feedback;
    } catch {
      feedback = null;
    }
  }
  return {
    id: row.id,
    sessionId: row.session_id,
    role: row.role === 'assistant' ? 'assistant' : 'user',
    content: row.content,
    feedback,
    createdAt: row.created_at,
  };
}

export function addMessage(input: {
  sessionId: number;
  role: 'user' | 'assistant';
  content: string;
  feedback?: Feedback | null;
}): ChatMessage {
  const res = db
    .prepare('INSERT INTO messages (session_id, role, content, feedback, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(
      input.sessionId,
      input.role,
      input.content,
      input.feedback ? JSON.stringify(input.feedback) : null,
      nowIso(),
    );
  const id = Number(res.lastInsertRowid);
  const row = db.prepare('SELECT * FROM messages WHERE id = ?').get(id) as MessageRow;
  return rowToMessage(row);
}

export function getMessages(sessionId: number): ChatMessage[] {
  const rows = db
    .prepare('SELECT * FROM messages WHERE session_id = ? ORDER BY id ASC')
    .all(sessionId) as MessageRow[];
  return rows.map(rowToMessage);
}

/* ---------------- mistakes ---------------- */

export function addMistake(input: {
  original: string;
  corrected: string;
  explanation?: string;
  source?: string;
  sessionId?: number | null;
}) {
  if (!input.original?.trim() || !input.corrected?.trim()) return;
  db.prepare(
    'INSERT INTO mistakes (original, corrected, explanation, source, session_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(
    input.original.trim().slice(0, 500),
    input.corrected.trim().slice(0, 500),
    (input.explanation ?? '').trim().slice(0, 800),
    input.source ?? '',
    input.sessionId ?? null,
    nowIso(),
  );
}

export type Mistake = {
  id: number;
  original: string;
  corrected: string;
  explanation: string;
  source: string;
  sessionId: number | null;
  resolved: boolean;
  createdAt: string;
};

export function listMistakes(includeResolved = true): Mistake[] {
  const sql = includeResolved
    ? 'SELECT * FROM mistakes ORDER BY created_at DESC LIMIT 300'
    : 'SELECT * FROM mistakes WHERE resolved = 0 ORDER BY created_at DESC LIMIT 300';
  const rows = db.prepare(sql).all() as {
    id: number;
    original: string;
    corrected: string;
    explanation: string;
    source: string;
    session_id: number | null;
    resolved: number;
    created_at: string;
  }[];
  return rows.map((r) => ({
    id: r.id,
    original: r.original,
    corrected: r.corrected,
    explanation: r.explanation,
    source: r.source,
    sessionId: r.session_id,
    resolved: r.resolved === 1,
    createdAt: r.created_at,
  }));
}

export function setMistakeResolved(id: number, resolved: boolean) {
  db.prepare('UPDATE mistakes SET resolved = ? WHERE id = ?').run(resolved ? 1 : 0, id);
}

export function deleteMistake(id: number) {
  db.prepare('DELETE FROM mistakes WHERE id = ?').run(id);
}

/* ---------------- writing checks ---------------- */

export function addWritingCheck(kind: string, input: string, result: unknown) {
  const res = db
    .prepare('INSERT INTO writing_checks (kind, input, result, created_at) VALUES (?, ?, ?, ?)')
    .run(kind, input, JSON.stringify(result), nowIso());
  return Number(res.lastInsertRowid);
}

export function listWritingChecks(limit = 20) {
  const rows = db
    .prepare('SELECT * FROM writing_checks ORDER BY created_at DESC LIMIT ?')
    .all(limit) as { id: number; kind: string; input: string; result: string; created_at: string }[];
  return rows.map((r) => {
    let result: unknown = null;
    try {
      result = JSON.parse(r.result);
    } catch {
      result = null;
    }
    return { id: r.id, kind: r.kind, input: r.input, result, createdAt: r.created_at };
  });
}
