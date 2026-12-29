import type { CircuitDocument } from '../circuits/types';

export interface ExperimentProgressRecord {
  expId: string;
  title: string;
  category: string;
  bestScore: number;
  lastScore: number;
  attempts: number;
  passed: boolean;
  lastAt: number;
}

export interface WrongQuestionRecord {
  id: string;
  sourceId: string;
  sourceTitle: string;
  topic: string;
  question: string;
  userChoice: string;
  correctAnswer: string;
  explanation: string;
  timestamp: number;
  resolved: boolean;
}

export interface ExamAttemptRecord {
  id: string;
  paperTitle: string;
  practicalKind: 'wiring' | 'fault' | 'tuning';
  practicalScore: number;
  theoryScore: number;
  totalScore: number;
  passed: boolean;
  durationSec: number;
  weakTopics: string[];
  timestamp: number;
}

export interface LearningHistoryEntry {
  id: string;
  kind: 'experiment' | 'exam' | 'challenge' | 'free_save';
  targetId: string;
  title: string;
  score?: number;
  detail: string;
  timestamp: number;
}

export interface SavedFreeCircuitSlot {
  id: string;
  name: string;
  savedAt: number;
  componentCount: number;
  wireCount: number;
  document: CircuitDocument;
}

export interface LearningProfileData {
  version: number;
  completedExperiments: Record<string, ExperimentProgressRecord>;
  wrongQuestions: WrongQuestionRecord[];
  weakTopics: Record<string, number>;
  examRecords: ExamAttemptRecord[];
  history: LearningHistoryEntry[];
  savedSlots: SavedFreeCircuitSlot[];
}

export interface LearningSummary {
  completedCount: number;
  totalExperiments: number;
  completionPct: number;
  averageScore: number;
  examCount: number;
  examPassRate: number;
  unresolvedWrongCount: number;
  topWeakTopics: { topic: string; count: number }[];
}

const STORAGE_KEY = 'autolab_v3_learning_profile_v1';

function createEmptyProfile(): LearningProfileData {
  return {
    version: 1,
    completedExperiments: {},
    wrongQuestions: [],
    weakTopics: {},
    examRecords: [],
    history: [],
    savedSlots: [],
  };
}

function safeStorageGet(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, value);
  } catch {
    /* ignore storage quota / private mode */
  }
}

/**
 * Persistent Local Learning Profile (Stage 6):
 * Tracks completed experiments, scores, wrong questions, weak knowledge points,
 * exam history, activity timeline, and Free Mode saved circuit slots.
 */
