import { app } from "./app.js";
import mongoose from "mongoose";
import { betterAuthMongoClient, connectDatabase } from "./config/database.js";
import { env } from "./config/env.js";

const server = app.listen(env.PORT, () => {
  console.info(`LifeDrop API listening on http://localhost:${env.PORT}`);
});

connectDatabase().catch((error: unknown) => {
  console.error(
    error instanceof Error
      ? `MongoDB connection failed (${error.name}); database-backed routes are unavailable.`
      : "MongoDB connection failed; database-backed routes are unavailable.",
  );
});

const shutdown = () => {
  server.close(() => {
    void Promise.allSettled([
      mongoose.disconnect(),
      ...(betterAuthMongoClient ? [betterAuthMongoClient.close()] : []),
    ]).then((results) => {
      if (results.some((result) => result.status === "rejected")) {
        console.error("One or more database connections did not close cleanly.");
        process.exitCode = 1;
      }
    });
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
