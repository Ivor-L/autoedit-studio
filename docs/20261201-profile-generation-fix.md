# 画像生成修复说明（交给实现方）

> 2026-12-01。用户已定：**画像生成走服务端，创建后自动生成，直接扣费，不弹报价**。
> 适用分支：三仓库 `feat/nexcut-iteration-complete-20261201`。依据：迭代设计 §3（`20261201-iteration-design` worktree 的 `docs/20261201-nexcut-iteration-design.md`）。

## 1. 现状问题（代码核对）

1. 生成入口断了：`ProfileEnhancement.tsx`、`ProfileStyleSetup.tsx` 在前端没有任何引用；`ProfileEditor.tsx` 点「创建画像」只是 `saveProfile(input)` 原样保存。
2. 字段存错：「方向一句话」写进 `positioning.identity`（我是谁）；「期望调性」选项写进 `positioning.format`，和「内容形式」混在一个字段。
3. 后端占位：`services/nexcut_profiles.py` 的 `sync_direction` 在受众为空时写入「对此内容方向感兴趣的人（推断待确认）」，推荐会当真使用。
4. 新画像没有雷达关键词和对标达人，「为你推荐」必然报 `DISCOVERY_NO_SOURCES`。
5. 内容工厂页头仍有「内容方向」（`DiscoveryWorkspace.tsx`），和画像是两份数据，非默认画像下互相覆盖。

## 2. 目标结构（对齐 Easel 六块 + NexCut 两块）

每项是 `Sourced`（`text` + `source: user | link | inferred | review`）。用户填的保持 `user`；生成的标 `inferred`，有主页作品依据的标 `link`。

| 块 | 字段 | 用户填 | 生成 |
|---|---|---|---|
| 身份 | `direction`（方向一句话）、`positioning.identity`（我是谁）、`positioning.differentiation`（差异化）、`positioning.resources`（优势/经历） | direction、resources | identity、differentiation |
| 受众 | `positioning.audience`（核心人群）、`audiencePains[]`、`audienceInterests[]` | — | 全部 |
| 风格 | `positioning.tone`（调性，新字段）、`style.openings[]`（2–3 个开头模板）、`style.rhythm`、`style.signatures[]`、`styleId`（写作风格资产） | tone、styleId | openings、rhythm、signatures |
| 平台 | `platforms[]`、`positioning.format`（只放内容形式）、`homepageLinks`、`platformNotes{平台: Sourced}` | platforms、format、homepageLinks | platformNotes |
| 偏好红线 | `boundaries[]`（不做的）、`compliance[]`（合规底线） | boundaries | compliance（按赛道补，如财经、健康、医美） |
| 内容支柱 | `positioning.pillars[]`（3–5 个） | — | 生成 |
| 采集来源 | `sources.keywords[]`（约 10 个）、`sources.creators[]`（对标达人搜索词） | — | 生成 |
| 经验记忆 | `memory[]` | — | 新建时为空 |

新增字段全部可选、向后兼容；旧客户端不发这些字段时保持原值。

## 3. 后端改动（NexSkill）

1. **Schema**（`nexcut_iteration_schemas.py`）：`ProfileInput.direction` 已存在，表单的「方向」改写到这里；`Positioning` 增加 `differentiation`、`tone`；`ProfileInput` 增加 `audiencePains`、`audienceInterests`、`style`、`platformNotes`、`compliance`、`generation`（只读：`status / jobId / at / error`）。
2. **一次性数据修正**（幂等、只动新画像）：`identity.source == "user"` 且 `direction` 为空的非默认画像，把 `identity` 移到 `direction`、清空 `identity`；`format` 里属于调性选项（专业严谨、轻松幽默、亲切日常、犀利吐槽、治愈温暖、干货实用）的词移到 `tone`。默认画像（小蚁映射）不动。
3. **新接口 `POST /api/nexcut/profiles/{id}/generate`**，body `{ idempotencyKey }`：
   - 服务端内部按画像现状组装阶段并**立即准入**（复用 `nexcut_profile_enhancement.quote/admit` 的逻辑，不返回报价给前端）：
     - 已有账号且有主页链接：`homepage_*`（`nexcut_radar_fetch`）+ `asr_*`（`nexcut_asr:qwen3-asr-flash-filetrans`，按实际分钟）
     - `plan`：扩展为「画像生成」，见第 4 条（`nexcut_content_direction_plan`）
     - `suggest`：关键词与对标达人（`nexcut_radar_suggest`）
     - 新增 `collect`：用生成的关键词立即采集一次雷达（`nexcut_radar_fetch`，复用现有雷达执行逻辑）
   - 余额不足：返回 402，同时把 `generation = { status: "credits" }` 记到画像；不跑任何阶段。
   - 同一 `idempotencyKey` 重复调用返回同一任务；已有进行中的生成任务时返回该任务，不重复扣。
   - 失败可用现有 `/enhance/jobs/{jobId}/retry` 重试，已完成阶段不重复扣。
