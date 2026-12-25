export type Page =
  | 'dashboard'
  | 'practice'
  | 'review'
  | 'vocab'
  | 'roleplay'
  | 'writing'
  | 'mistakes'
  | 'history'
  | 'interview'
  | 'settings';

export type NavigateOptions = {
  review?: boolean;
  historySessionId?: number;
  reviewTab?: 'mistakes' | 'history';
};

export type NavigateFn = (page: Page, options?: NavigateOptions) => void;

export type Settings = {
  userName: string;
  level: string;
  dailyGoal: number;
  model: string;
  autoSpeak: boolean;
  voiceRate: number;
  voiceName: string;
};

export type Status = {
  keyConfigured: boolean;
  model: string;
  version: string;
};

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

export type SessionSummary = {
  overview: string;
  ratings: { grammar: number; vocabulary: number; fluency: number };
  strengths: string[];
  improvements: string[];
  keyPhrases: { phrase: string; meaning: string }[];
  practicePlan: string[];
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

export type Scenario = {
  id: string;
  title: string;
  emoji: string;
  description: string;
  persona: string;
  situation: string;
  tag: string;
};

export type Dashboard = {
  streak: number;
  totalWords: number;
  dueWords: number;
  masteredWords: number;
  totalReviews: number;
  totalChatMessages: number;
  totalWritingChecks: number;
  sessionCount: number;
  mistakesOpen: number;
  today: {
    day: string;
    reviews: number;
    chatMessages: number;
    writingChecks: number;
    wordsAdded: number;
  };
  recentSessions: ChatSession[];
};

export type UsageMeter = { status?: string; percent?: number; resetsAt?: string };
export type Usage = {
  ok: boolean;
  error?: string;
  usage?: { rolling?: UsageMeter; weekly?: UsageMeter; monthly?: UsageMeter };
};

export type WritingResult = {
  kind: string;
  level: string;
  corrected: string;
  issues: {
    original: string;
    corrected: string;
    type: string;
    explanation: string;
  }[];
  polished: string;
  comments: string;
  scores: { grammar: number; vocabulary: number; naturalness: number };
  cefr: string;
};

export type WritingCheck = {
  id: number;
  kind: string;
  input: string;
  result: WritingResult | null;
  createdAt: string;
};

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
