import * as cdk from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import type { Construct } from 'constructs';

export interface GitHubOidcStackProps extends cdk.StackProps {
  owner: string;
  repo: string;
  branch?: string;
}

/**
 * 与控制台手动配置等价的 IaC 表达：GitHub OIDC Provider + 最小权限只读角色。
 * 控制台已存在同名资源，因此本栈仅用于 synth/diff 练习，不执行部署。
 */
export class GitHubOidcStack extends cdk.Stack {
  readonly role: iam.Role;

  constructor(scope: Construct, id: string, props: GitHubOidcStackProps) {
    super(scope, id, props);

    const provider = new iam.OpenIdConnectProvider(this, 'GitHubOidcProvider', {
      url: 'https://token.actions.githubusercontent.com',
      clientIds: ['sts.amazonaws.com'],
    });

    const branch = props.branch ?? 'main';
    this.role = new iam.Role(this, 'CiReadOnlyRole', {
      roleName: 'github-actions-readonly',
      description: 'Read-only role for GitHub Actions OIDC (cdk diff / sts get-caller-identity)',
      assumedBy: new iam.OpenIdConnectPrincipal(provider, {
        StringEquals: {
          'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
          'token.actions.githubusercontent.com:repository_owner': props.owner,
          'token.actions.githubusercontent.com:repository': props.repo,
        },
        StringLike: {
          'token.actions.githubusercontent.com:sub': [
            `repo:${props.owner}@*/${props.repo}@*:ref:refs/heads/${branch}`,
            `repo:${props.owner}@*/${props.repo}@*:pull-request`,
            `repo:${props.owner}/${props.repo}:ref:refs/heads/${branch}`,
            `repo:${props.owner}/${props.repo}:pull-request`,
          ],
        },
      }),
    });

    this.role.addToPrincipalPolicy(
      new iam.PolicyStatement({
        sid: 'CdkDiffAndStsReadOnly',
        actions: [
          'cloudformation:DescribeStacks',
          'cloudformation:GetTemplate',
          'cloudformation:ListStacks',
          'cloudformation:ListStackResources',
          'cloudformation:ListExports',
          'sts:GetCallerIdentity',
        ],
        resources: ['*'],
      }),
    );

    new cdk.CfnOutput(this, 'RoleArn', { value: this.role.roleArn });
  }
}
