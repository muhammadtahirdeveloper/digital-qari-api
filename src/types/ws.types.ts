// ─── Client → Server ─────────────────────────────────

export type ClientMessage =
  | { type: "AUDIO_CHUNK"; data: string } // base64 encoded audio
  | { type: "UI_EVENT"; event: UIEventType; payload: Record<string, unknown> }
  | { type: "CONTROL"; action: "PAUSE" | "RESUME" | "END" }
  | { type: "REPORT_ISSUE"; issueType: "mic" | "network" | "noise" };

export type UIEventType =
  | "PARA_CHANGED"
  | "AYAH_SELECTED"
  | "AYAH_HIGHLIGHTED"
  | "BOOK_SECTION_OPENED"
  | "LESSON_MODE_CHANGED";

// ─── Server → Client ─────────────────────────────────

export type ServerMessage =
  | { type: "SESSION_READY"; sessionId: string; lessonType: string }
  | { type: "TEACHER_AUDIO"; data: string } // base64 encoded audio
  | { type: "TEACHER_TEXT"; text: string; isFinal: boolean }
  | { type: "UI_COMMAND"; command: UICommandType; payload: Record<string, unknown> }
  | { type: "LESSON_STATE"; currentPara: number; currentAyah: number; phase: LessonPhase }
  | { type: "TIME_WARNING"; remainingSeconds: number; message: string }
  | { type: "SESSION_END"; reason: string; summary: Record<string, unknown> }
  | { type: "ERROR"; code: string; message: string; recoverable: boolean }
  | { type: "SPEAKING_STATE"; speaking: boolean }
  | { type: "SILENCE_DETECTED"; durationMs: number };

export type UICommandType =
  | "HIGHLIGHT_AYAH"
  | "NAVIGATE_PARA"
  | "SHOW_POPUP"
  | "CLEAR_HIGHLIGHT"
  | "SHOW_ENCOURAGEMENT";

export type LessonPhase =
  | "greeting"
  | "recitation"
  | "listening"
  | "correction"
  | "encouragement"
  | "review"
  | "closing";

// ─── Session Context ─────────────────────────────────

export interface ActiveSession {
  sessionId: string;
  studentId: string;
  lessonType: "quran" | "namaz";
  startTime: Date;
  endTime: Date;
  currentPara: number;
  currentAyah: number;
  namazSection?: number;
  phase: LessonPhase;
  isPaused: boolean;
  mistakeCount: number;
  ayahsCompleted: number;
}
