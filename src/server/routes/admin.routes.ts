import type { FastifyInstance } from "fastify";
import { reportService } from "../../services/report-service.js";
import { studentRepo } from "../../db/repositories/student.repo.js";
import { AppError } from "../../utils/errors.js";

export async function adminRoutes(app: FastifyInstance) {
  // All admin routes require admin role
  app.addHook("preHandler", app.requireAdmin);

  app.get("/api/admin/dashboard", async (_request, reply) => {
    try {
      const dailyReport = await reportService.getDailyReport();
      const students = await studentRepo.list();

      return reply.send({
        today: dailyReport,
        totalStudents: students.length,
        students: students.map((s) => ({
          id: s.id,
          name: s.user.name,
          email: s.user.email,
          currentPara: s.currentPara,
          currentAyah: s.currentAyah,
        })),
      });
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });

  app.get("/api/admin/students", async (_request, reply) => {
    try {
      const students = await studentRepo.list();
      return reply.send({
        students: students.map((s) => ({
          id: s.id,
          name: s.user.name,
          email: s.user.email,
          currentPara: s.currentPara,
          currentAyah: s.currentAyah,
          totalAyahsCompleted: s.totalAyahsCompleted,
          namazSection: s.namazSection,
        })),
      });
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });

  app.get("/api/admin/reports/daily", async (_request, reply) => {
    try {
      const report = await reportService.getDailyReport();
      return reply.send(report);
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });
}