export class LearningProfileStore {
  private data: LearningProfileData;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly storageKey = STORAGE_KEY) {
    this.data = this.load();
  }

  private load(): LearningProfileData {
    const raw = safeStorageGet(this.storageKey);
    if (!raw) return createEmptyProfile();
    try {
      const parsed = JSON.parse(raw) as Partial<LearningProfileData>;
      return {
        version: 1,
        completedExperiments: parsed.completedExperiments ?? {},
        wrongQuestions: Array.isArray(parsed.wrongQuestions) ? parsed.wrongQuestions : [],
        weakTopics: parsed.weakTopics ?? {},
        examRecords: Array.isArray(parsed.examRecords) ? parsed.examRecords : [],
        history: Array.isArray(parsed.history) ? parsed.history : [],
        savedSlots: Array.isArray(parsed.savedSlots) ? parsed.savedSlots : [],
      };
    } catch {
      return createEmptyProfile();
    }
  }

  private persist(): void {
    safeStorageSet(this.storageKey, JSON.stringify(this.data));
    for (const cb of this.listeners) cb();
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public getData(): LearningProfileData {
    return this.data;
  }

  public recordExperimentGrade(
    expId: string,
    title: string,
    category: string,
    score: number,
    detail: string,
    weakTopicOnLow?: string
  ): void {
    const now = Date.now();
    const prev = this.data.completedExperiments[expId];
    const passed = score >= 60;
    this.data.completedExperiments[expId] = {
      expId,
      title,
      category,
      bestScore: prev ? Math.max(prev.bestScore, score) : score,
      lastScore: score,
      attempts: (prev?.attempts ?? 0) + 1,
      passed: Boolean(prev?.passed || passed),
      lastAt: now,
    };

    if (score < 70) {
      const topic = weakTopicOnLow || category;
      this.data.weakTopics[topic] = (this.data.weakTopics[topic] ?? 0) + 1;
    }

    this.pushHistory({
      id: `hist_${now}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'experiment',
      targetId: expId,
      title: `实训评分：${title}`,
      score,
      detail,
      timestamp: now,
    });
    this.persist();
  }

  public recordChallengeClear(chId: string, title: string, stars: number, detail: string): void {
    const now = Date.now();
    this.pushHistory({
      id: `hist_${now}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'challenge',
      targetId: chId,
      title: `工单通关：${title}`,
      score: Math.min(100, 60 + stars * 13),
      detail: `${stars}★ · ${detail}`,
      timestamp: now,
    });
    this.persist();
  }

  public recordExamAttempt(
    attempt: Omit<ExamAttemptRecord, 'id' | 'timestamp'>,
    wrongItems: Omit<WrongQuestionRecord, 'id' | 'timestamp' | 'resolved'>[]
  ): ExamAttemptRecord {
    const now = Date.now();
    const rec: ExamAttemptRecord = {
      ...attempt,
      id: `exam_${now}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: now,
    };
    this.data.examRecords.unshift(rec);
    if (this.data.examRecords.length > 40) this.data.examRecords.length = 40;

    for (const topic of attempt.weakTopics) {
      this.data.weakTopics[topic] = (this.data.weakTopics[topic] ?? 0) + 1;
    }

    for (const w of wrongItems) {
      this.data.wrongQuestions.unshift({
        ...w,
        id: `wq_${now}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: now,
        resolved: false,
      });
    }
    if (this.data.wrongQuestions.length > 80) this.data.wrongQuestions.length = 80;

    this.pushHistory({
      id: `hist_${now}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'exam',
      targetId: rec.id,
      title: `考核交卷：${attempt.paperTitle}`,
      score: attempt.totalScore,
      detail: `实操 ${attempt.practicalScore}/70 + 理论 ${attempt.theoryScore}/30（${attempt.passed ? '通过' : '未通过'}）`,
      timestamp: now,
    });
    this.persist();
    return rec;
  }

  public resolveWrongQuestion(id: string): void {
    const item = this.data.wrongQuestions.find((w) => w.id === id);
    if (!item) return;
    item.resolved = !item.resolved;
    this.persist();
  }

  public saveFreeCircuitSlot(name: string, doc: CircuitDocument): SavedFreeCircuitSlot {
    const now = Date.now();
    const clone = JSON.parse(JSON.stringify(doc)) as CircuitDocument;
    clone.name = name;
    const slot: SavedFreeCircuitSlot = {
      id: `slot_${now}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      savedAt: now,
      componentCount: clone.components.length,
      wireCount: clone.wires.length,
      document: clone,
    };
    this.data.savedSlots.unshift(slot);
    if (this.data.savedSlots.length > 16) this.data.savedSlots.length = 16;

    this.pushHistory({
      id: `hist_${now}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'free_save',
      targetId: slot.id,
      title: `保存自由电路：${name}`,
      detail: `${slot.componentCount} 个器件 · ${slot.wireCount} 条导线`,
      timestamp: now,
    });
    this.persist();
    return slot;
  }

  public deleteFreeCircuitSlot(id: string): void {
    this.data.savedSlots = this.data.savedSlots.filter((s) => s.id !== id);
    this.persist();
  }

  public getSummary(totalExperiments = 28): LearningSummary {
    const records = Object.values(this.data.completedExperiments);
    const passedExps = records.filter((r) => r.passed);
    const averageScore =
      records.length > 0
        ? Math.round(records.reduce((acc, r) => acc + r.bestScore, 0) / records.length)
        : 0;
    const examCount = this.data.examRecords.length;
    const examPassCount = this.data.examRecords.filter((e) => e.passed).length;
    const examPassRate = examCount > 0 ? Math.round((examPassCount / examCount) * 100) : 0;
    const unresolvedWrongCount = this.data.wrongQuestions.filter((w) => !w.resolved).length;

    const topWeakTopics = Object.entries(this.data.weakTopics)
      .map(([topic, count]) => ({ topic, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    return {
      completedCount: passedExps.length,
      totalExperiments,
      completionPct: Math.min(100, Math.round((passedExps.length / Math.max(1, totalExperiments)) * 100)),
      averageScore,
      examCount,
      examPassRate,
      unresolvedWrongCount,
      topWeakTopics,
    };
  }

  public exportJson(): string {
    return JSON.stringify(this.data, null, 2);
  }

  public resetAll(): void {
    this.data = createEmptyProfile();
    this.persist();
  }

  private pushHistory(entry: LearningHistoryEntry): void {
    this.data.history.unshift(entry);
    if (this.data.history.length > 100) this.data.history.length = 100;
  }
}

export const learningProfile = new LearningProfileStore();
