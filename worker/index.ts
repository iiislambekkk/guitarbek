import { z } from "zod";
import { roundSchema } from "../src/features/fretboard-trainer/model";
import { cloudDataSchema } from "../src/infrastructure/cloud-data";

interface Statement {
  bind(...values: (number | string)[]): Statement;
  all<T>(): Promise<{ results: T[] }>;
}

interface Env {
  DB: {
    prepare(sql: string): Statement;
    batch(statements: Statement[]): Promise<unknown>;
  };
  SYNC_KEY?: string;
}

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Cache-Control": "no-store",
};

const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers });

const keyPattern = /^[a-f0-9]{64}$/;
const uploads = z
  .array(roundSchema.refine((round) => round.status !== "active"))
  .min(1)
  .max(25);
const maxBody = 1_000_000;
const maxStateBody = 1_900_000;
const stateWrite = z.object({
  revision: z.number().int().nonnegative(),
  data: cloudDataSchema,
});

async function syncState(request: Request, env: Env, url: URL) {
  if (request.method === "GET") {
    const {
      results: [current],
    } = await env.DB.prepare(
      "SELECT revision, CASE WHEN revision = ? THEN NULL ELSE payload END AS payload FROM app_state WHERE id = 1",
    )
      .bind(Number(url.searchParams.get("revision") ?? "-1"))
      .all<{ revision: number; payload: string | null }>();
    if (!current) return reply({ error: "Apply the D1 migrations" }, 503);
    return reply({
      revision: current.revision,
      data: current.payload === null ? null : JSON.parse(current.payload),
    });
  }
  if (request.method !== "POST")
    return reply({ error: "Method not allowed" }, 405);
  if (Number(request.headers.get("Content-Length")) > maxStateBody)
    return reply({ error: "Upload too large" }, 413);
  const body = await request.text();
  if (new TextEncoder().encode(body).byteLength > maxStateBody)
    return reply({ error: "Upload too large" }, 413);
  const input = stateWrite.safeParse(JSON.parse(body));
  if (!input.success) return reply({ error: "Invalid app data" }, 400);
  const { revision, data } = input.data;
  const { results } = await env.DB.prepare(
    "UPDATE app_state SET payload = ?, revision = revision + 1 WHERE id = 1 AND revision = ? RETURNING revision",
  )
    .bind(JSON.stringify(data), revision)
    .all<{ revision: number }>();
  return results[0]
    ? reply(results[0])
    : reply({ error: "App data changed during sync" }, 409);
}

async function matchesKey(key: string, expected: string) {
  const encoder = new TextEncoder();
  const secret = await crypto.subtle.importKey(
    "raw",
    encoder.encode(expected),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    secret,
    encoder.encode(expected),
  );
  return crypto.subtle.verify("HMAC", secret, signature, encoder.encode(key));
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== "/v1/rounds" && url.pathname !== "/v1/state")
      return reply({ error: "Not found" }, 404);
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers });

    const authorization = request.headers.get("Authorization") ?? "";
    const key = authorization.slice("Bearer ".length);
    if (!env.SYNC_KEY || !keyPattern.test(env.SYNC_KEY))
      return reply(
        { error: "Sync key is missing or invalid on the Worker" },
        503,
      );
    if (
      !authorization.startsWith("Bearer ") ||
      !keyPattern.test(key) ||
      !(await matchesKey(key, env.SYNC_KEY))
    ) {
      return reply({ error: "Invalid sync key" }, 401);
    }

    try {
      if (url.pathname === "/v1/state")
        return await syncState(request, env, url);
      if (request.method === "GET") {
        const after = Number(url.searchParams.get("after") ?? "0");
        if (!Number.isSafeInteger(after) || after < 0)
          return reply({ error: "Invalid cursor" }, 400);
        const { results } = await env.DB.prepare(
          "SELECT seq, payload FROM rounds WHERE seq > ? ORDER BY seq LIMIT 25",
        )
          .bind(after)
          .all<{ seq: number; payload: string }>();
        return reply({
          history: results.map(({ payload }) => JSON.parse(payload)),
          cursor: results.at(-1)?.seq ?? after,
          more: results.length === 25,
        });
      }
      if (request.method === "POST") {
        if (Number(request.headers.get("Content-Length")) > maxBody)
          return reply({ error: "Upload too large" }, 413);
        const body = await request.text();
        if (new TextEncoder().encode(body).byteLength > maxBody)
          return reply({ error: "Upload too large" }, 413);
        const rounds = uploads.safeParse(JSON.parse(body));
        if (!rounds.success)
          return reply({ error: "Invalid round history" }, 400);
        const insert = env.DB.prepare(
          "INSERT INTO rounds (id, payload) VALUES (?, ?) ON CONFLICT(id) DO NOTHING",
        );
        await env.DB.batch(
          rounds.data.map((round) =>
            insert.bind(round.id, JSON.stringify(round)),
          ),
        );
        return reply({ ok: true });
      }
      return reply({ error: "Method not allowed" }, 405);
    } catch (error) {
      if (error instanceof SyntaxError && request.method === "POST")
        return reply({ error: "Invalid JSON" }, 400);
      return reply({ error: "Sync storage unavailable" }, 503);
    }
  },
};
