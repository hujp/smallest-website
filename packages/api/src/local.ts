import { fileURLToPath } from 'node:url';
import { config as loadDotenv } from 'dotenv';
import { serve } from '@hono/node-server';
import { createApp } from './app';
import { loadConfig } from './config';

const envPath = fileURLToPath(new URL('../../../.env.local', import.meta.url));
loadDotenv({ path: envPath });

const config = loadConfig();
const app = createApp(config);

serve({ fetch: app.fetch, port: config.API_PORT }, (info) => {
  console.log(`API listening on http://localhost:${info.port}`);
});
