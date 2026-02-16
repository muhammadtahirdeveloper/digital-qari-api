import { prisma } from "../client.js";

export const studentRepo = {
  findById(id: string) {
    return prisma.student.findUnique({
      where: { id },
      include: { user: { select: { name: true, email: true, timezone: true } } },
    });
  },

  findByUserId(userId: string) {
    return prisma.student.findUnique({
      where: { userId },
      include: { user: { select: { name: true, email: true, timezone: true } } },
    });
  },

  create(data: { userId: string; age?: number; parentId?: string }) {
    return prisma.student.create({ data });
  },

  updateState(
    id: string,
    data: {
      currentPara?: number;
      currentAyah?: number;
      totalAyahsCompleted?: number;
      weakAreas?: string;
      mistakePatterns?: string;
      namazSection?: number;
      namazCompleted?: boolean;
    }
  ) {
    return prisma.student.update({ where: { id }, data });
  },

  getState(id: string) {
    return prisma.student.findUnique({
      where: { id },
      select: {
        currentPara: true,
        currentAyah: true,
        totalAyahsCompleted: true,
        weakAreas: true,
        mistakePatterns: true,
        namazSection: true,
        namazCompleted: true,
      },
    });
  },

  list() {
    return prisma.student.findMany({
      include: { user: { select: { name: true, email: true } } },
      orderBy: { createdAt: "desc" },
    });
  },
};
