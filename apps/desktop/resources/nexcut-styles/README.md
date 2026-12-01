# 内置写作风格

NexCut 自带的写作风格，启动后第一次打开写作风格列表时，放进用户的 `~/Documents/NexCut/写作风格/<name>/profile.json`（见 `electron/main/nexcut-local.ts` 的 `seedBuiltinStyles`）。用户删掉的不会再放回来；`version` 变大时更新还没被用户重新提炼过的那份。

每个文件只有提炼结果（六个 Writing DNA 字段 + 一句话概括），不带任何原文样稿。

| 文件 | 风格 | 来源（2026-11-25 提炼） |
|---|---|---|
| `ai-blogger.json` | AI 博主 | 4 位 AI 工具/科技博主的 13 条口播 |
| `finance.json` | 财经博主 | 2 位财经知识博主的 6 条口播 |
| `womens-growth.json` | 女性成长 | 2 位女性成长/职场成长博主的 8 条口播 |
| `opinion.json` | 个人观点速评 | 2 位个人观点评论博主的 7 条口播 |

提炼方法：公开视频的口播用本机语音识别转成逐字稿，按 writing-dna 的六个维度归纳同类博主共通、可迁移的写法；不写入任何博主的名字、口头禅、栏目名或原文句子，逐字稿不入库。
