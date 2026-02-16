import { scheduleRepo } from "../db/repositories/schedule.repo.js";
import { getDayOfWeek, getDayName } from "../utils/time.js";
import { childLogger } from "../utils/logger.js";

const log = childLogger("weekly-planner");

/**
 * Weekly lesson structure:
 * - 4 days/week: Quran recitation
 * - 1 day/week: Asaan Namaz / basic Islamic education
 *
 * The weekly planner determines today's lesson type
 * and manages the 4+1 rotation.
 */
export const weeklyPlanner = {
  /**
   * Determine today's lesson type for a student.
   */
  async getTodayLessonType(studentId: string, timezone: string): Promise<"quran" | "namaz" | null> {
    const today = getDayOfWeek(timezone);
    const slot = await scheduleRepo.findByStudentAndDay(studentId, today);

    if (!slot) {
      log.debug({ studentId, day: getDayName(today) }, "No class scheduled today");
      return null;
    }

    return slot.lessonType as "quran" | "namaz";
  },

  /**
   * Validate that the weekly schedule follows the 4+1 rule.
   * Returns warnings, does not enforce (allows flexibility).
   */
  async validateWeeklyBalance(studentId: string): Promise<{ valid: boolean; warnings: string[] }> {
    const slots = await scheduleRepo.findByStudent(studentId);
    const warnings: string[] = [];

    const quranDays = slots.filter((s) => s.lessonType === "quran").length;
    const namazDays = slots.filter((s) => s.lessonType === "namaz").length;

    if (quranDays === 0) {
      warnings.push("No Quran recitation days scheduled");
    }
    if (namazDays === 0) {
      warnings.push("No Namaz/Islamic education day scheduled — recommended: 1 day/week");
    }
    if (quranDays > 5) {
      warnings.push("More than 5 Quran days scheduled — consider adding a Namaz day");
    }
    if (namazDays > 2) {
      warnings.push("More than 2 Namaz days — recommended: 1 day/week");
    }

    return {
      valid: warnings.length === 0,
      warnings,
    };
  },

  /**
   * Suggest a default weekly schedule following the 4+1 pattern.
   */
  getDefaultSchedule(): Array<{ dayOfWeek: number; lessonType: "quran" | "namaz"; startTime: string; endTime: string }> {
    return [
      { dayOfWeek: 1, lessonType: "quran", startTime: "16:00", endTime: "16:30" },  // Monday
      { dayOfWeek: 2, lessonType: "quran", startTime: "16:00", endTime: "16:30" },  // Tuesday
      { dayOfWeek: 3, lessonType: "namaz", startTime: "16:00", endTime: "16:30" },  // Wednesday
      { dayOfWeek: 4, lessonType: "quran", startTime: "16:00", endTime: "16:30" },  // Thursday
      { dayOfWeek: 5, lessonType: "quran", startTime: "16:00", endTime: "16:30" },  // Friday
    ];
  },
};
