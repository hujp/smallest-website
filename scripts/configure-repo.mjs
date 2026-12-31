import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = 'hujp/smallest-website';
const RULESET_FILE = join(ROOT, '.github', 'rulesets', 'main.json');
const checkOnly = process.argv.includes('--check');

function ghApi(args, body) {
  const hasBody = body !== undefined;
  try {
    return JSON.parse(
      execFileSync('gh', ['api', ...args], {
        cwd: ROOT,
        encoding: 'utf8',
        input: hasBody ? JSON.stringify(body, null, 2) : undefined,
        stdio: hasBody ? ['pipe', 'pipe', 'pipe'] : ['ignore', 'pipe', 'pipe'],
      }),
    );
  } catch (error) {
    const detail = error.stderr?.toString().trim();
    throw new Error(`gh api failed: ${detail || error.message}`, { cause: error });
  }
}

function listRulesets() {
  return ghApi([
    '--method',
    'GET',
    `repos/${REPO}/rulesets`,
    '-F',
    'per_page=100',
    '-F',
    'includes_parents=false',
  ]);
}

function getRuleset(id) {
  return ghApi(['--method', 'GET', `repos/${REPO}/rulesets/${id}`]);
}

function collectDiff(expected, actual, path, out) {
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) {
      out.push(`${path}: expected array, got ${JSON.stringify(actual)}`);
      return;
    }
    if (expected.length !== actual.length) {
      out.push(`${path}: expected ${expected.length} items, got ${actual.length}`);
    }
    for (let i = 0; i < Math.min(expected.length, actual.length); i++) {
      collectDiff(expected[i], actual[i], `${path}[${i}]`, out);
    }
    return;
  }
  if (expected !== null && typeof expected === 'object') {
    if (actual === null || typeof actual !== 'object' || Array.isArray(actual)) {
      out.push(`${path}: expected object, got ${JSON.stringify(actual)}`);
      return;
    }
    for (const [key, value] of Object.entries(expected)) {
      if (!(key in actual)) out.push(`${path}.${key}: missing on remote`);
      else collectDiff(value, actual[key], `${path}.${key}`, out);
    }
    return;
  }
  if (!isDeepStrictEqual(expected, actual)) {
    out.push(`${path}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function validate(desired) {
  if (!desired || typeof desired !== 'object' || Array.isArray(desired)) {
    throw new Error('ruleset JSON must be an object');
  }
  if (typeof desired.name !== 'string' || !desired.name) {
    throw new Error('ruleset JSON must have a non-empty "name"');
  }
  if (desired.target !== 'branch') {
    throw new Error('ruleset JSON "target" must be "branch"');
  }
  if (!['active', 'disabled'].includes(desired.enforcement)) {
    throw new Error('ruleset JSON "enforcement" must be "active" or "disabled"');
  }
  if (!Array.isArray(desired.rules) || desired.rules.length === 0) {
    throw new Error('ruleset JSON must have a non-empty "rules" array');
  }
}

try {
  const desired = JSON.parse(readFileSync(RULESET_FILE, 'utf8'));
  validate(desired);

  const findRemote = () => {
    const match = listRulesets().find(
      (r) => r.name === desired.name && r.source_type === 'Repository',
    );
    return match ? getRuleset(match.id) : undefined;
  };

  const existing = findRemote();
  const drifts = [];
  if (existing) collectDiff(desired, existing, '', drifts);
  else drifts.push(`ruleset "${desired.name}" is missing on remote`);

  if (checkOnly) {
    if (drifts.length > 0) {
      console.error(`DRIFT in ${relative(ROOT, RULESET_FILE)}:`);
      for (const line of drifts) console.error(`  - ${line}`);
      process.exit(1);
    }
    console.log(`OK ${relative(ROOT, RULESET_FILE)} matches remote ruleset "${desired.name}"`);
  } else {
    if (!existing) {
      ghApi(['--method', 'POST', `repos/${REPO}/rulesets`, '--input', '-'], desired);
      console.log(`Created ruleset "${desired.name}"`);
    } else if (drifts.length > 0) {
      ghApi(['--method', 'PUT', `repos/${REPO}/rulesets/${existing.id}`, '--input', '-'], desired);
      console.log(`Updated ruleset "${desired.name}" (#${existing.id})`);
    } else {
      console.log(`Already up to date: "${desired.name}"`);
    }

    const remaining = [];
    const after = findRemote();
    if (after) collectDiff(desired, after, '', remaining);
    else remaining.push('ruleset missing after apply');
    if (remaining.length > 0) {
      console.error(`Verification failed after apply:`);
      for (const line of remaining) console.error(`  - ${line}`);
      process.exit(1);
    }
    console.log(`OK ${relative(ROOT, RULESET_FILE)} matches remote ruleset "${desired.name}"`);
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
