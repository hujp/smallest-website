#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { ApiStack } from '../lib/api-stack';
import { GitHubOidcStack } from '../lib/github-oidc-stack';
import { StaticSiteStack } from '../lib/static-site-stack';

const app = new cdk.App();
const env: cdk.Environment = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION ?? 'ap-northeast-1',
};

// 仅做本地 synth / diff 练习，不执行 cdk deploy
const site = new StaticSiteStack(app, 'SmallestWebsiteStaticSite', { env });

new ApiStack(app, 'SmallestWebsiteApi', {
  env,
  webOrigin: site.distributionUrl,
  oauthRedirectUri:
    process.env.OAUTH_REDIRECT_URI ??
    'https://placeholder.execute-api.ap-northeast-1.amazonaws.com/auth/callback',
  githubClientId: process.env.GITHUB_CLIENT_ID ?? 'REPLACE_WITH_GITHUB_CLIENT_ID',
});

new GitHubOidcStack(app, 'SmallestWebsiteGitHubOidc', {
  env,
  owner: process.env.GITHUB_OWNER ?? 'hujp',
  repo: process.env.GITHUB_REPO ?? 'smallest-website',
});
