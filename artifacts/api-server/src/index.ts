import app from "./app";
import { logger } from "./lib/logger";
import { startEngine } from "./lib/signalEngine";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, async (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  try {
    await startEngine();
    logger.info("Signal engine started");
  } catch (engineErr) {
    logger.error({ err: engineErr }, "Failed to start signal engine");
  }
});
