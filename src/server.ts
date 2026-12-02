import { env } from "./config/env.js";
import { createContainer } from "./di-container.js";
import { createApp } from "./app.js";
import { logger } from "./utils/logger.js";

const container = createContainer();
const app = createApp(container);

const server = app.listen(env.PORT, () => {
  logger.info(
    { port: env.PORT, env: env.NODE_ENV },
    "GoNaBase authentication server listening",
  );
});

let isShuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info({ signal }, "Graceful shutdown initiated");

  server.close(async (err) => {
    if (err) {
      logger.error({ err }, "Error while closing HTTP server");
      process.exit(1);
    }

    try {
      await container.close();
      logger.info("Shutdown complete");
      process.exit(0);
    } catch (closeErr) {
      logger.error({ err: closeErr }, "Error while closing resources");
      process.exit(1);
    }
  });

  // Force exit if shutdown stalls
  setTimeout(() => {
    logger.error("Forced shutdown after timeout");
    process.exit(1);
  }, 10_000).unref();
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
