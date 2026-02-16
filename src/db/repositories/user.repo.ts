import { prisma } from "../client.js";

export const userRepo = {
  findByEmail(email: string) {
    return prisma.user.findUnique({ where: { email } });
  },

  findById(id: string) {
    return prisma.user.findUnique({ where: { id } });
  },

  create(data: { email: string; passwordHash: string; name: string; role: string; timezone?: string }) {
    return prisma.user.create({ data });
  },

  list(role?: string) {
    return prisma.user.findMany({
      where: role ? { role } : undefined,
      orderBy: { createdAt: "desc" },
    });
  },
};
