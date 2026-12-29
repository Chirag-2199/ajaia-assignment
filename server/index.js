import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { openDb } from './db.js';
import { createApp } from './app.js';

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const app = createApp(await openDb());
app.use(express.static(dist)); // present after `npm run build`; in dev Vite serves the UI

const port = process.env.PORT || 3001;
app.listen(port, () => console.log(`Server on http://localhost:${port}`));
