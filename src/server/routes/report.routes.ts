import type { FastifyInstance } from "fastify";
import { reportService } from "../../services/report-service.js";
import { AppError } from "../../utils/errors.js";

export async function reportRoutes(app: FastifyInstance) {
  app.addHook("preHandler", app.authenticate);

  app.get<{ Params: { sessionId: string } }>(
    "/api/reports/session/:sessionId",
    async (request, reply) => {
      try {
        const report = await reportService.getSessionReport(request.params.sessionId);
        return reply.send(report);
      } catch (error) {
        if (error instanceof AppError) {
          return reply.status(error.statusCode).send({ error: error.message });
        }
        throw error;
      }
    }
  );

  app.get<{ Params: { studentId: string }; Querystring: { from?: string; to?: string } }>(
    "/api/reports/student/:studentId",
    async (request, reply) => {
      try {
        const reports = await reportService.getStudentReports(
          request.params.studentId,
          request.query.from,
          request.query.to
        );
        return reply.send(reports);
      } catch (error) {
        if (error instanceof AppError) {
          return reply.status(error.statusCode).send({ error: error.message });
        }
        throw error;
      }
    }
  );
}