4. **画像生成提示词**（替换 enhancement 里 `plan` 阶段的 `DirectionInput` 输出）：
   - 输入：用户填写的全部字段（不可信参考数据）+ 主页作品转写（如有，最多 5 篇）。
   - 输出严格 JSON，字段同第 2 节「生成」列；每项给出 `grounded: true/false`（是否有主页作品依据）。
   - 规则：不编造粉丝量、数据、案例、账号 ID 或链接；`creators` 只给搜索词；红线只补合规类，不替用户加「不做」的选题。
   - 服务端严格校验（长度、条数），不合格整段丢弃并记错误，不写半截。
5. **`apply()` 写回规则**（沿用现有思路）：字段为空，或仍是上次生成且用户没改过（`source == inferred` 且等于 baseline）才写入；`grounded` 的标 `link`，其余标 `inferred`；写回后 `revision + 1`，并 `sync_direction`。
6. **删掉 `sync_direction` 的占位受众**。`DirectionInput.audience` 改为可空；推荐接口在 `generation.status` 为 `queued/processing` 时返回 `409 PROFILE_GENERATING`（前端显示「画像生成中」），不要用空受众去推荐。
7. **通知**：生成完成或失败发一条现有类型的通知，目标是该画像。

## 4. 桌面端改动

1. **表单**（`ProfileEditor.tsx`，在用户简化后的版本上改）：「方向」写 `direction`；「期望调性」写 `positioning.tone`；不再写 `identity`。
2. **创建后自动生成**：`saveProfile` 成功后立即调 `profiles.generate(id, idempotencyKey)`，不弹报价。返回 402 时画像照常建好，画像卡和详情显示「积分不足 · 充值 / 重试」。
3. **画像详情按第 2 节分块展示**：生成中显示进度（采集主页 → 转写 → 生成画像 → 推荐关键词 → 采集素材）；`inferred` 项带浅色「推断」标，可就地修改（改后变 `user`）或删除；按钮「重新生成」同样直接扣，只覆盖未被用户改过的推断项。
4. **已有账号**：主页转写进入画像语料后，在画像详情给「用主页作品提炼写作风格」，走现有本机提炼并把结果绑到 `styleId`。
5. **删掉孤儿组件的报价界面**：`ProfileEnhancement.tsx` 的报价流程不再需要，进度展示逻辑可以并入详情；`ProfileStyleSetup.tsx` 不用就删掉。
6. **去掉内容工厂页头「内容方向」**（`DiscoveryWorkspace.tsx`），推荐、日历都读当前画像；「为你推荐」在画像生成中显示「画像生成中，完成后自动有推荐素材」。

## 5. 验收

- 新建全新起号画像：保存后立即在列表出现；后台自动生成；完成后受众、我是谁、差异化、支柱、开头模板、平台要点、合规、关键词、对标达人都有内容并标「推断」；随后自动采集一次，「为你推荐」可以直接出题，不再提示「请先采集」。
- 已有账号带主页：额外完成主页采集和转写，相关字段标「从主页分析」，并出现「用主页作品提炼写作风格」。
- 余额不足：画像建好，显示「积分不足」，充值后点重试只跑未完成阶段。
- 重复点创建或断网重试：只有一个生成任务、只扣一次。
- 用户改过的字段，重新生成后不被覆盖。
- 「对此内容方向感兴趣的人（推断待确认）」这句话在任何数据里都不再出现。
- 调性与内容形式分开存储、分开显示。
- 后端：新接口 402 / 幂等 / 重试不重复扣 / 写回规则 / 数据修正幂等 的测试；前端：创建→自动生成→详情展示→改推断项→重新生成 的用户路径测试。
