import { createApp } from "../src/app.js";
import { connectDatabase } from "../src/config/db.js";
import { initAuth } from "../src/config/auth.js";

type App = ReturnType<typeof createApp>;

let app: App | null = null;
let initPromise: Promise<App> | null = null;

const ensureInitialized = async (): Promise<App> => {
  if (app) return app;

  if (!initPromise) {
    initPromise = (async () => {
      await connectDatabase();
      initAuth();
      app = createApp();
      return app;
    })().catch((error) => {
      // Allow the next request to retry initialization after a transient failure.
      initPromise = null;
      app = null;
      throw error;
    });
  }

  return initPromise;
};

export default async function handler(req: unknown, res: unknown) {
  const serverApp = await ensureInitialized();
  return (serverApp as any)(req, res);
}
