import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { ROOT_DIR, setEnvKey } from './env';
import { basicAuth, requireAuthConfig } from './auth';
import { synthesizeSpeech } from './tts';
import {
  addMessage,
  addMistake,
  addWritingCheck,
  bumpActivity,
  createSession,
  deleteMistake,
  deleteSession,
  deleteVocab,
  getDashboard,
  getMessages,
  getPublicSettings,
  getSession,
  insertVocabWords,
  listMistakes,
  listSessions,
  listVocab,
  listWritingChecks,
  reopenSession,
  reviewVocab,
  saveSessionSummary,
  setMistakeResolved,
  updatePublicSettings,
  type Feedback,
  type SessionSummary,
} from './db';
import {
  completeJson,
  fetchGoUsage,
  getLlmConfig,
  HttpError,
  isKeyConfigured,
  type LlmMessage,
} from './llm';
import { getScenario, SCENARIOS, type Scenario } from './scenarios';

requireAuthConfig();

const app = express();
app.disable('x-powered-by');
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});
app.use(basicAuth());
app.use(express.json({ limit: '2mb' }));

/* ---------------- helpers ---------------- */

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : fallback;
}

function strArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => str(x)).map((s) => s.trim()).filter(Boolean);
}

function clampScore(v: unknown, fallback = 3): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(5, Math.max(1, Math.round(n)));
}

function normalizeFeedback(raw: unknown): Feedback {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const corrections = Array.isArray(r.corrections)
    ? r.corrections
        .map((c) => {
          const item = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
          return {
            original: str(item.original).trim(),
            corrected: str(item.corrected).trim(),
            explanation: str(item.explanation).trim(),
          };
        })
        .filter((c) => c.original && c.corrected)
        .slice(0, 6)
    : [];
  const betterPhrases = Array.isArray(r.betterPhrases)
    ? r.betterPhrases
        .map((p) => {
          const item = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
          return { phrase: str(item.phrase).trim(), note: str(item.note).trim() };
        })
        .filter((p) => p.phrase)
        .slice(0, 4)
    : [];
  const newWords = Array.isArray(r.newWords)
    ? r.newWords
        .map((w) => {
          const item = (w && typeof w === 'object' ? w : {}) as Record<string, unknown>;
          return { word: str(item.word).trim(), meaning: str(item.meaning).trim() };
        })
        .filter((w) => w.word)
        .slice(0, 4)
    : [];
  return {
    praise: str(r.praise).trim(),
    corrections,
    betterPhrases,
    newWords,
  };
}

function normalizeSummary(raw: unknown): SessionSummary {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const ratings = (r.ratings && typeof r.ratings === 'object' ? r.ratings : {}) as Record<string, unknown>;
  const keyPhrases = Array.isArray(r.keyPhrases)
    ? r.keyPhrases
        .map((p) => {
          const item = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
          return { phrase: str(item.phrase).trim(), meaning: str(item.meaning).trim() };
        })
        .filter((p) => p.phrase)
        .slice(0, 8)
    : [];
  return {
    overview: str(r.overview).trim() || '本次练习完成啦，继续保持！',
    ratings: {
      grammar: clampScore(ratings.grammar),
      vocabulary: clampScore(ratings.vocabulary),
      fluency: clampScore(ratings.fluency),
    },
    strengths: strArray(r.strengths).slice(0, 5),
    improvements: strArray(r.improvements).slice(0, 5),
    keyPhrases,
    practicePlan: strArray(r.practicePlan).slice(0, 5),
  };
}

function normalizeWriting(raw: unknown, kind: string, level: string) {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const issues = Array.isArray(r.issues)
    ? r.issues
        .map((i) => {
          const item = (i && typeof i === 'object' ? i : {}) as Record<string, unknown>;
          return {
            original: str(item.original).trim(),
            corrected: str(item.corrected).trim(),
            type: str(item.type, 'grammar').trim(),
            explanation: str(item.explanation).trim(),
          };
        })
        .filter((i) => i.original || i.corrected)
        .slice(0, 12)
    : [];
  const scores = (r.scores && typeof r.scores === 'object' ? r.scores : {}) as Record<string, unknown>;
  return {
    kind,
    level,
    corrected: str(r.corrected).trim(),
    issues,
    polished: str(r.polished).trim(),
    comments: str(r.comments).trim(),
    scores: {
      grammar: clampScore(scores.grammar),
      vocabulary: clampScore(scores.vocabulary),
      naturalness: clampScore(scores.naturalness),
    },
    cefr: str(r.cefr).trim(),
  };
}

