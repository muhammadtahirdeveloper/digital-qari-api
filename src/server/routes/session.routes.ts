import type { FastifyInstance } from "fastify";
import { sessionManager } from "../../services/session-manager.js";
import { sessionStartSchema, sessionEndSchema, reportIssueSchema } from "../../utils/validators.js";
import { AppError } from "../../utils/errors.js";

export async function sessionRoutes(app: FastifyInstance) {
  app.addHook("preHandler", app.authenticate);

  app.post("/api/sessions/start", async (request, reply) => {
    const parsed = sessionStartSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Validation failed", details: parsed.error.flatten() });
    }

    try {
      const result = await sessionManager.startSession(parsed.data.studentId);
      return reply.status(201).send(result);
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });

  app.post<{ Params: { id: string } }>("/api/sessions/:id/end", async (request, reply) => {
    const parsed = sessionEndSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Validation failed", details: parsed.error.flatten() });
    }

    try {
      const summary = await sessionManager.endSession(request.params.id, parsed.data.reason);
      return reply.send({ summary });
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });

  app.get<{ Params: { id: string } }>("/api/sessions/:id", async (request, reply) => {
    try {
      const { sessionRepo } = await import("../../db/repositories/session.repo.js");
      const session = await sessionRepo.findById(request.params.id);
      if (!session) {
        return reply.status(404).send({ error: "Session not found" });
      }
      return reply.send(session);
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });

  app.post<{ Params: { id: string } }>("/api/sessions/:id/report-issue", async (request, reply) => {
    const parsed = reportIssueSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Validation failed", details: parsed.error.flatten() });
    }

    try {
      // The failure handler in the WS session will process this
      return reply.send({
        acknowledged: true,
        action: parsed.data.type === "network" ? "pause" : "retry",
      });
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });
}
