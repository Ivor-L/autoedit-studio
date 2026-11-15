---
name: 口播自动剪辑
description: 用户要剪辑口播视频、查剪辑进度、打开剪映，管理预设 / 动效组，或想从参考视频 / 链接拆解剪辑手法时使用。工具来自“口播剪辑引擎”。
---

# 口播自动剪辑

工具（MCP 服务“口播剪辑引擎”）：`list_presets`、`get_preset`、`submit_edit`、`list_jobs`、`get_job`、`extract_preset`、`get_extraction`、`list_groups`、`get_group`、`create_preset`、`update_preset`、`delete_preset`、`update_group`、`delete_group`、`list_material_folders`、`search_materials`、`add_material`、`open_jianying`。

## 概念
- **动效**：一种剪辑手法（组件 + 样式 + 什么时候用）。
- **动效组**：从一条参考视频拆解出来的一批动效；官方也有两组。
- **预设**：基础风格（`serif` 衬线 / `default` 黑体：字体、字幕、剪映导出）+ 若干动效组。剪辑时选的是预设。
- 官方预设、官方动效组不能改、不能删。

## 剪一条口播
1. 拿到视频的本机绝对路径（用户拖进对话的附件、或用户说的文件）。
2. 选预设：用户没指定就 `list_presets`，按内容推荐一个（财经 / 科技 / 新闻 → 小Lin说；美业 / 生活方式 / 观点 → 衬线审美；也可用用户提炼的预设），拿不准就问一句。
3. 配图来源 `material_source`：用户没提就用 `none`（只用文字动效，最快）。用户要配图时：`stock` 网络图库实拍图和 B-roll 视频、`ai` AI 氛围图和示意 B-roll、`mine` 从「我的素材」按标签挑（可给 `material_folder_id` 限定文件夹）。用了任何配图来源时，小Lin说预设还会在引用报道、公告时自动找真实原文截图并高亮（找不到就不用，不会编造）。
   产出 `output`：默认 `draft` 只出剪映草稿（最快，约为两者都出的一半时间）；用户要直接能发的视频用 `video`，都要用 `both`。
   `submit_edit`，告诉用户任务已排队、大概几分钟，可以在「智能剪辑」页看进度。不要连续轮询 `get_job`；用户问进度时再查。
4. 完成后用 `get_job` 告诉用户：成片路径、剪映草稿名、用了哪些组件。用户要去剪映改就 `open_jianying`（草稿在“本地草稿”最上面）。
5. 失败时把 `error` 用一句话讲清楚，给出能做的下一步（换预设、重新提交、检查视频）。

## 拆解参考视频
- 用户给参考视频路径或公开链接（小红书 / 抖音 / B 站）→ `extract_preset`；约 1–2 分钟后 `get_extraction`，向用户总结拆出的动效，告诉用户动效组在「预设 → 动效组」里。
- 拆完问用户要不要组成预设：`create_preset`（可和官方动效组混搭，基础风格按内容选 serif / default）。
- 参考视频只用于研究风格，不作为成片素材。

## 管理预设和动效组
- `get_preset` 返回丰富度 `richness`（0–100、各类动效覆盖）。分数低时按 `suggestions` 建议补哪类动效组：有现成的就提议加入（`update_preset`；官方预设不能改，就新建一个带上它的），没有就建议去拆解对应类型的视频。
- 改名、换动效组、换基础风格 → `update_preset`（`group_ids` 传完整的新列表）。
- 动效组里某个动效不想要 → `get_group` 找到动效 id，`update_group` 的 `remove_effect_ids`。
- 删除预设 / 动效组前先和用户确认；删动效组会从用到它的预设里移除。

## 我的素材
- 用户自己的图片 / 视频，按文件夹放，上传后自动打标签（主体、场景、景别、色调、适用内容、横竖屏）。
- 找素材 → `search_materials`；把本机文件加进去 → `add_material`（可指定 `folder_name`，不存在会新建）。
- 想让剪辑用上这些素材：`submit_edit` 时 `material_source` 选 `mine`。

## 注意
- 引擎没运行（工具连不上）时，告诉用户在 auto-edit-lab 目录执行 `python3 -I tools/engine.py`。
- 剪映里的字体、音效只在剪映里使用和导出。
