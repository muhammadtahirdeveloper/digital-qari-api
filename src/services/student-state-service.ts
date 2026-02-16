import { studentRepo } from "../db/repositories/student.repo.js";
import { NotFoundError } from "../utils/errors.js";
import type { StudentState, StudentStateUpdate } from "../types/api.types.js";
import type { StudentProfile, WeakArea, MistakePattern, PostSessionFeedback } from "../types/student.types.js";
import { childLogger } from "../utils/logger.js";

const log = childLogger("student-state");

export const studentStateService = {
  async getState(studentId: string): Promise<StudentState> {
    const state = await studentRepo.getState(studentId);
    if (!state) throw new NotFoundError("Student", studentId);

    return {
      ...state,
      weakAreas: JSON.parse(state.weakAreas) as WeakArea[],
      mistakePatterns: JSON.parse(state.mistakePatterns) as MistakePattern[],
    };
  },

  async getProfile(studentId: string): Promise<StudentProfile> {
    const student = await studentRepo.findById(studentId);
    if (!student) throw new NotFoundError("Student", studentId);

    return {
      id: student.id,
      name: student.user.name,
      age: student.age,
      currentPara: student.currentPara,
      currentAyah: student.currentAyah,
      totalAyahsCompleted: student.totalAyahsCompleted,
      weakAreas: JSON.parse(student.weakAreas) as WeakArea[],
      mistakePatterns: JSON.parse(student.mistakePatterns) as MistakePattern[],
      namazSection: student.namazSection,
      namazCompleted: student.namazCompleted,
      timezone: student.user.timezone,
    };
  },

  async updateState(studentId: string, update: StudentStateUpdate): Promise<void> {
    const student = await studentRepo.findById(studentId);
    if (!student) throw new NotFoundError("Student", studentId);

    await studentRepo.updateState(studentId, {
      currentPara: update.currentPara,
      currentAyah: update.currentAyah,
      weakAreas: update.weakAreas ? JSON.stringify(update.weakAreas) : undefined,
      namazSection: update.namazSection,
    });

    log.info({ studentId, update }, "Student state updated");
  },

  /**
   * Called after a session ends to advance student progress.
   */
  async applySessionResults(feedback: PostSessionFeedback): Promise<void> {
    const student = await studentRepo.findById(feedback.studentId);
    if (!student) throw new NotFoundError("Student", feedback.studentId);

    const currentWeakAreas: WeakArea[] = JSON.parse(student.weakAreas);
    const currentMistakePatterns: MistakePattern[] = JSON.parse(student.mistakePatterns);

    // Merge new mistakes into weak areas
    for (const mistake of feedback.mistakes) {
      const existing = currentWeakAreas.find((w) => w.letter === mistake.type);
      if (existing) {
        existing.frequency += 1;
        existing.lastSeen = new Date().toISOString();
      } else {
        currentWeakAreas.push({
          letter: mistake.type,
          frequency: 1,
          lastSeen: new Date().toISOString(),
        });
      }
    }

    // Cap weak areas to most recent 20
    currentWeakAreas.sort((a, b) => b.frequency - a.frequency);
    const trimmedWeakAreas = currentWeakAreas.slice(0, 20);

    await studentRepo.updateState(feedback.studentId, {
      currentPara: feedback.nextPara,
      currentAyah: feedback.nextAyah,
      totalAyahsCompleted: { increment: feedback.mistakes.length === 0 ? 1 : 0 } as unknown as number,
      weakAreas: JSON.stringify(trimmedWeakAreas),
      mistakePatterns: JSON.stringify(currentMistakePatterns),
    });

    log.info(
      { studentId: feedback.studentId, nextPara: feedback.nextPara, nextAyah: feedback.nextAyah },
      "Session results applied to student state"
    );
  },

  /**
   * Build a context summary string for injection into the agent prompt.
   */
  async buildContextSummary(studentId: string): Promise<string> {
    const profile = await this.getProfile(studentId);
    const weakStr =
      profile.weakAreas.length > 0
        ? profile.weakAreas.map((w) => `${w.letter} (${w.frequency}x)`).join(", ")
        : "none identified yet";

    return [
      `Student name: ${profile.name}`,
      `Age: ${profile.age ?? "unknown"}`,
      `Current position: Para ${profile.currentPara}, Ayah ${profile.currentAyah}`,
      `Total ayahs completed: ${profile.totalAyahsCompleted}`,
      `Known weak areas: ${weakStr}`,
      `Namaz progress: Section ${profile.namazSection}${profile.namazCompleted ? " (completed)" : ""}`,
    ].join("\n");
  },
};
