// ─── Lesson Engine Types ─────────────────────────────

export type LessonDecision =
  | { action: "continue"; nextAyah: number; nextPara: number }
  | { action: "repeat"; ayah: number; para: number; reason: string }
  | { action: "partial_repeat"; ayah: number; para: number; portion: string; reason: string }
  | { action: "explain"; ayah: number; para: number; explanation: string };

export interface RecitationInput {
  recognizedText: string;
  expectedText: string;
  currentAyah: number;
  currentPara: number;
  studentId: string;
}

export interface MistakeRecord {
  ayah: number;
  para: number;
  expected: string;
  received: string;
  type: "pronunciation" | "omission" | "addition" | "order";
  timestamp: Date;
}

export interface LessonContext {
  sessionId: string;
  studentId: string;
  lessonType: "quran" | "namaz";
  currentPara: number;
  currentAyah: number;
  namazSection?: number;
  startTime: Date;
  endTime: Date;
  remainingSeconds: number;
  mistakesThisSession: MistakeRecord[];
  ayahsCompletedThisSession: number;
  studentWeakAreas: Array<{ letter: string; frequency: number }>;
  studentMistakePatterns: Array<{ pattern: string; count: number }>;
}

// ─── Time Control ────────────────────────────────────

export type TimePhase = "normal" | "warning" | "critical" | "overtime";

export interface TimeState {
  remainingSeconds: number;
  phase: TimePhase;
  startTime: Date;
  endTime: Date;
}
