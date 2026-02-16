import jwt from "@fastify/jwt";
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { config } from "../../config.js";

// Extend Fastify types
declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: { userId: string; role: string };
    user: { userId: string; role: string };
  }
}

export async function registerAuth(app: FastifyInstance) {
  await app.register(jwt, {
    secret: config.JWT_SECRET,
  });

  // Decorator for protecting routes
  app.decorate("authenticate", async function (request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
    } catch {
      reply.status(401).send({ error: "Unauthorized", message: "Invalid or expired token" });
    }
  });

  // Decorator for admin-only routes
  app.decorate("requireAdmin", async function (request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      if (request.user.role !== "admin") {
        reply.status(403).send({ error: "Forbidden", message: "Admin access required" });
      }
    } catch {
      reply.status(401).send({ error: "Unauthorized", message: "Invalid or expired token" });
    }
  });
}

// Augment Fastify instance type
declare module "fastify" {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireAdmin: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}
