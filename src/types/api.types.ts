// ─── Auth ────────────────────────────────────────────

export interface RegisterRequest {
  email: string;
  password: string;
  name: string;
  role: "student" | "parent" | "admin";
  timezone?: string;
  age?: number;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  user: { id: string; email: string; name: string; role: string };
  token: string;
}

// ─── Student ─────────────────────────────────────────

export interface StudentState {
  currentPara: number;
  currentAyah: number;
  totalAyahsCompleted: number;
  weakAreas: Array<{ letter: string; frequency: number; lastSeen: string }>;
  mistakePatterns: Array<{ pattern: string; count: number; examples: string[] }>;
  namazSection: number;
  namazCompleted: boolean;
}

export interface StudentStateUpdate {
  currentPara?: number;
  currentAyah?: number;
  weakAreas?: Array<{ letter: string; frequency: number; lastSeen: string }>;
  namazSection?: number;
}

export interface SessionHistoryItem {
  id: string;
  lessonType: string;
  status: string;
  date: string;
  startPara: number | null;
  startAyah: number | null;
  endPara: number | null;
  endAyah: number | null;
  duration: number | null;
}

// ─── Schedule ────────────────────────────────────────

export interface TodaySchedule {
  hasClass: boolean;
  slot?: {
    id: string;
    startTime: string;
    endTime: string;
    lessonType: string;
  };
  canJoin: boolean;
}

export interface WeeklySlot {
  id: string;
  dayOfWeek: number;
  dayName: string;
  startTime: string;
  endTime: string;
  lessonType: string;
  isActive: boolean;
}

export interface CreateSlotRequest {
  studentId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  lessonType: "quran" | "namaz";
}

// ─── Session ─────────────────────────────────────────

export interface SessionStartRequest {
  studentId: string;
}

export interface SessionStartResponse {
  sessionId: string;
  lessonType: string;
  wsUrl: string;
  studentState: StudentState;
  timeSlot: {
    startTime: string;
    endTime: string;
    remainingSeconds: number;
  };
}

export interface SessionEndRequest {
  reason: "completed" | "time_up" | "manual" | "error";
}

export interface SessionSummary {
  completedRange: string;
  mistakesFound: string[];
  strengthsNoted: string[];
  suggestions: string[];
  nextStartPara: number;
  nextStartAyah: number;
  teacherFeedback: string;
}

// ─── Content ─────────────────────────────────────────

export interface QuranParaInfo {
  id: number;
  name: string;
  nameAr: string;
  totalAyahs: number;
}

export interface QuranAyahInfo {
  seqInPara: number;
  surahName: string;
  surahNum: number;
  ayahNum: number;
  textAr: string;
  textSimple: string;
}

export interface NamazSectionInfo {
  id: number;
  title: string;
  titleAr: string | null;
  orderIndex: number;
}

// ─── Report ──────────────────────────────────────────

export interface SessionReport {
  completedRange: string;
  mistakesFound: string[];
  strengthsNoted: string[];
  suggestions: string[];
  nextStartPara: number;
  nextStartAyah: number;
  teacherFeedback: string;
}

export interface DailyReport {
  totalSessions: number;
  activeStudents: number;
  sessions: Array<{
    studentName: string;
    lessonType: string;
    status: string;
    completedRange: string | null;
  }>;
}

// ─── Issue Report ────────────────────────────────────

export interface ReportIssueRequest {
  type: "mic" | "network" | "noise" | "other";
  details?: string;
}
