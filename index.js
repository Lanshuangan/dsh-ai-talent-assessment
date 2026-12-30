import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const PROVIDER_NAME = 'ai-talent-assessment';
const SKILL_BODY_URL = new URL('./skill/SKILL.md', import.meta.url);
const RESOURCE_BASE = Object.freeze({
  kind: 'directory',
  path: fileURLToPath(new URL('./skill/', import.meta.url)),
});
const INVOCATION = Object.freeze({
  modelInvocable: true,
  userInvocable: true,
});
const DESCRIPTION =
  '员工自用的 AI 使用能力评估：分析当前工具中可见的 2026 年本机个人工作记录，按 L1–L4 统计实践并生成单张中文 PNG 报告，支持校验原图。';
const CANDIDATE = Object.freeze({
  name: PROVIDER_NAME,
  description: DESCRIPTION,
  invocation: INVOCATION,
  provider: PROVIDER_NAME,
  source: 'custom',
  resourceBase: RESOURCE_BASE,
  rank: 300,
  locator: SKILL_BODY_URL,
});

const provider = {
  name: PROVIDER_NAME,
  list() {
    return Promise.resolve([CANDIDATE]);
  },
  async get() {
    return {
      name: PROVIDER_NAME,
      description: DESCRIPTION,
      invocation: INVOCATION,
      provider: PROVIDER_NAME,
      source: 'custom',
      resourceBase: RESOURCE_BASE,
      content: await readFile(SKILL_BODY_URL, 'utf8'),
    };
  },
};

export const name = 'ai-talent-assessment';
export const inject = ['skills'];

export function apply(ctx) {
  // Return the registration's disposer so unloading the bundle removes the
  // provider instead of leaving a stale skill behind in the live registry.
  return ctx.skills.registerProvider(() => provider);
}
