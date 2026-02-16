import { prisma } from "../client.js";

export const sessionRepo = {
  findById(id: string) {
    return prisma.session.findUnique({
      where: { id },
      include: {
        student: { include: { user: { select: { name: true } } } },
        events: { orderBy: { timestamp: "asc" } },
      },
    });
  },

  create(data: {
    studentId: string;
    lessonType: string;
    scheduledStart: Date;
    scheduledEnd: Date;
    startPara?: number;
    startAyah?: number;
    namazSection?: number;
  }) {
    return prisma.session.create({ data });
  },

  updateStatus(id: string, status: string, extra?: { actualStart?: Date; actualEnd?: Date }) {
    return prisma.session.update({
      where: { id },
      data: { status, ...extra },
    });
  },

  updateLessonProgress(id: string, data: { endPara?: number; endAyah?: number; namazSection?: number }) {
    return prisma.session.update({ where: { id }, data });
  },

  incrementDisconnections(id: string) {
    return prisma.session.update({
      where: { id },
      data: { disconnections: { increment: 1 } },
    });
  },

  addEvent(sessionId: string, type: string, payload: object = {}) {
    return prisma.sessionEvent.create({
      data: { sessionId, type, payload: JSON.stringify(payload) },
    });
  },

  findByStudent(studentId: string, limit = 10, offset = 0) {
    return prisma.session.findMany({
      where: { studentId },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
      select: {
        id: true,
        lessonType: true,
        status: true,
        scheduledStart: true,
        actualStart: true,
        actualEnd: true,
        startPara: true,
        startAyah: true,
        endPara: true,
        endAyah: true,
      },
    });
  },

  countByStudent(studentId: string) {
    return prisma.session.count({ where: { studentId } });
  },

  findActiveByStudent(studentId: string) {
    return prisma.session.findFirst({
      where: { studentId, status: "active" },
    });
  },

  findTodaySessions() {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date();
    end.setHours(23, 59, 59, 999);

    return prisma.session.findMany({
      where: {
        scheduledStart: { gte: start, lte: end },
      },
      include: {
        student: { include: { user: { select: { name: true } } } },
        report: true,
      },
      orderBy: { scheduledStart: "asc" },
    });
  },
};
