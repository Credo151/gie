import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { assertDestructiveSeedAllowed } from "../destructiveSeedGuard.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(__dirname, "../../..");

test("assertDestructiveSeedAllowed bloque toujours NODE_ENV=production", () => {
  assert.throws(
    () =>
      assertDestructiveSeedAllowed("seed", {
        NODE_ENV: "production",
        ALLOW_DESTRUCTIVE_SEED: "yes",
      }),
    /NODE_ENV=production/,
  );
});

test("assertDestructiveSeedAllowed bloque DATABASE_URL sans ALLOW_DESTRUCTIVE_SEED=yes", () => {
  assert.throws(
    () =>
      assertDestructiveSeedAllowed("demo:reset", {
        NODE_ENV: "development",
        DATABASE_URL: "postgres://user:pass@localhost:5432/demo",
      }),
    /ALLOW_DESTRUCTIVE_SEED=yes/,
  );
});

test("assertDestructiveSeedAllowed autorise DATABASE_URL si hors prod et ALLOW_DESTRUCTIVE_SEED=yes", () => {
  assert.doesNotThrow(() =>
    assertDestructiveSeedAllowed("demo:reset", {
      NODE_ENV: "development",
      DATABASE_URL: "postgres://user:pass@localhost:5432/demo",
      ALLOW_DESTRUCTIVE_SEED: "yes",
    }),
  );
});

test("assertDestructiveSeedAllowed autorise SQLite local en développement", () => {
  assert.doesNotThrow(() =>
    assertDestructiveSeedAllowed("seed", {
      NODE_ENV: "development",
      DATABASE_URL: "",
    }),
  );
});

test("CLI seed.js et purge-pg.js refusent de démarrer en NODE_ENV=production", () => {
  for (const script of ["scripts/seed.js", "scripts/demo-reset.js", "scripts/purge-pg.js"]) {
    assert.throws(
      () =>
        execFileSync(process.execPath, [path.join(apiRoot, script)], {
          cwd: apiRoot,
          env: {
            ...process.env,
            NODE_ENV: "production",
            DATABASE_URL: "",
            JWT_SECRET: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
          },
          stdio: "pipe",
        }),
      /NODE_ENV=production/,
    );
  }
});

test("create-super-admin fonctionne en NODE_ENV=production et reste non destructif / idempotent", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gie-bootstrap-"));
  const dbPath = path.join(tmpDir, "prod-test.sqlite");

  try {
    const env = {
      ...process.env,
      NODE_ENV: "production",
      DATABASE_URL: "",
      DATABASE_PATH: dbPath,
      JWT_SECRET: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      SUPER_ADMIN_PASSWORD: "Prod!Strong9Password",
    };

    const firstOut = execFileSync(
      process.execPath,
      [path.join(apiRoot, "scripts/create-super-admin.js")],
      { cwd: apiRoot, env, encoding: "utf8" },
    );
    assert.match(firstOut, /Super-admin créé/);

    const secondOut = execFileSync(
      process.execPath,
      [path.join(apiRoot, "scripts/create-super-admin.js")],
      {
        cwd: apiRoot,
        env: { ...env, SUPER_ADMIN_PASSWORD: "" },
        encoding: "utf8",
      },
    );
    assert.match(secondOut, /Super-admin déjà présent/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
