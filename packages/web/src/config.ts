import { z } from 'zod';

const EnvSchema = z.object({
  // 留空表示走同源 /auth（Vite 开发代理）；将来若分离部署可填 API 域名
  VITE_API_ORIGIN: z.union([z.literal(''), z.url()]).default(''),
});

export const env = EnvSchema.parse(import.meta.env);
