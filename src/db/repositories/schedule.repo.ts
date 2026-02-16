import { prisma } from "../client.js";

export const scheduleRepo = {
  findByStudent(studentId: string) {
    return prisma.schedule.findMany({
      where: { studentId, isActive: true },
      orderBy: { dayOfWeek: "asc" },
    });
  },

  findByStudentAndDay(studentId: string, dayOfWeek: number) {
    return prisma.schedule.findFirst({
      where: { studentId, dayOfWeek, isActive: true },
    });
  },

  create(data: {
    studentId: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    lessonType: string;
  }) {
    return prisma.schedule.create({ data });
  },

  update(id: string, data: { startTime?: string; endTime?: string; lessonType?: string; isActive?: boolean }) {
    return prisma.schedule.update({ where: { id }, data });
  },

  delete(id: string) {
    return prisma.schedule.delete({ where: { id } });
  },
};
