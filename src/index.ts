import "dotenv/config";
import { buildApp } from "./server/app.js";
import { config } from "./config.js";
import { prisma } from "./db/client.js";

async function main() {
  const app = await buildApp();

  // Verify database connection
  try {
    await prisma.$connect();
    app.log.info("Database connected");
  } catch (error) {
    app.log.error(error, "Failed to connect to database");
    process.exit(1);
  }

  // Start server
  try {
    await app.listen({ port: config.PORT, host: config.HOST });
    app.log.info(`Digital Qari API running on ${config.HOST}:${config.PORT}`);
    app.log.info(`Environment: ${config.NODE_ENV}`);
  } catch (error) {
    app.log.error(error, "Failed to start server");
    process.exit(1);
  }

  // Graceful shutdown
  const signals: NodeJS.Signals[] = ["SIGINT", "SIGTERM"];
  for (const signal of signals) {
    process.on(signal, async () => {
      app.log.info(`Received ${signal}, shutting down...`);
      await app.close();
      await prisma.$disconnect();
      process.exit(0);
    });
  }
}

main();
