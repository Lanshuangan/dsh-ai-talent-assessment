# AI 使用能力评估（DSH 插件）

把《我的AI使用能力评估报告》Skill 封装为 DeepSeek Harness 技能插件。安装后无需填写表格或自报等级：在对话中说出「AI 能力自测」，助手会分析当前工具中本人可见的 2026 年工作记录，按 L1 至 L4 四层能力统计实践，并生成一张中文竖版 PNG 报告。

插件开源地址：<https://github.com/Lanshuangan/dsh-ai-talent-assessment>

![示例报告（模拟数据）](assets/report-sample.png)

上图为脚本生成的示例报告，使用模拟数据，仅用于展示版式与页脚效果。

## 功能

- 读取当前工具中本人可见的 2026 年记录：Codex、DeepSeek Harness、WorkBuddy 或 Claude Code；按消息实际发生时间判断。
- 区分单次完整交付、多步协作、流程重构与团队级系统建设，按 L1–L4 生成能力等级与年度关键词。
- 生成一张包含四层能力分布、能力成长轨迹、能力表现评价、2027 寄语及等级判定依据的中文 PNG。
- 报告带编号、水印和内嵌完整性标记，可校验原图；只交付 PNG 原图，不提供可编辑文字版。
- 报告页脚固定显示「安装ai-talent-assessment，输入AI能力自测生成你的评估报告」和「报告插件开源地址：<仓库地址>」。
- 插件只向 DSH 的 `skills` 服务注册技能 `ai-talent-assessment`，不添加侧栏页面或额外工具。

## 安装

**通过插件市场（收录后）**：打开 DSH 的 **插件 → 插件市场**，搜索「AI 使用能力评估」或 `dsh-ai-talent-assessment`，安装并启用。市场会使用下文的 GitHub Release 预构建包。

**通过 GitHub Release 预构建包安装**：打开 DSH 的 **插件 → 添加插件**，粘贴：

```text
https://github.com/Lanshuangan/dsh-ai-talent-assessment/releases/download/v1.0.0/dsh-ai-talent-assessment-1.0.0.tgz
```

或在已配置的 `dsh web` 环境中执行：

```sh
dsh plugin --profile web add https://github.com/Lanshuangan/dsh-ai-talent-assessment/releases/download/v1.0.0/dsh-ai-talent-assessment-1.0.0.tgz
```

**从源码安装**：在 **插件 → 添加插件** 中选择本仓库目录，或执行 `dsh plugin add github:Lanshuangan/dsh-ai-talent-assessment`。

安装后在 **插件** 页确认「AI 使用能力评估」已启用。本插件通过 GitHub Release 的预构建包分发，不需要构建步骤或额外依赖。

## 使用

在对话中说：

> AI 能力自测

也可以说「我的AI使用能力评估报告」「我的 AI 年报」，或直接调用 `ai-talent-assessment` 技能。

默认评估本人当前工具在 2026 年 1 月 1 日至生成时刻（或 2026 年 12 月 31 日）的可见记录。需要只看当前项目时，可明确说明「只分析当前项目」。

报告生成后，可要求助手校验原始 PNG；校验通过只说明文件与内嵌摘要一致，不证明签发人或数据真实性，也不能替代原图留存。

## 数据与隐私

- 取样脚本在本机运行，不联网，不调用第三方模型；只读取当前用户可访问的记录。
- 完整记录不会由脚本上传；脱敏后的节选会交给当前会话模型分析，当前模型的数据处理方式取决于你配置的模型服务。
- 脱敏不能保证完全匿名。请只在本人主动发起评估时使用，并遵守所在组织的数据权限与合规要求。
- 无法覆盖未同步的云端记录、已清理记录或格式不兼容的记录；结果只反映可见样本中展现过的能力，不推断绩效、潜力或任用价值。
- 生成图片优先使用 Windows PowerShell 与系统字体；其他环境需要带 Pillow 的 Python 3 及中文字体（如 Noto Sans CJK、苹方或微软雅黑）。运行脚本需要 Node.js 18 或以上；解压 Zstandard 记录需要新版 Node.js。

## 目录

- `index.js`：向 DSH 的 `skills` 服务注册 `ai-talent-assessment` 技能 provider。
- `skill/`：技能说明、判级参考、运行说明与取样/绘图/校验脚本。
- `locale/`：中英文插件展示元数据。
- `icon.svg`：插件图标。
- `assets/`：插件市场图标与模拟数据报告示例。
- `screenshots.json`：插件市场示例图声明。
- `test/`：技能注册、清单与报告页脚的自动化测试。

## 开发与测试

```sh
npm test
```

测试覆盖插件注册、包清单与展示元数据、报告页脚文案和开源地址；完整出图需要 Windows PowerShell 或带 Pillow 的 Python 环境。

## 许可

MIT
