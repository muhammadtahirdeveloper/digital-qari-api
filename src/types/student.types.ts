export interface WeakArea {
  letter: string;
  frequency: number;
  lastSeen: string;
}

export interface MistakePattern {
  pattern: string;
  count: number;
  examples: string[];
}

export interface StudentProfile {
  id: string;
  name: string;
  age: number | null;
  currentPara: number;
  currentAyah: number;
  totalAyahsCompleted: number;
  weakAreas: WeakArea[];
  mistakePatterns: MistakePattern[];
  namazSection: number;
  namazCompleted: boolean;
  timezone: string;
}

export interface PostSessionFeedback {
  studentId: string;
  sessionId: string;
  completedRange: string;
  mistakes: Array<{ expected: string; received: string; type: string }>;
  strengths: string[];
  suggestions: string[];
  nextPara: number;
  nextAyah: number;
}
