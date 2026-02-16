import type { FastifyInstance } from "fastify";
import { scheduleService } from "../../services/schedule-service.js";
import { weeklyPlanner } from "../../services/weekly-planner.js";
import { createSlotSchema, updateSlotSchema } from "../../utils/validators.js";
import { AppError } from "../../utils/errors.js";

export async function scheduleRoutes(app: FastifyInstance) {
  app.addHook("preHandler", app.authenticate);

  app.get<{ Params: { studentId: string } }>("/api/schedule/:studentId/today", async (request, reply) => {
    try {
      const schedule = await scheduleService.getTodaySchedule(request.params.studentId);
      return reply.send(schedule);
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });

  app.get<{ Params: { studentId: string } }>("/api/schedule/:studentId/weekly", async (request, reply) => {
    try {
      const slots = await scheduleService.getWeeklySchedule(request.params.studentId);
      const validation = await weeklyPlanner.validateWeeklyBalance(request.params.studentId);
      return reply.send({ slots, validation });
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });

  app.post("/api/schedule/slots", async (request, reply) => {
    const parsed = createSlotSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Validation failed", details: parsed.error.flatten() });
    }

    try {
      const result = await scheduleService.createSlot(parsed.data);
      return reply.status(201).send(result);
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });

  app.put<{ Params: { id: string } }>("/api/schedule/slots/:id", async (request, reply) => {
    const parsed = updateSlotSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Validation failed", details: parsed.error.flatten() });
    }

    try {
      await scheduleService.updateSlot(request.params.id, parsed.data);
      return reply.send({ updated: true });
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });
}
