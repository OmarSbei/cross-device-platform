import { networkInterfaces } from "node:os";
import { buildServer } from "./app";
import { loadDotenv, loadEnv } from "./env";

function lanUrls(port: number): string[] {
  const urls: string[] = [];
  for (const interfaces of Object.values(networkInterfaces())) {
    for (const entry of interfaces ?? []) {
      if (entry.family === "IPv4" && !entry.internal) {
        urls.push(`http://${entry.address}:${port}`);
      }
    }
  }
  return urls;
}

async function main(): Promise<void> {
  loadDotenv();
  const env = loadEnv();
  if (!env.adminToken) {
    console.warn("ADMIN_TOKEN is not set. The /admin page will return 503.");
  }
  if (env.publicWebUrl.includes("localhost")) {
    console.warn("PUBLIC_WEB_URL points to localhost. Email links may not work outside this machine.");
  }
  console.log(`  database: ${env.tursoUrl ?? `file:${env.databasePath}`}`);
  if (process.env.NODE_ENV === "production" && !env.tursoUrl) {
    console.warn(
      "TURSO_DATABASE_URL is not set. Accounts are stored in a local file and will be lost on Render restart/redeploy.",
    );
  }
  if (
    process.env.NODE_ENV === "production" &&
    !env.databasePath.startsWith("/data")
  ) {
    console.warn(
      "DATABASE_PATH is not under /data. On Render, mount a persistent disk at /data or accounts can be lost on restart.",
    );
  }
  const server = await buildServer({ env });

  const shutdown = async (signal: string) => {
    server.app.log.info(`Received ${signal}. Shutting down.`);
    await server.stop();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  try {
    await server.app.listen({ port: env.port, host: env.host });
  } catch (error) {
    console.error("Failed to start server", error);
    process.exit(1);
  }

  const local = `http://localhost:${env.port}`;
  console.log("");
  console.log(`  ${env.brandName} realtime server`);
  console.log(`  local:   ${local}`);
  for (const url of lanUrls(env.port)) {
    console.log(`  network: ${url}`);
  }
  console.log("");
  console.log("  Phones on the same Wi-Fi can use the network address.");
  console.log("");
}

void main();
