import Fastify from "fastify";
import { config } from "../config.js";

// Plugins
import { registerCors } from "./plugins/cors.js";
import { registerAuth } from "./plugins/auth.js";
import { registerWebSocket } from "./plugins/websocket.js";

// Routes
import { authRoutes } from "./routes/auth.routes.js";
import { studentRoutes } from "./routes/student.routes.js";
import { sessionRoutes } from "./routes/session.routes.js";
import { scheduleRoutes } from "./routes/schedule.routes.js";
import { contentRoutes } from "./routes/content.routes.js";
import { reportRoutes } from "./routes/report.routes.js";
import { adminRoutes } from "./routes/admin.routes.js";

// WebSocket
import { sessionGateway } from "./ws/session-gateway.js";

export async function buildApp() {
  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      transport:
        config.NODE_ENV === "development"
          ? { target: "pino-pretty", options: { colorize: true, translateTime: "HH:MM:ss" } }
          : undefined,
    },
  });

  // ─── Plugins ────────────────────────────────────────
  await registerCors(app);
  await registerAuth(app);
  await registerWebSocket(app);

  // ─── Health Check ───────────────────────────────────
  app.get("/health", async () => ({
    status: "ok",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  }));

  // ─── REST Routes ────────────────────────────────────
  await app.register(authRoutes);
  await app.register(studentRoutes);
  await app.register(sessionRoutes);
  await app.register(scheduleRoutes);
  await app.register(contentRoutes);
  await app.register(reportRoutes);
  await app.register(adminRoutes);

  // ─── WebSocket Routes ───────────────────────────────
  await app.register(sessionGateway);

  // ─── Global Error Handler ──────────────────────────
  app.setErrorHandler((error: Error & { statusCode?: number; code?: string }, _request, reply) => {
    const statusCode = error.statusCode ?? 500;
    const message = statusCode === 500 ? "Internal Server Error" : error.message;

    if (statusCode === 500) {
      app.log.error(error);
    }

    reply.status(statusCode).send({
      error: message,
      code: error.code ?? "INTERNAL_ERROR",
    });
  });

  return app;
}
