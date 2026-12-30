import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { z } from 'zod';

const BooleanFromString = z.preprocess((value) => value === 'true' || value === true, z.boolean());

export const ApiConfigSchema = z.object({
  GITHUB_CLIENT_ID: z.string().min(1),
  GITHUB_CLIENT_SECRET: z.string().min(1),
  OAUTH_REDIRECT_URI: z.url(),
  WEB_ORIGIN: z.url(),
  API_PORT: z.coerce.number().int().positive().default(8787),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  COOKIE_SAME_SITE: z.enum(['Lax', 'None']).default('Lax'),
  COOKIE_SECURE: BooleanFromString.default(false),
});

export type ApiConfig = z.infer<typeof ApiConfigSchema>;

// Lambda 下密钥不直接放环境变量，而是传 SSM SecureString 参数名，在运行时解密读取
const LambdaEnvSchema = ApiConfigSchema.partial({
  GITHUB_CLIENT_SECRET: true,
  SESSION_SECRET: true,
}).extend({
  GITHUB_CLIENT_SECRET_SSM_PARAM: z.string().min(1).optional(),
  SESSION_SECRET_SSM_PARAM: z.string().min(1).optional(),
});

const ssm = new SSMClient({});

async function readSsmSecret(name: string): Promise<string | undefined> {
  const res = await ssm.send(new GetParameterCommand({ Name: name, WithDecryption: true }));
  return res.Parameter?.Value;
}

/** 本地开发：直接读取 .env.local */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  return ApiConfigSchema.parse(env);
}

/** Lambda：若未提供明文密钥，则按 SSM 参数名在运行期解密获取 */
export async function loadConfigAsync(env: NodeJS.ProcessEnv = process.env): Promise<ApiConfig> {
  const base = LambdaEnvSchema.parse(env);
  const clientSecret =
    base.GITHUB_CLIENT_SECRET ??
    (base.GITHUB_CLIENT_SECRET_SSM_PARAM
      ? await readSsmSecret(base.GITHUB_CLIENT_SECRET_SSM_PARAM)
      : undefined);
  const sessionSecret =
    base.SESSION_SECRET ??
    (base.SESSION_SECRET_SSM_PARAM
      ? await readSsmSecret(base.SESSION_SECRET_SSM_PARAM)
      : undefined);

  return ApiConfigSchema.parse({
    ...env,
    GITHUB_CLIENT_SECRET: clientSecret,
    SESSION_SECRET: sessionSecret,
  });
}

export function cookieOptions(config: ApiConfig) {
  return {
    httpOnly: true,
    sameSite: config.COOKIE_SAME_SITE,
    // SameSite=None 必须配合 Secure；本地同源默认 Lax 且无需 Secure
    secure: config.COOKIE_SAME_SITE === 'None' || config.COOKIE_SECURE,
    path: '/',
  } as const;
}
