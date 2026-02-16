import type { FastifyInstance } from "fastify";
import { studentStateService } from "../../services/student-state-service.js";
import { studentStateUpdateSchema } from "../../utils/validators.js";
import { sessionRepo } from "../../db/repositories/session.repo.js";
import { AppError } from "../../utils/errors.js";

export async function studentRoutes(app: FastifyInstance) {
  // All student routes require authentication
  app.addHook("preHandler", app.authenticate);

  app.get<{ Params: { id: string } }>("/api/students/:id/state", async (request, reply) => {
    try {
      const state = await studentStateService.getState(request.params.id);
      return reply.send(state);
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });

  app.get<{ Params: { id: string }; Querystring: { limit?: string; offset?: string } }>(
    "/api/students/:id/history",
    async (request, reply) => {
      try {
        const limit = Number(request.query.limit) || 10;
        const offset = Number(request.query.offset) || 0;

        const sessions = await sessionRepo.findByStudent(request.params.id, limit, offset);
        const total = await sessionRepo.countByStudent(request.params.id);

        const history = sessions.map((s) => ({
          id: s.id,
          lessonType: s.lessonType,
          status: s.status,
          date: s.scheduledStart.toISOString(),
          startPara: s.startPara,
          startAyah: s.startAyah,
          endPara: s.endPara,
          endAyah: s.endAyah,
          duration:
            s.actualStart && s.actualEnd
              ? Math.round((s.actualEnd.getTime() - s.actualStart.getTime()) / 1000)
              : null,
        }));

        return reply.send({ sessions: history, total });
      } catch (error) {
        if (error instanceof AppError) {
          return reply.status(error.statusCode).send({ error: error.message });
        }
        throw error;
      }
    }
  );

  app.put<{ Params: { id: string } }>("/api/students/:id/state", async (request, reply) => {
    const parsed = studentStateUpdateSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Validation failed", details: parsed.error.flatten() });
    }

    try {
      await studentStateService.updateState(request.params.id, parsed.data);
      return reply.send({ updated: true });
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });
}