function currentStatus() {
  const cfg = getLlmConfig();
  return {
    keyConfigured: isKeyConfigured(),
    model: cfg.model,
    version: '0.1.0',
  };
}

/* ---------------- status & settings ---------------- */

app.get('/api/status', (_req, res) => {
  res.json(currentStatus());
});

app.get('/api/settings', (_req, res) => {
  res.json({ settings: getPublicSettings(), status: currentStatus() });
});

app.put('/api/settings', (req, res) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const settings = updatePublicSettings(body);
  res.json({ settings, status: currentStatus() });
});

app.post('/api/settings/key', (req, res) => {
  const raw = str((req.body as Record<string, unknown>)?.apiKey).trim();
  const apiKey = raw.replace(/^Bearer\s+/i, '').trim();
  if (!apiKey || /[\r\n]/.test(apiKey) || apiKey.length < 8) {
    throw new HttpError(400, '请输入有效的 API Key。');
  }
  try {
    setEnvKey('OPENCODE_API_KEY', apiKey);
  } catch {
    throw new HttpError(
      503,
      '当前公网部署的 API Key 由服务器环境变量管理，请在服务器 /etc/lingo-loop.env 中设置 OPENCODE_API_KEY 后重启 lingo-loop 服务。',
    );
  }
  res.json({ status: currentStatus() });
});

app.get('/api/usage', async (_req, res) => {
  res.json(await fetchGoUsage());
});

app.post('/api/tts', async (req, res) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const text = str(body.text).replace(/\s+/g, ' ').trim();
  if (!text) throw new HttpError(400, '没有可朗读的内容。');
  if (text.length > 3000) throw new HttpError(400, '朗读文本太长了（最多 3000 字符）。');
  const audio = await synthesizeSpeech(text, str(body.voiceName));
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.type('audio/mpeg').send(audio);
});

/* ---------------- dashboard ---------------- */

app.get('/api/dashboard', (_req, res) => {
  res.json(getDashboard());
});

/* ---------------- vocabulary ---------------- */

app.get('/api/vocab', (req, res) => {
  const dueOnly = req.query.due === '1' || req.query.due === 'true';
  const search = typeof req.query.search === 'string' ? req.query.search : '';
  res.json({ words: listVocab({ dueOnly, search }) });
});

