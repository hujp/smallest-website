import { handle, type LambdaContext, type LambdaEvent } from '@hono/aws-lambda';
import { createApp } from './app';
import { loadConfigAsync } from './config';

let boundHandler: ((event: LambdaEvent, context?: LambdaContext) => Promise<unknown>) | undefined;

export const handler = async (event: LambdaEvent, context?: LambdaContext) => {
  boundHandler ??= handle(createApp(await loadConfigAsync()));
  return boundHandler(event, context);
};
