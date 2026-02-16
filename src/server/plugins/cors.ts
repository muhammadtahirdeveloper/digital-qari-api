import cors from "@fastify/cors";
import type { FastifyInstance } from "fastify";
import { config } from "../../config.js";

export async function registerCors(app: FastifyInstance) {
  await app.register(cors, {
    origin: config.CORS_ORIGIN.split(",").map((o) => o.trim()),
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  });
}