app.post('/api/vocab/generate', async (req, res) => {
  if (!isKeyConfigured()) {
    throw new HttpError(503, '还没有配置 OpenCode API Key，请到「设置」里填写。');
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const level = ['A2', 'B1', 'B2', 'C1'].includes(str(body.level))
    ? str(body.level)
    : getPublicSettings().level;
  const topic = str(body.topic).trim().slice(0, 80) || 'daily life';
  const count = Math.min(20, Math.max(3, Math.round(Number(body.count) || 8)));

  const existing = listVocab({ limit: 120 }).map((w) => w.word);
  const systemPrompt = `You are an expert English vocabulary tutor for Chinese learners.
Create ${count} useful, practical English vocabulary items for a ${level} learner on the topic "${topic}".
Prefer words and phrases learners can actually use in conversation; avoid duplicates and obscure words.
${existing.length ? `Already in the learner's deck (avoid repeating these): ${existing.slice(0, 80).join(', ')}` : ''}

Return ONLY a valid JSON object in exactly this shape:
{"words":[{"word":"...","phonetic":"/.../","partOfSpeech":"noun / verb / adjective / phrase","meaning":"简体中文释义","example":"a natural English example sentence","exampleZh":"中文翻译","collocations":["common collocation","another one"],"topic":"${topic}","level":"${level}"}]}`;

  const result = await completeJson<{ words?: unknown[] }>(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `Generate ${count} vocabulary items about "${topic}" for a ${level} learner now.` },
    ],
    { sessionId: 'vocab', temperature: 0.8 },
  );

  const rawWords = Array.isArray(result.words) ? result.words : [];
  const normalized = rawWords.map((w) => {
    const item = (w && typeof w === 'object' ? w : {}) as Record<string, unknown>;
    return {
      word: str(item.word).trim(),
      phonetic: str(item.phonetic).trim(),
      partOfSpeech: str(item.partOfSpeech).trim(),
      meaning: str(item.meaning).trim(),
      example: str(item.example).trim(),
      exampleZh: str(item.exampleZh).trim(),
      collocations: strArray(item.collocations).slice(0, 6),
      topic,
      level,
    };
  });
  const { added, skipped } = insertVocabWords(normalized);
  res.json({ added, skipped, words: added });
});

app.post('/api/vocab/:id/review', (req, res) => {
  const id = Number(req.params.id);
  const rating = str((req.body as Record<string, unknown>)?.rating);
  if (!['again', 'hard', 'good', 'easy'].includes(rating)) {
    throw new HttpError(400, '无效的评分。');
  }
  const word = reviewVocab(id, rating as 'again' | 'hard' | 'good' | 'easy');
  if (!word) throw new HttpError(404, '单词不存在。');
  res.json({ word });
});

app.delete('/api/vocab/:id', (req, res) => {
  const ok = deleteVocab(Number(req.params.id));
  if (!ok) throw new HttpError(404, '单词不存在。');
  res.json({ ok: true });
});

/* ---------------- scenarios & chat ---------------- */

app.get('/api/scenarios', (_req, res) => {
  res.json({ scenarios: SCENARIOS });
});

function buildChatSystemPrompt(scenario: Scenario, level: string): string {
  return `You are ${scenario.persona}.
Scenario: ${scenario.situation}
You are having a natural English conversation with a Chinese learner whose CEFR level is about ${level}.

Conversation rules:
- Stay in character at all times.
- Reply in natural, conversational English. Keep "reply" to 1-3 sentences and usually end with a friendly question or prompt so the learner keeps talking.
- Match your vocabulary and sentence length to a ${level} learner, but don't sound robotic.
- Never switch to Chinese inside "reply".

Feedback rules (analyze ONLY the learner's latest message):
- praise: one short, warm sentence in Simplified Chinese pointing out something good, or gentle encouragement if the message is very short.
- corrections: list real grammar, tense, word-choice, spelling, or unnatural-usage problems. Put the exact problematic snippet in "original" and the fixed version in "corrected", with a brief explanation in Simplified Chinese. If there are no real mistakes, return an empty array. Never invent mistakes.
- betterPhrases: 1-2 more natural or native-sounding ways to express what the learner meant. Add a short Simplified Chinese note.
- newWords: 0-2 useful English words or phrases connected to the conversation, with a concise Simplified Chinese meaning.

Always return ONLY one valid JSON object in exactly this shape:
{"reply":"...","feedback":{"praise":"...","corrections":[{"original":"...","corrected":"...","explanation":"..."}],"betterPhrases":[{"phrase":"...","note":"..."}],"newWords":[{"word":"...","meaning":"..."}]}}`;
}

app.post('/api/chat/start', async (req, res) => {
  if (!isKeyConfigured()) {
    throw new HttpError(503, '还没有配置 OpenCode API Key，请到「设置」里填写。');
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const scenarioId = str(body.scenarioId, 'cafe');
  let scenario = getScenario(scenarioId);
  if (!scenario) throw new HttpError(400, '未知的场景。');

  if (scenarioId === 'custom') {
    const custom = str(body.customScenario).trim().slice(0, 600);
    if (!custom) throw new HttpError(400, '请先描述你的自定义场景。');
    scenario = {
      id: 'custom',
      title: str(body.customTitle).trim().slice(0, 30) || '自定义场景',
      emoji: '✨',
      description: custom,
      persona: 'a friendly, curious native English speaker who slips naturally into the right role',
      situation: `Role-play this scenario described by the learner: ${custom}`,
      tag: '自由',
    };
  }

  const level = ['A2', 'B1', 'B2', 'C1'].includes(str(body.level))
    ? str(body.level)
    : getPublicSettings().level;

  const session = createSession({
    scenarioId: scenario.id,
    scenarioTitle: scenario.title,
    emoji: scenario.emoji,
    level,
  });

  try {
    const opening = await completeJson<{ reply?: string }>(
      [
        { role: 'system', content: buildChatSystemPrompt(scenario, level) },
        {
          role: 'user',
          content:
            '[Start the conversation now, in character, before the learner says anything. Do not wait for the learner. Return the JSON object; feedback can be empty.]',
        },
      ],
      { sessionId: String(session.id), temperature: 0.8 },
    );
    const reply = str(opening.reply).trim();
    if (!reply) throw new HttpError(502, '模型没有返回开场白，请重试。');
    addMessage({ sessionId: session.id, role: 'assistant', content: reply });
    res.json({ session, messages: getMessages(session.id) });
  } catch (err) {
    deleteSession(session.id);
    throw err;
  }
});

app.get('/api/sessions', (_req, res) => {
  res.json({ sessions: listSessions() });
});

app.get('/api/sessions/:id', (req, res) => {
  const id = Number(req.params.id);
  const session = getSession(id);
  if (!session) throw new HttpError(404, '会话不存在。');
  res.json({ session, messages: getMessages(id) });
});

app.delete('/api/sessions/:id', (req, res) => {
  deleteSession(Number(req.params.id));
  res.json({ ok: true });
});

app.post('/api/chat/:id/message', async (req, res) => {
  if (!isKeyConfigured()) {
    throw new HttpError(503, '还没有配置 OpenCode API Key，请到「设置」里填写。');
  }
  const id = Number(req.params.id);
  let session = getSession(id);
  if (!session) throw new HttpError(404, '会话不存在。');
  const text = str((req.body as Record<string, unknown>)?.text).trim();
  if (!text) throw new HttpError(400, '说点什么吧。');
  if (text.length > 3000) throw new HttpError(400, '单条消息太长了（最多 3000 字符）。');

  const baseScenario = getScenario(session.scenarioId) ?? {
    id: session.scenarioId,
    title: session.scenarioTitle,
    emoji: session.emoji,
    description: '',
    persona: 'a friendly native English speaker',
    situation: `A casual conversation about ${session.scenarioTitle}.`,
    tag: '',
  };

  const existing = getMessages(session.id);
  const history: LlmMessage[] = existing.slice(-18).map((m) => ({
    role: m.role,
    content: m.content,
  }));
  history.push({ role: 'user', content: text });

  const messages: LlmMessage[] = [
    { role: 'system', content: buildChatSystemPrompt(baseScenario, session.level) },
    ...history,
  ];

  const raw = await completeJson<{ reply?: unknown; feedback?: unknown }>(messages, {
    sessionId: String(session.id),
    temperature: 0.75,
  });
  const reply = str(raw.reply).trim();
  if (!reply) throw new HttpError(502, '模型没有返回回复，请重试。');
  const feedback = normalizeFeedback(raw.feedback);

  if (session.finishedAt) {
    reopenSession(session.id);
    session = getSession(session.id)!;
  }

  const userMessage = addMessage({ sessionId: session.id, role: 'user', content: text });
  const assistantMessage = addMessage({
    sessionId: session.id,
    role: 'assistant',
    content: reply,
    feedback,
  });

  for (const c of feedback.corrections) {
    if (c.original.toLowerCase() !== c.corrected.toLowerCase()) {
      addMistake({
        original: c.original,
        corrected: c.corrected,
        explanation: c.explanation,
        source: `口语 · ${session.scenarioTitle}`,
        sessionId: session.id,
      });
    }
  }
  bumpActivity('chat_messages', 1);

  res.json({ userMessage, assistantMessage });
});

app.post('/api/chat/:id/finish', async (req, res) => {
  if (!isKeyConfigured()) {
    throw new HttpError(503, '还没有配置 OpenCode API Key，请到「设置」里填写。');
  }
  const id = Number(req.params.id);
  const session = getSession(id);
  if (!session) throw new HttpError(404, '会话不存在。');
  const messages = getMessages(id);
  if (messages.length < 2) throw new HttpError(400, '至少先聊两句再结束复盘吧。');

  const transcript = messages
    .map((m) => `${m.role === 'assistant' ? 'Coach' : 'Learner'}: ${m.content}`)
    .join('\n');

  const systemPrompt = `You are an encouraging, specific English speaking coach reviewing a role-play practice session with a Chinese learner (CEFR ${session.level}).
Scenario: ${session.scenarioTitle} — ${session.scenarioId}
Transcript:
${transcript.slice(-12000)}

Evaluate the LEARNER's performance fairly and specifically. Base everything on the transcript. Return ONLY a valid JSON object in exactly this shape:
{"overview":"2-4 sentences in Simplified Chinese summarizing the session","ratings":{"grammar":1,"vocabulary":1,"fluency":1},"strengths":["specific strength in Simplified Chinese"],"improvements":["specific improvement area in Simplified Chinese"],"keyPhrases":[{"phrase":"useful English phrase from or for this scenario","meaning":"中文意思"}],"practicePlan":["concrete, actionable practice suggestion in Simplified Chinese"]}
Ratings are integers from 1 to 5. Give 2-4 strengths, 2-4 improvements, 3-6 key phrases, and 2-4 practice plan items.`;

  const raw = await completeJson<Record<string, unknown>>(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: 'Review this practice session and return the JSON now.' },
    ],
    { sessionId: String(session.id), temperature: 0.4 },
  );
  const summary = normalizeSummary(raw);
  saveSessionSummary(session.id, summary);
  res.json({ summary, session: getSession(id) });
});

/* ---------------- writing ---------------- */

app.post('/api/writing/check', async (req, res) => {
  if (!isKeyConfigured()) {
    throw new HttpError(503, '还没有配置 OpenCode API Key，请到「设置」里填写。');
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const kind = ['correct', 'translate', 'polish'].includes(str(body.kind)) ? str(body.kind) : 'correct';
  const text = str(body.text).trim();
  if (!text) throw new HttpError(400, '请先输入一些内容。');
  if (text.length > 5000) throw new HttpError(400, '文本太长了（最多 5000 字符）。');
  const level = ['A2', 'B1', 'B2', 'C1'].includes(str(body.level))
    ? str(body.level)
    : getPublicSettings().level;

  const kindDesc =
    kind === 'correct'
      ? 'Correct the learner\'s English text. Fix grammar, spelling, punctuation, word choice, and unnatural phrasing while keeping their original meaning and tone.'
      : kind === 'translate'
        ? 'Translate the learner\'s Chinese text into natural, idiomatic English that fits a ' + level + ' learner.'
        : 'Polish and upgrade the learner\'s English text so it sounds more natural, fluent, and expressive, without changing the meaning.';

  const systemPrompt = `You are an experienced English writing coach for Chinese learners. Learner CEFR level: ${level}.
Task: ${kindDesc}

Rules:
- "corrected" is the main corrected / translated / polished version.
- "issues" lists specific problems or improvements. For each: quote the relevant original snippet in "original", give the improved snippet in "corrected", choose "type" from grammar | vocabulary | spelling | punctuation | style | translation, and explain in Simplified Chinese.
- "polished" is an upgraded, more native-sounding version (for translate, a second more idiomatic alternative if useful).
- "comments" is a short overall comment in Simplified Chinese.
- scores are integers 1-5; "cefr" is the estimated CEFR level of the learner's original text (e.g. A2, B1, B2).

Return ONLY a valid JSON object in exactly this shape:
{"corrected":"...","issues":[{"original":"...","corrected":"...","type":"grammar","explanation":"..."}],"polished":"...","comments":"...","scores":{"grammar":1,"vocabulary":1,"naturalness":1},"cefr":"B1"}`;

  const raw = await completeJson<Record<string, unknown>>(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `Please process this text:\n\n${text}` },
    ],
    { sessionId: 'writing', temperature: 0.4 },
  );
  const result = normalizeWriting(raw, kind, level);
  addWritingCheck(kind, text, result);
  for (const issue of result.issues) {
    if (issue.original && issue.corrected && issue.original.toLowerCase() !== issue.corrected.toLowerCase()) {
      addMistake({
        original: issue.original,
        corrected: issue.corrected,
        explanation: issue.explanation,
        source: kind === 'translate' ? '翻译' : kind === 'polish' ? '润色' : '写作批改',
      });
    }
  }
  bumpActivity('writing_checks', 1);
  res.json({ result });
});

app.get('/api/writing/history', (_req, res) => {
  res.json({ checks: listWritingChecks(20) });
});

/* ---------------- mistakes ---------------- */

app.get('/api/mistakes', (req, res) => {
  const all = req.query.all === '1' || req.query.all === 'true';
  res.json({ mistakes: listMistakes(all) });
});

app.post('/api/mistakes/:id/resolve', (req, res) => {
  const resolved = Boolean((req.body as Record<string, unknown>)?.resolved);
  setMistakeResolved(Number(req.params.id), resolved);
  res.json({ ok: true });
});

app.delete('/api/mistakes/:id', (req, res) => {
  deleteMistake(Number(req.params.id));
  res.json({ ok: true });
});

/* ---------------- static frontend ---------------- */

const distDir = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res
      .status(200)
      .type('text/plain')
      .send('LingoLoop API is running. Run "npm run build" first, or use "npm run dev" and open http://localhost:5173');
  });
}

app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  console.error('[server error]', err);
  const msg = err instanceof Error ? err.message : '未知错误';
  res.status(500).json({ error: `服务器出错：${msg}` });
});

const port = Number(process.env.PORT) || 8787;
const host = process.env.HOST?.trim() || '127.0.0.1';
app.listen(port, host, () => {
  console.log(`LingoLoop server running at http://${host}:${port}`);
});
