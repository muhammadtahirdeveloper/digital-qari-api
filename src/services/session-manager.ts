import { sessionRepo } from "../db/repositories/session.repo.js";
import { studentRepo } from "../db/repositories/student.repo.js";
import { scheduleService } from "./schedule-service.js";
import { weeklyPlanner } from "./weekly-planner.js";
import { studentStateService } from "./student-state-service.js";
import { NotFoundError, ValidationError, ConflictError } from "../utils/errors.js";
import type { SessionStartResponse, SessionSummary } from "../types/api.types.js";
import type { ActiveSession } from "../types/ws.types.js";
import { getRemainingSeconds } from "../utils/time.js";
import { childLogger } from "../utils/logger.js";
import { config } from "../config.js";

const log = childLogger("session-manager");

// In-memory store for active sessions
const activeSessions = new Map<string, ActiveSession>();

export const sessionManager = {
  /**
   * Start a new teaching session.
   */
  async startSession(studentId: string): Promise<SessionStartResponse> {
    const student = await studentRepo.findById(studentId);
    if (!student) throw new NotFoundError("Student", studentId);

    // Check for existing active session
    const existing = await sessionRepo.findActiveByStudent(studentId);
    if (existing) {
      throw new ConflictError("Student already has an active session");
    }

    // Get today's schedule
    const timezone = student.user.timezone;
    const todaySchedule = await scheduleService.getTodaySchedule(studentId);
    if (!todaySchedule.hasClass || !todaySchedule.slot) {
      throw new ValidationError("No class scheduled for today");
    }

    const lessonType = todaySchedule.slot.lessonType as "quran" | "namaz";
    const slotTimes = scheduleService.getSlotTimes(
      todaySchedule.slot.startTime,
      todaySchedule.slot.endTime,
      timezone
    );

    // Create session in DB
    const session = await sessionRepo.create({
      studentId,
      lessonType,
      scheduledStart: slotTimes.start,
      scheduledEnd: slotTimes.end,
      startPara: lessonType === "quran" ? student.currentPara : undefined,
      startAyah: lessonType === "quran" ? student.currentAyah : undefined,
      namazSection: lessonType === "namaz" ? student.namazSection : undefined,
    });

    // Mark active
    await sessionRepo.updateStatus(session.id, "active", { actualStart: new Date() });

    // Store in memory
    const activeSession: ActiveSession = {
      sessionId: session.id,
      studentId,
      lessonType,
      startTime: slotTimes.start,
      endTime: slotTimes.end,
      currentPara: student.currentPara,
      currentAyah: student.currentAyah,
      namazSection: lessonType === "namaz" ? student.namazSection : undefined,
      phase: "greeting",
      isPaused: false,
      mistakeCount: 0,
      ayahsCompleted: 0,
    };
    activeSessions.set(session.id, activeSession);

    await sessionRepo.addEvent(session.id, "lesson_start", { lessonType });

    const studentState = await studentStateService.getState(studentId);
    const wsProtocol = config.NODE_ENV === "production" ? "wss" : "ws";
    const wsHost = config.NODE_ENV === "production" ? config.HOST : `localhost:${config.PORT}`;

    log.info({ sessionId: session.id, studentId, lessonType }, "Session started");

    return {
      sessionId: session.id,
      lessonType,
      wsUrl: `${wsProtocol}://${wsHost}/ws/session?sessionId=${session.id}`,
      studentState,
      timeSlot: {
        startTime: todaySchedule.slot.startTime,
        endTime: todaySchedule.slot.endTime,
        remainingSeconds: getRemainingSeconds(slotTimes.end),
      },
    };
  },

  /**
   * End an active session.
   */
  async endSession(sessionId: string, reason: string): Promise<SessionSummary> {
    const session = await sessionRepo.findById(sessionId);
    if (!session) throw new NotFoundError("Session", sessionId);

    await sessionRepo.updateStatus(sessionId, reason === "error" ? "interrupted" : "completed", {
      actualEnd: new Date(),
    });

    const active = activeSessions.get(sessionId);
    if (active) {
      // Update session end position
      await sessionRepo.updateLessonProgress(sessionId, {
        endPara: active.currentPara,
        endAyah: active.currentAyah,
      });
    }

    await sessionRepo.addEvent(sessionId, "lesson_end", { reason });
    activeSessions.delete(sessionId);

    log.info({ sessionId, reason }, "Session ended");

    // Return a basic summary — report service will generate the full report
    return {
      completedRange: active
        ? `Para ${session.startPara}, Ayah ${session.startAyah} - Para ${active.currentPara}, Ayah ${active.currentAyah}`
        : "N/A",
      mistakesFound: [],
      strengthsNoted: [],
      suggestions: [],
      nextStartPara: active?.currentPara ?? session.startPara ?? 1,
      nextStartAyah: active?.currentAyah ?? session.startAyah ?? 1,
      teacherFeedback: "",
    };
  },

  getActiveSession(sessionId: string): ActiveSession | undefined {
    return activeSessions.get(sessionId);
  },

  updateActiveSession(sessionId: string, updates: Partial<ActiveSession>): void {
    const session = activeSessions.get(sessionId);
    if (session) {
      Object.assign(session, updates);
    }
  },

  async recordDisconnection(sessionId: string): Promise<void> {
    await sessionRepo.incrementDisconnections(sessionId);
    const session = activeSessions.get(sessionId);
    if (session) {
      log.warn({ sessionId }, "Client disconnected from active session");
    }
  },
};
