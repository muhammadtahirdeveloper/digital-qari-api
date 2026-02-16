import { reportRepo } from "../db/repositories/report.repo.js";
import { sessionRepo } from "../db/repositories/session.repo.js";
import { NotFoundError } from "../utils/errors.js";
import type { SessionReport, DailyReport } from "../types/api.types.js";
import { childLogger } from "../utils/logger.js";

const log = childLogger("report-service");

export const reportService = {
  /**
   * Generate and store a post-session report.
   */
  async generateReport(
    sessionId: string,
    data: {
      completedRange: string;
      mistakes: Array<{ expected: string; received: string; type: string }>;
      strengths: string[];
      suggestions: string[];
      nextStartPara: number;
      nextStartAyah: number;
      teacherFeedback: string;
    }
  ): Promise<SessionReport> {
    const session = await sessionRepo.findById(sessionId);
    if (!session) throw new NotFoundError("Session", sessionId);

    // Check if report already exists
    const existing = await reportRepo.findBySession(sessionId);
    if (existing) {
      return {
        completedRange: existing.completedRange,
        mistakesFound: JSON.parse(existing.mistakesFound),
        strengthsNoted: JSON.parse(existing.strengthsNoted),
        suggestions: JSON.parse(existing.suggestions),
        nextStartPara: existing.nextStartPara,
        nextStartAyah: existing.nextStartAyah,
        teacherFeedback: existing.teacherFeedback,
      };
    }

    const report = await reportRepo.create({
      sessionId,
      studentId: session.studentId,
      completedRange: data.completedRange,
      mistakesFound: JSON.stringify(data.mistakes),
      strengthsNoted: JSON.stringify(data.strengths),
      suggestions: JSON.stringify(data.suggestions),
      nextStartPara: data.nextStartPara,
      nextStartAyah: data.nextStartAyah,
      teacherFeedback: data.teacherFeedback,
    });

    log.info({ sessionId, studentId: session.studentId }, "Session report generated");

    return {
      completedRange: report.completedRange,
      mistakesFound: data.mistakes.map((m) => `${m.type}: expected "${m.expected}" got "${m.received}"`),
      strengthsNoted: data.strengths,
      suggestions: data.suggestions,
      nextStartPara: report.nextStartPara,
      nextStartAyah: report.nextStartAyah,
      teacherFeedback: report.teacherFeedback,
    };
  },

  async getSessionReport(sessionId: string): Promise<SessionReport> {
    const report = await reportRepo.findBySession(sessionId);
    if (!report) throw new NotFoundError("Report for session", sessionId);

    return {
      completedRange: report.completedRange,
      mistakesFound: JSON.parse(report.mistakesFound),
      strengthsNoted: JSON.parse(report.strengthsNoted),
      suggestions: JSON.parse(report.suggestions),
      nextStartPara: report.nextStartPara,
      nextStartAyah: report.nextStartAyah,
      teacherFeedback: report.teacherFeedback,
    };
  },

  async getStudentReports(studentId: string, from?: string, to?: string) {
    const fromDate = from ? new Date(from) : undefined;
    const toDate = to ? new Date(to) : undefined;

    const reports = await reportRepo.findByStudent(studentId, fromDate, toDate);

    return {
      reports: reports.map((r) => ({
        sessionId: r.sessionId,
        date: r.session.scheduledStart.toISOString(),
        lessonType: r.session.lessonType,
        completedRange: r.completedRange,
        teacherFeedback: r.teacherFeedback,
      })),
      overallProgress: {
        totalSessions: reports.length,
        // Aggregate from reports
      },
    };
  },

  async getDailyReport(): Promise<DailyReport> {
    const sessions = await sessionRepo.findTodaySessions();

    return {
      totalSessions: sessions.length,
      activeStudents: new Set(sessions.map((s) => s.studentId)).size,
      sessions: sessions.map((s) => ({
        studentName: s.student.user.name,
        lessonType: s.lessonType,
        status: s.status,
        completedRange: s.report?.completedRange ?? null,
      })),
    };
  },
};
