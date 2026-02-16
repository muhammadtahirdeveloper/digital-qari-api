import type { FastifyInstance } from "fastify";
import { createAuthService } from "../../services/auth-service.js";
import { registerSchema, loginSchema } from "../../utils/validators.js";
import { AppError } from "../../utils/errors.js";

export async function authRoutes(app: FastifyInstance) {
  const authService = createAuthService(app);

  app.post("/api/auth/register", async (request, reply) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Validation failed", details: parsed.error.flatten() });
    }

    try {
      const result = await authService.register(parsed.data);
      return reply.status(201).send(result);
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });

  app.post("/api/auth/login", async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Validation failed", details: parsed.error.flatten() });
    }

    try {
      const result = await authService.login(parsed.data.email, parsed.data.password);
      return reply.send(result);
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });

  app.post("/api/auth/refresh", { preHandler: [app.authenticate] }, async (request, reply) => {
    try {
      const result = await authService.refresh(request.user.userId);
      return reply.send(result);
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });
}
