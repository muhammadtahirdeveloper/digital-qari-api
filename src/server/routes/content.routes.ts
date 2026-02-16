import type { FastifyInstance } from "fastify";
import { contentService } from "../../services/content-service.js";
import { ayahQuerySchema } from "../../utils/validators.js";
import { AppError } from "../../utils/errors.js";

export async function contentRoutes(app: FastifyInstance) {
  // Content routes are public (no auth required for reading Quran text)

  app.get("/api/content/quran/paras", async (_request, reply) => {
    const paras = await contentService.getParas();
    return reply.send({ paras });
  });

  app.get<{ Params: { paraId: string }; Querystring: { from?: string; to?: string } }>(
    "/api/content/quran/paras/:paraId/ayahs",
    async (request, reply) => {
      const paraId = Number(request.params.paraId);
      if (isNaN(paraId) || paraId < 1 || paraId > 30) {
        return reply.status(400).send({ error: "Invalid para ID (must be 1-30)" });
      }

      const parsed = ayahQuerySchema.safeParse(request.query);
      const from = parsed.success ? parsed.data.from : undefined;
      const to = parsed.success ? parsed.data.to : undefined;

      try {
        const ayahs = await contentService.getAyahs(paraId, from, to);
        return reply.send({ ayahs });
      } catch (error) {
        if (error instanceof AppError) {
          return reply.status(error.statusCode).send({ error: error.message });
        }
        throw error;
      }
    }
  );

  app.get("/api/content/namaz/sections", async (_request, reply) => {
    const sections = await contentService.getNamazSections();
    return reply.send({ sections });
  });

  app.get<{ Params: { id: string } }>("/api/content/namaz/sections/:id", async (request, reply) => {
    const id = Number(request.params.id);
    if (isNaN(id)) {
      return reply.status(400).send({ error: "Invalid section ID" });
    }

    try {
      const section = await contentService.getNamazSection(id);
      return reply.send(section);
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });
}
