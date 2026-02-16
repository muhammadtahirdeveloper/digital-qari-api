import { scheduleRepo } from "../db/repositories/schedule.repo.js";
import { studentRepo } from "../db/repositories/student.repo.js";
import { NotFoundError, ValidationError } from "../utils/errors.js";
import { getDayOfWeek, getCurrentTime, isWithinSlot, getDayName, parseTimeToday } from "../utils/time.js";
import type { TodaySchedule, WeeklySlot, CreateSlotRequest } from "../types/api.types.js";
import { childLogger } from "../utils/logger.js";

const log = childLogger("schedule");

// Buffer in minutes: allow joining class up to 5 minutes before start
const JOIN_BUFFER_MINUTES = 5;

export const scheduleService = {
  async getTodaySchedule(studentId: string): Promise<TodaySchedule> {
    const student = await studentRepo.findById(studentId);
    if (!student) throw new NotFoundError("Student", studentId);

    const timezone = student.user.timezone;
    const today = getDayOfWeek(timezone);
    const slot = await scheduleRepo.findByStudentAndDay(studentId, today);

    if (!slot) {
      return { hasClass: false, canJoin: false };
    }

    const currentTime = getCurrentTime(timezone);
    const withinSlot = isWithinSlot(slot.startTime, slot.endTime, timezone);

    // Allow joining 5 minutes early
    const [startH, startM] = slot.startTime.split(":").map(Number);
    const bufferMinutes = startH * 60 + startM - JOIN_BUFFER_MINUTES;
    const bufferTime = `${String(Math.floor(bufferMinutes / 60)).padStart(2, "0")}:${String(bufferMinutes % 60).padStart(2, "0")}`;
    const canJoin = currentTime >= bufferTime && currentTime <= slot.endTime;

    return {
      hasClass: true,
      slot: {
        id: slot.id,
        startTime: slot.startTime,
        endTime: slot.endTime,
        lessonType: slot.lessonType,
      },
      canJoin: withinSlot || canJoin,
    };
  },

  async getWeeklySchedule(studentId: string): Promise<WeeklySlot[]> {
    const student = await studentRepo.findById(studentId);
    if (!student) throw new NotFoundError("Student", studentId);

    const slots = await scheduleRepo.findByStudent(studentId);

    return slots.map((slot) => ({
      id: slot.id,
      dayOfWeek: slot.dayOfWeek,
      dayName: getDayName(slot.dayOfWeek),
      startTime: slot.startTime,
      endTime: slot.endTime,
      lessonType: slot.lessonType,
      isActive: slot.isActive,
    }));
  },

  async createSlot(data: CreateSlotRequest): Promise<{ id: string }> {
    const student = await studentRepo.findById(data.studentId);
    if (!student) throw new NotFoundError("Student", data.studentId);

    // Check for existing slot on same day
    const existing = await scheduleRepo.findByStudentAndDay(data.studentId, data.dayOfWeek);
    if (existing) {
      throw new ValidationError(`Student already has a class on ${getDayName(data.dayOfWeek)}`);
    }

    const slot = await scheduleRepo.create({
      studentId: data.studentId,
      dayOfWeek: data.dayOfWeek,
      startTime: data.startTime,
      endTime: data.endTime,
      lessonType: data.lessonType,
    });

    log.info({ studentId: data.studentId, day: data.dayOfWeek }, "Schedule slot created");
    return { id: slot.id };
  },

  async updateSlot(
    slotId: string,
    data: { startTime?: string; endTime?: string; lessonType?: string; isActive?: boolean }
  ): Promise<void> {
    await scheduleRepo.update(slotId, data);
    log.info({ slotId, data }, "Schedule slot updated");
  },

  /**
   * Resolve start/end Date objects for a slot in the student's timezone.
   */
  getSlotTimes(startTime: string, endTime: string, timezone: string) {
    return {
      start: parseTimeToday(startTime, timezone),
      end: parseTimeToday(endTime, timezone),
    };
  },
};
