import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as plugin from '../index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { layout, INSTALL_TEXT, REPO_URL, REPO_LABEL } = require(
  path.join(root, 'skill/scripts/layout.cjs'),
);
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));

test('registers the bundled ai-talent-assessment skill provider', async () => {
  let factory;
  let disposed = false;
  const dispose = () => { disposed = true; };
  const ctx = {
    skills: {
      registerProvider(fn) {
        factory = fn;
        return dispose;
      },
    },
  };
  const cleanup = plugin.apply(ctx);
  assert.equal(plugin.name, 'ai-talent-assessment');
  assert.deepEqual(plugin.inject, ['skills']);
  assert.equal(typeof factory, 'function');
  assert.equal(cleanup, dispose);
  cleanup();
  assert.equal(disposed, true);

  const provider = factory();
  assert.equal(provider.name, 'ai-talent-assessment');
  const listed = await provider.list();
  assert.equal(listed.length, 1);
  assert.equal(listed[0].name, 'ai-talent-assessment');
  assert.equal(listed[0].source, 'custom');
  assert.equal(listed[0].resourceBase.kind, 'directory');
  assert.equal(path.resolve(listed[0].resourceBase.path), path.join(root, 'skill'));

  const skill = await provider.get();
  assert.equal(skill.name, 'ai-talent-assessment');
  assert.equal(skill.resourceBase.kind, 'directory');
  assert.equal(skill.content, await readFile(path.join(root, 'skill/SKILL.md'), 'utf8'));
  assert.match(skill.content, /^---\r?\nname: ai-talent-assessment\r?\n/);
  assert.match(skill.content, /2026 年/);
});

test('is an installable DSH bundle with localized display metadata', async () => {
  assert.equal(pkg.name, 'dsh-ai-talent-assessment');
  assert.equal(pkg.version, '1.0.1');
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml');
  assert.equal(pkg.engines.dsh, '^0.4.0-rc.1');
  assert.equal(pkg.repository.url, `git+${REPO_URL}.git`);
  for (const file of [
    'index.js',
    'cordis.patch.yml',
    'icon.svg',
    'locale/zh.json',
    'locale/en.json',
    'assets/icon-180.png',
    'assets/report-sample.png',
    'screenshots.json',
    'README.md',
    'LICENSE',
  ]) {
    await stat(path.join(root, file));
  }

  const zh = JSON.parse(await readFile(path.join(root, 'locale/zh.json'), 'utf8'));
  const en = JSON.parse(await readFile(path.join(root, 'locale/en.json'), 'utf8'));
  for (const locale of [zh, en]) {
    assert.ok(locale.meta.title);
    assert.ok(locale.meta.description);
    assert.doesNotMatch(locale.meta.description, /L1.?L5|90\s*个自然日|last 90/i);
  }
  assert.match(zh.meta.description, /AI 能力自测/);
  assert.match(zh.meta.description, /2026/);
  assert.match(zh.meta.description, /L1–L4/);
  assert.match(en.meta.description, /AI 能力自测/);

  const patch = await readFile(path.join(root, 'cordis.patch.yml'), 'utf8');
  assert.match(patch, /- id: ai-talent-assessment-2026\r?\n\s+name: dsh-ai-talent-assessment/);

  const screenshots = JSON.parse(await readFile(path.join(root, 'screenshots.json'), 'utf8'));
  assert.deepEqual(screenshots, ['assets/report-sample.png']);
  assert.ok(pkg.files.includes('assets'));
  assert.ok(pkg.files.includes('screenshots.json'));
});

test('keeps the requested installation line and open-source address in the footer', () => {
  assert.equal(INSTALL_TEXT, '安装ai-talent-assessment，输入AI能力自测生成你的评估报告');
  assert.equal(REPO_LABEL, '报告插件开源地址：');
  assert.equal(REPO_URL, 'https://github.com/Lanshuangan/dsh-ai-talent-assessment');

  const fixture = {
    id: 'AI-20261230-ABCDEF12',
    demo: true,
    source: 'DeepSeek Harness',
    alias: '',
    highest: 'L3',
    score: 'L3.4',
    title: '流程重构',
    evaluation: '你能重新设计完整流程，明确 AI 的职责和人的判断边界。',
    wish: '愿你把个人的好方法，变成更多人也能掌握的能力。',
    classified: 5,
    counts: { L1: 2, L2: 1, L3: 2, L4: 0 },
    level: 'L3',
    total: 5,
    workSessions: 4,
    activeDays: 3,
    progress: [null, null, 'L1.0', 'L1.1', 'L2.0', 'L2.0', 'L2.1', 'L3.0', 'L3.1', 'L3.2', 'L3.3', 'L3.4'],
    to: '2026-12-31',
    project: false,
    partial: false,
  };
  const page = layout(fixture);
  const footer = page.ops.filter((op) => op[0] === 'text' && op[3] >= 2300);
  const install = footer.find((op) => op[7] === INSTALL_TEXT);
  const repo = footer.find((op) => op[7] === REPO_LABEL + REPO_URL);
  const id = footer.find((op) => op[7] === fixture.id);

  assert.ok(install, 'installation line missing from footer');
  assert.ok(repo, 'open-source address missing from footer');
  assert.ok(id, 'report id missing from footer');
  assert.deepEqual([install[2], install[3], install[4]], [66, 2322, 20]);
  assert.deepEqual([repo[2], repo[3], repo[4]], [66, 2354, 18]);
  assert.ok(page.h > repo[3] + repo[4], 'footer must remain inside the page');
  assert.ok(install[2] + 790 < id[2] || install[3] !== id[3], 'footer lines must not collide');
});
