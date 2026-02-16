import { prisma } from "../client.js";

export const reportRepo = {
  findBySession(sessionId: string) {
    return prisma.report.findUnique({ where: { sessionId } });
  },

  create(data: {
    sessionId: string;
    studentId: string;
    completedRange: string;
    mistakesFound?: string;
    strengthsNoted?: string;
    suggestions?: string;
    nextStartPara: number;
    nextStartAyah: number;
    teacherFeedback: string;
  }) {
    return prisma.report.create({
      data: {
        ...data,
        mistakesFound: data.mistakesFound ?? "[]",
        strengthsNoted: data.strengthsNoted ?? "[]",
        suggestions: data.suggestions ?? "[]",
      },
    });
  },

  findByStudent(studentId: string, from?: Date, to?: Date) {
    return prisma.report.findMany({
      where: {
        studentId,
        ...(from && to ? { createdAt: { gte: from, lte: to } } : {}),
      },
      include: {
        session: {
          select: { lessonType: true, scheduledStart: true, actualStart: true, actualEnd: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  },
};
