// Vercel serverless entry point; static files are served by Vercel itself.
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';

const app = createApp(await openDb());
export default app;
