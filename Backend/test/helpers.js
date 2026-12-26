/**
 * Shared set-up for the tests that need a database.
 *
 * They run only when TEST_DATABASE_URL is set, and are skipped otherwise.
 * DATABASE_URL is deliberately not used: it points at a developer's real
 * data. The test database must already be migrated:
 *
 *   DATABASE_URL="$TEST_DATABASE_URL" npx prisma migrate deploy
 *   TEST_DATABASE_URL=... node --test
 *
 * Require this file before anything that loads app/prisma.
 */
const testDatabaseUrl = process.env.TEST_DATABASE_URL;

process.env.DATABASE_URL =
  testDatabaseUrl || "postgresql://unused@127.0.0.1:1/unused";
process.env.JWT_SECRET = "a-secret-used-only-by-the-automated-tests";

const express = require("express");
const jwt = require("jsonwebtoken");
const config = require("../app/config/auth.config");

const skip = testDatabaseUrl ? false : "TEST_DATABASE_URL is not set";

function tokenFor(userId) {
  return jwt.sign({ id: userId }, config.secret, { expiresIn: 600 });
}

/** Serves the given route files on a free port; returns { request, close }. */
async function startApi(...registerRoutes) {
  const app = express();
  app.use(express.json());
  registerRoutes.forEach((register) => register(app));

  const server = await new Promise((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  async function request(method, path, { as, body } = {}) {
    const res = await fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(as ? { "x-access-token": tokenFor(as) } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  }

  function close() {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  }

  return { request, close };
}

module.exports = { skip, startApi };
