import { fileURLToPath } from 'node:url';
import * as apigw from 'aws-cdk-lib/aws-apigatewayv2';
import * as apigwIntegrations from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as lambdaNodejs from 'aws-cdk-lib/aws-lambda-nodejs';
import * as cdk from 'aws-cdk-lib';
import type { Construct } from 'constructs';

export interface ApiStackProps extends cdk.StackProps {
  webOrigin: string;
  oauthRedirectUri: string;
  githubClientId: string;
  cookieSameSite?: 'Lax' | 'None';
  cookieSecure?: boolean;
}

/**
 * OAuth API 练习栈：API Gateway HTTP API + Lambda（复用 packages/api/src/lambda.ts）。
 * 敏感值通过 SSM SecureString 动态引用注入，不在 CDK 代码或模板中明文出现。
 * 仅用于本地 cdk synth / cdk diff 练习，不执行部署。
 */
export class ApiStack extends cdk.Stack {
  readonly api: apigw.HttpApi;
  readonly handler: lambdaNodejs.NodejsFunction;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    const clientSecretParam = '/smallest-website/github-client-secret';
    const sessionSecretParam = '/smallest-website/session-secret';

    this.handler = new lambdaNodejs.NodejsFunction(this, 'OAuthHandler', {
      entry: fileURLToPath(new URL('../../api/src/lambda.ts', import.meta.url)),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_22_X,
      bundling: {
        target: 'node22',
        minify: false,
        sourceMap: true,
      },
      environment: {
        GITHUB_CLIENT_ID: props.githubClientId,
        GITHUB_CLIENT_SECRET_SSM_PARAM: clientSecretParam,
        SESSION_SECRET_SSM_PARAM: sessionSecretParam,
        OAUTH_REDIRECT_URI: props.oauthRedirectUri,
        WEB_ORIGIN: props.webOrigin,
        COOKIE_SAME_SITE: props.cookieSameSite ?? 'Lax',
        COOKIE_SECURE: String(props.cookieSecure ?? false),
      },
    });
    this.handler.addToRolePolicy(
      new iam.PolicyStatement({
        sid: 'ReadOAuthSecretsFromSsm',
        actions: ['ssm:GetParameter'],
        resources: [
          `arn:${cdk.Aws.PARTITION}:ssm:${cdk.Aws.REGION}:${cdk.Aws.ACCOUNT_ID}:parameter${clientSecretParam}`,
          `arn:${cdk.Aws.PARTITION}:ssm:${cdk.Aws.REGION}:${cdk.Aws.ACCOUNT_ID}:parameter${sessionSecretParam}`,
        ],
      }),
    );

    const integration = new apigwIntegrations.HttpLambdaIntegration(
      'OAuthIntegration',
      this.handler,
    );
    this.api = new apigw.HttpApi(this, 'OAuthHttpApi', {
      apiName: 'smallest-website-oauth',
    });

    for (const [path, method] of [
      ['/health', apigw.HttpMethod.GET],
      ['/auth/login', apigw.HttpMethod.GET],
      ['/auth/callback', apigw.HttpMethod.GET],
      ['/auth/session', apigw.HttpMethod.GET],
      ['/auth/logout', apigw.HttpMethod.POST],
    ] as const) {
      this.api.addRoutes({ path, methods: [method], integration });
    }

    new cdk.CfnOutput(this, 'ApiUrl', { value: this.api.apiEndpoint ?? '' });
    new cdk.CfnOutput(this, 'FunctionName', { value: this.handler.functionName });
  }
}
