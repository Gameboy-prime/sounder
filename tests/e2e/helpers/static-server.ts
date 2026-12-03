/**
 * A tiny same-origin static server for the update test. It serves the production build in
 * dist/ under /sounder/, like GitHub Pages, and can switch to a "next" build whose sw.js has
 * one comment line appended, which the browser treats as a new service worker.
 *
 * Used because `context.route` does not see the browser's own fetch of the worker script
 * during an update check (offline-and-deploy design component 15, fallback). Test code only.
 */
import { createServer } from "node:http";
import type { Server } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
};

export interface SwappableServer {
  readonly origin: string;
  /** Serves the next build from now on: sw.js gains one appended line. */
  switchToNextBuild(): void;
  /** How many times sw.js has been served from the next build. */
  readonly nextWorkerServed: number;
  close(): Promise<void>;
}

export async function startSwappableServer(
  port: number,
  dist = join(process.cwd(), "dist"),
): Promise<SwappableServer> {
  let next = false;
  let nextWorkerServed = 0;
  const server: Server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname);
    if (!path.startsWith("/sounder/")) {
      response.writeHead(404).end();
      return;
    }
    let file = normalize(join(dist, path.slice("/sounder/".length)));
    if (!file.startsWith(dist)) {
      response.writeHead(403).end();
      return;
    }
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(dist, "index.html");
    let body: Buffer = readFileSync(file);
    const isWorker = file === join(dist, "sw.js");
    if (isWorker && next) {
      body = Buffer.concat([body, Buffer.from("\n// next build\n")]);
      nextWorkerServed++;
    }
    response.writeHead(200, {
      "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
      "Cache-Control": isWorker || file.endsWith(".html") ? "no-cache" : "max-age=3600",
    });
    response.end(body);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "localhost", () => resolve());
  });
  return {
    origin: `http://localhost:${port}`,
    switchToNextBuild() {
      next = true;
    },
    get nextWorkerServed() {
      return nextWorkerServed;
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
