import "dotenv/config";
import Fastify from "fastify";
import { PrismaClient } from "@prisma/client";

import authRoutes from "./routes/auth";
import meRoutes from "./routes/me";
import shopRoutes from "./routes/shop";
import targetsRoutes from "./routes/targets";
import battleRoutes from "./routes/battle";
import leaderboardRoutes from "./routes/leaderboard";
import gymRoutes from "./routes/gym";
import crimeRoutes from "./routes/crimes";
import eventsRoutes from "./routes/events";
import attackLogsRoutes from "./routes/attackLogs";
import syndicateRoutes from "./routes/syndicates";

const prisma = new PrismaClient();
const fastify = Fastify({ logger: true });

const NODE_ENV = process.env.NODE_ENV ?? "development";
const PORT = parseInt(process.env.PORT ?? "3000", 10);
const databaseUrl = process.env.DATABASE_URL;
const jwtSecret = process.env.JWT_SECRET;

if (!databaseUrl) {
  console.error("DATABASE_URL is required. Set it in server environment.");
}

if (!jwtSecret) {
  console.error("JWT_SECRET is required. Set it in server environment.");
}

if (databaseUrl && databaseUrl.includes("localhost") && NODE_ENV !== "development") {
  console.error(
    "DATABASE_URL points to localhost. This will fail on hosted deployments unless PostgreSQL is also local."
  );
}

if (!databaseUrl || !jwtSecret) {
  process.exit(1);
}

const resolvedDatabaseUrl = databaseUrl.trim();

if (!/postgres(ql)?:\/\/.+/.test(resolvedDatabaseUrl)) {
  console.error("DATABASE_URL is not a valid PostgreSQL URL.");
  process.exit(1);
}

// Health check — no auth required
fastify.get("/health", async (_request, _reply) => {
  return { status: "ok" };
});

fastify.get("/", async (_request, _reply) => {
  return {
    service: "Solus City API",
    status: "ok",
  };
});

// Register route plugins with shared prisma instance
const pluginOpts = { prisma };
fastify.register(authRoutes, pluginOpts);
fastify.register(meRoutes, pluginOpts);
fastify.register(shopRoutes, pluginOpts);
fastify.register(targetsRoutes, pluginOpts);
fastify.register(battleRoutes, pluginOpts);
fastify.register(leaderboardRoutes, pluginOpts);
fastify.register(gymRoutes, pluginOpts);
fastify.register(crimeRoutes, pluginOpts);
fastify.register(eventsRoutes, pluginOpts);
fastify.register(attackLogsRoutes, pluginOpts);
fastify.register(syndicateRoutes, pluginOpts);

// Global error handler — never leak raw Prisma errors
fastify.setErrorHandler((error, _request, reply) => {
  fastify.log.error(error);
  reply.status(500).send({ error: "Internal server error" });
});

const start = async () => {
  try {
    console.log(`Starting Solus City API in ${NODE_ENV} mode on port ${PORT}`);
    await prisma.$connect();
    await fastify.listen({ port: PORT, host: "0.0.0.0" });
    fastify.log.info(`Solus City API running on port ${PORT}`);
  } catch (err) {
    if (err instanceof Error) {
      fastify.log.error(err.message);
    } else {
      fastify.log.error(err);
    }
    process.exit(1);
  }
};

start();
