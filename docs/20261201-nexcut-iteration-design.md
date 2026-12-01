# NexCut 迭代设计：画像 · 选题库 · 爆款拆解 · 创作流程 · 数据复盘

> 2026-12-01。基于 `release/nexcut-combined-20261130`（桌面端 `039c00a`、后端同名分支）只读核对。
> 参考项目：Easel（`~/Desktop/软件开发/Easel-main`，Apache-2.0）、yanhua1010/self-media-content-workflow（MIT，下称 SMCW）。
> 与 `20261130-nexcut-plan-v2.md` 的关系：v2 的 P1 主流程保持不变；v2 §4.4 的两条写稿链路由本文 §6 统一取代：写稿改由本机 agent 按五步执行、代码兜底；v2「作品页三张卡」由 §6.7 步骤条 + 停靠会话取代；本文新增画像、选题库、爆款拆解、内容回流、发布复盘五块，并调整 v2 P2 的「侧栏 作品/选题」。

---

## 0. 一页结论

| 模块 | 做什么 | 主要借鉴 | 优先级 |
|---|---|---|---|
| 画像 | 多画像；一个画像管齐定位、风格、采集来源、推荐节奏、默认口播配置、经验记忆；3 步引导 | Easel 画像 + 引导；SMCW 风格学习 | **P1** |
| 选题库 | 「我的作品」改成按画像隔离的三列看板：待做 / 进行中 / 已完成 | Easel 看板（补上 id 关联和去重）；SMCW 选题字段 | P2 |
| 爆款拆解 | 不单开入口：贴链接后直接拆（沿用 TikHub 抓取 + Qwen 云端转写 + LLM 拆解，去掉规则版），卡片显示拆解中、拆好才可用；点卡片看拆解详情；灵感即「待做」卡，仿写即从灵感建作品 | Easel 六段拆解；SMCW「可复用模式 vs 不可归因因素」 | P2 |
| 选题 → 标题和正文；作品页 | 本机 agent（用户可切模型）按五步写：定角度和背书 → 按 DNA + 本人原文写正文 → 体检 → 只改命中处 → 按平台出标题 / 封面字 / 开头；本地检查工具 + App 复核兜底；默认一版、问而不卡。作品页改为步骤条（选题 → 文案 → 口播 → 剪辑 → 封面 → 发布）+ 右侧停靠会话，按钮即在会话里发起 | writing-dna 写正文；dbskill 角度、开头、标题和体检；Easel 代码校验；SMCW 兑现和证据边界 | P0 |
| 内容回流 | 改稿差异学习、选题去重、我的模板 | SMCW 风格学习晋级规则 | P2–P3 |
| 发布复盘 | 标记发布 → 公开数据/截图采集 → 同类基线 → 六类结论 → 写回画像 | SMCW 复盘口径 | P3 |

**为什么画像排在选题库前面**：选题、日历、作品、推荐、复盘全部要挂在画像下面；先有画像 id，后面的模块才不用返工。

**从参考项目里不学的东西**：Easel 的选题 / 拆解 / 日历之间靠复制文本、内容库不回流；Easel 的 10 平台自动发布（风控风险）；SMCW 的 5 个强制确认点（与「直接跑完」偏好冲突）；两者的 Markdown 台账形态。

---

## 1. 现状（代码核对）

### 1.1 配置散在四处

| 位置 | 内容 | 存储 |
|---|---|---|
| 内容工厂页头「内容方向」`DirectionEditor.tsx` | name/identity/audience/valueProposition/goal/platform/format/resources/boundaries/pillars/keywords/styleName | 后端 `nexcut_content_directions`，**`user_id unique`**（一人一个方向），修订存 `nexcut_direction_revisions` |
| 「找灵感」雷达 `RadarPanel.tsx` / `RadarDialogs.tsx` | 关键词 ≤20、达人 ≤30、平台、schedule、transcriptionMode | 后端 `XiaoyiCollectionConfig`（**与小蚁小程序共用**，`services/nexcut_discovery.py:83`） |
| 自动化 `AutomationEditor.tsx` | 频率、每次选题数、每次/日/月积分与请求上限、通知 | `nexcut_automation_configs`，`user_id unique`；面板疑似未挂到界面 |
| 我的资产 → 写作风格 `StylesPage.tsx` | writing-dna 六字段 `profile.json` | 本机 `~/Documents/NexCut/写作风格/<名>/` |

方向保存时已能同步关键词到雷达（`applyRadarKeywords`），方向里引用 `styleName`；`direction_state` 还会从小蚁 `XiaoyiProfile` 预填建议值。即：**概念上已经是一个画像，只是被拆成四个入口、且只能有一份**。

### 1.2 内容实体

- 作品 `ContentProject`（本机 `store.ts`）：`inspirationId / recommendationId / topicBrief / calendarEntryId / scriptId / avatarId / presenterJobId / editJobId / publishCopy …`。状态不落字段，由 `contentModel.ts:118 pipelineStages` + `:146 ideaStatus` 推导：`new → scriptDraft → scriptReady → presenter{Running,Failed,Ready} → edit{Running,Failed} → finished`。
- 推荐选题 `nexcut_topic_candidates`：feedback `none/saved/dismissed/selected`，批次挂 `direction_id + direction_revision`。
- 日历 `nexcut_calendar_entries`：已有 `direction_id`（可空）、`projectId`、`recommendationId`。
- 灵感 `XiaoyiInspiration`：含转写和 `analysis{hook, structure, learnable, dependencies}` 及互动数。贴链接走 TikHub 按分享链接取详情（无需登录），`analysis` 由 `analyze_copy()` 规则生成、不调模型（`services/xiaoyi_collection.py:998`），结论不可靠，§5 废弃。
- 注意：后端已有 `nexcut_breakdown_requests` 表，含义是「用户申请把参考视频做成官方动效预设」，**与本文的爆款拆解不是一回事**；本文的拆解不建新表，存在灵感的新字段里，新计费 key 用 `nexcut_inspiration_*`。

### 1.3 现有计费 key（`services/credit_consumption.py:34-38`）

`nexcut_radar_suggest`、`nexcut_radar_fetch`、`nexcut_script_generate`、`nexcut_content_direction_plan`、`nexcut_topic_recommend`、`nexcut_topic_reangle`、`nexcut_content_calendar_plan`。v2 另预留了 `nexcut.script*`、`nexcut.publish:risk`。本文新 key 沿用下划线风格，落地前与 v2 的点号风格统一成一种。

---

## 2. 设计原则

1. **按画像隔离**：选题、日历、作品、推荐、复盘都带 `profileId`；切换画像 = 切换整个工作上下文。
2. **用 id 关联，不复制文本**：选题 ↔ 作品 ↔ 日历 ↔ 拆解 ↔ 发布记录双向可查（Easel 的反例：「排期」是把标题正文复制一份）。
3. **先确定性基线，再 AI 增强**：建画像、复盘先秒出能用的结果，AI 部分后台跑、不阻塞。例外是爆款拆解：规则版结论不可靠，宁可显示「拆解中」等 LLM 结果（§5）。
4. **LLM 做判断，代码定阈值并留痕**：时长、禁用词、相似度、基线分位数用代码算；LLM 只做归纳和改写；不过就返工一次。
5. **确认点只留两处**：选题进入作品时（方向）、发布前检查。其余直接跑完；必须的缺失信息用问答卡追问（如画幅），能推断就不问。
6. **每个能力有降级**：抓不到就让用户粘贴；没有播放量就用可得指标；没有口播就交付文案 + 分镜。
7. **付费先报价、按阶段计费**：复合流程按阶段挂 key，扣费失败返回 402 且不触发后续阶段，回调幂等。例外：贴链接拆解不报价、直接扣（§5.4）。
8. **界面极简**：无说明文字；卡片悬停出操作；新增入口放右上角弹窗；视频悬停才播；主按钮固定栏底。

---

## 3. 模块一：画像（P1）

### 3.1 概念

**画像 = 一个账号人设**，可跨多个平台。一个 NexCut 账号可以有多个画像（如「财经口播号」「个人成长号」）。写作风格、数字人、预设仍是「我的资产」里的可复用资产，画像只引用它们。

### 3.2 数据模型

```ts
interface CreatorProfile {
  id: string;
  name: string;                     // 画像名，侧栏显示
  revision: number;
  platforms: string[];              // 抖音/视频号/小红书/B站…
  stage: "new" | "existing";        // 全新起号 / 已有账号
  homepageLinks: Record<string, string>;
  positioning: {                    // 即现在的 ContentDirectionInput（去掉 keywords/styleName）
    identity: Sourced; audience: Sourced; valueProposition: Sourced; goal: Sourced;
    format: Sourced; resources: Sourced; pillars: string[];
  };
  boundaries: Sourced[];            // 红线：每个环节强制加载
  styleId: string | null;           // 引用写作风格资产
  sources: {                        // 原雷达配置
    keywords: string[]; creators: RadarCreator[]; platforms: string[];
    transcriptionMode: "server" | "local";
  };
  automation: AutomationInput;      // 原自动化配置，按画像
  defaults: { avatarId?: string; presetId?: string; editChoices?: EditChoices };
  memory: MemoryEntry[];            // 经验记忆，见 3.6
  createdAt: string; updatedAt: string;
}
interface Sourced { text: string; source: "user" | "link" | "inferred" | "review"; }
```

`source` 来源标注借自 Easel（`[用户自述] / [链接分析] / [推断待确认]`）：界面上 `inferred` 显示为浅色「待确认」，用户改过即变 `user`。防止 AI 猜测被当作事实一路传下去。

### 3.3 入口与界面

- **侧栏顶部「当前画像」切换器**（形态同账号切换）：显示当前画像名；下拉列出全部画像 + 「新建画像」「管理画像」。切换后内容工厂所有页面刷新为该画像的数据。
- **画像页**（从切换器「管理画像」进入，也可放在「我的资产」第一个 tab）：左侧画像列表，右侧单页分区，无说明文字：
  1. 定位（身份 / 受众 / 价值 / 目标 / 内容支柱）
  2. 风格（当前风格卡 + 更换；可直接新建提炼）
  3. 红线
  4. 采集来源（关键词 chips、对标达人、平台）——原「找灵感」里的配置迁到这里，「找灵感」只保留采集结果和「立即采集」
  5. 推荐节奏与积分上限——原自动化面板
  6. 默认口播（数字人、预设、剪辑选项）
  7. 经验记忆（见 3.6）
- 内容工厂页头的「内容方向」按钮去掉（改为点切换器进画像页）。
- 画像数量上限先定 5 个（待产品确认，见 §11）。

### 3.4 新建引导（右上角「新建画像」弹窗，3 步）

| 步骤 | 字段 | 必填 |
|---|---|---|
| 1 你是谁 | 画像名；平台 chips；全新起号 / 已有账号 | 画像名 |
| 2 做什么 | 方向一句话；优势或经历；目标 chips（涨粉/变现/个人品牌/引流）；已有账号则每个平台贴主页链接 | 方向 |
| 3 风格和红线 | 风格三选一：内置风格 / 上传样稿 / 从我的主页作品提炼（仅已有账号）；调性 chips；红线 | 无 |

完成流程（借 Easel `api_profile_build` 的「基线 + 后台增强」）：

1. 点「完成」→ **立即**用表单写出基线画像（确定性，不花积分），切换到新画像，可马上使用。
2. 后台增强（单独报价，按钮上显示预计积分，可跳过）：
   - 已有账号：用雷达现有的「贴主页链接」能力拉最近 N 条作品 → 转写（走引擎当前转写后端，当前包为 Qwen 云端，先报价） → ① 从自己的口播提炼写作风格（本机 writing-dna，结果存为新风格资产并挂到画像） ② 推荐关键词和对标达人（`/radar/suggest`） ③ 补全定位（`/direction/plan`），补全的字段标 `link`/`inferred`。
   - 全新起号：只做 ② ③，定位补全字段标 `inferred`。
3. 增强完成发通知 + 画像页字段更新；失败不影响基线。

降级：主页抓取失败 → 提示粘贴 3–5 条代表作链接或文案；仍没有 → 只基于表单推断并标「待确认」。**绝不臆造粉丝量、数据。**

### 3.5 按环节加载画像（解决 v2 §4.2 的「整包 4,200 字」）

| 环节 | 加载 | 不加载 |
|---|---|---|
| 选题推荐 / 换角度 | 定位、支柱、红线、记忆中「选题」类条目 | 风格细节 |
| 写正文（§6 ②） | 风格四段（language/structure/cognitive/writing DNA）+ 示范原句、受众、红线、记忆中「表达」类条目 | visualStyleGuide、materialStrategy、采集来源 |
| 标题封面开头（§6 ⑤） | 平台、受众、记忆中「包装」类条目 | 风格长文 |
| 剪辑 | 默认预设、visualStyleGuide | 文字风格 |
| 发布前检查 | 红线、平台 | 其余 |

风格放系统提示词作为可信写手设定（v2 已定）；红线在所有环节作为硬约束。

### 3.6 经验记忆

```ts
interface MemoryEntry {
  id: string;
  kind: "topic" | "expression" | "packaging" | "editing" | "avoid";
  text: string;                      // 一条可复用的认知，不是流水账
  stage: "observed" | "testing" | "kept" | "stopped";
  evidence: { type: "edit-diff" | "review" | "user"; refId: string; at: string }[];
  confirmedByUser: boolean;
}
```

- 来源三种：改稿差异（§7.1）、数据复盘（§9）、用户直接写。
- **晋级规则（借 SMCW `style-learning.md`）**：单次信号只记 `observed`；同类信号在同平台 ≥3 篇出现 → 进入待确认；用户点确认才变 `kept` 并开始注入提示词。用户说「以后都这样」可直接 `kept`。连续失败且换过包装的模式 → `stopped`（作为避免项注入）。
- 待确认条目在画像页「经验记忆」分区显示小红点，不弹窗打断。

### 3.7 后端改动与迁移

新表 `nexcut_creator_profiles`（id, user_id, name, revision, input_json, created_at, updated_at, deleted），修订表沿用现有 revision 模式。

| 现有 | 改动 |
|---|---|
| `nexcut_content_directions.user_id unique` | 去掉 unique，加 `profile_id`；或直接由画像表承载定位，方向表只做兼容视图 |
| `XiaoyiCollectionConfig`（与小蚁共用） | **默认画像继续读写这一行**，保证小蚁小程序不受影响；其他画像的采集来源存画像表 |
| `nexcut_automation_configs.user_id unique` | 改为 `(user_id, profile_id)` 唯一；积分上限在账号层另设总闸 |
| `nexcut_topic_batches` / `nexcut_calendar_entries` / 灵感 | 加可空 `profile_id`，空 = 默认画像 |
| 接口 | 所有 `/api/nexcut/*` 内容接口接受 `profileId`（请求头 `X-Nexcut-Profile`），缺省 = 默认画像，旧客户端行为不变 |

迁移：每个已有用户生成一个「默认画像」= 现有方向 + 现有雷达配置 + 现有自动化 + 本机当前风格；本机作品 `ContentProject` 补 `profileId = 默认画像`。表结构变更走人工 review，迁移脚本可重入。

### 3.8 计费

| featureKey | 场景 |
|---|---|
| 复用 `nexcut_content_direction_plan` | 定位补全 |
| 复用 `nexcut_radar_suggest` | 关键词/达人建议 |
| 复用 `nexcut_radar_fetch` | 拉自己主页作品 |
| 复用 `nexcut_asr:qwen3-asr-flash-filetrans` | 转写自己作品（按分钟；Whisper 本机版不计费） |

风格提炼在本机 agent 跑，不走后台计费。增强流程是复合流程，按以上阶段分别报价扣费。

---

## 4. 模块二：选题库（P2）

### 4.1 三列

「我的作品」页改为当前画像的看板：

| 列 | 归属规则 |
|---|---|
| **待做** | 推荐里 `saved` 的选题；灵感（拆解中的也显示在这一列，但拆好前不可拖拽、不能开始做）及从拆解另存的想法；手动新建的想法；日历中尚未生成的条目；已建作品但 `ideaStatus = new` |
| **进行中** | `scriptDraft / scriptReady / presenter* / edit*`（含失败，卡片显示失败标记 + 悬停重试） |
| **已完成** | `finished`，或用户手动拖入；后续 §9 加「已发布」角标 |

- 状态默认由 `ideaStatus` 推导，作品只新增两个字段：`manualStatus?: "done"`（手动完成）、`archived?: boolean`（从看板隐藏）。
- 拖拽：待做 → 进行中 = 建作品并打开作品页；任意 → 已完成 = 设 `manualStatus`。
- 推荐里的 `dismissed` 不进看板；`selected` 由对应作品代表，不重复出卡。

### 4.2 统一条目与 id 关联

看板卡是一个视图模型，不新建存储：

```ts
type TopicCard =
  | { kind: "candidate"; id: string; brief: TopicBrief }        // 云端推荐
  | { kind: "inspiration"; id: string }                         // 灵感
  | { kind: "idea"; id: string; text: string; brief?: TopicBrief } // 手动想法，或收藏的拆解选题（带结构化选题）
  | { kind: "calendar"; id: string }                            // 日历未生成条目
  | { kind: "project"; id: string };                            // 已建作品
```

作品增加 `origin: { kind, id }`，所有来源都能反查；日历条目已有 `projectId / recommendationId`，补 `originKind`。

### 4.3 卡片字段（借 SMCW `topic-pool-template.md`，只取有用的）

- 已有：角度、理由、大纲、`missingEvidence`、来源。
- 新增：`series`（所属系列/栏目，可空）、`expiresAt`（时效窗口，热点类，快过期的排前面）、`sensitive`（命中敏感赛道时的标记）。
- **不加选题评分。** Easel `skill-topic-evaluator` 的七维打分没有数据支撑（标尺里的搜索量、竞品数靠 LLM 估），给用户自选的选题打「改方向」只会添堵；账号匹配、兑现、差异化已由推荐理由、§6 ① 定角度、§4.4 去重覆盖。只取三样：敏感赛道清单（财商理财、健康养生、医美、母婴、K12、职场收入、婚恋情感）做 `sensitive` 标记，并让写稿 ⑤ 和发布前检查重点查；时效做 `expiresAt`；七维只在推荐批次内部排序用，不显示分数。等 §9 有了发布数据，再用本画像的真实表现给选题排序。
- 卡片只显示标题 + 一行角度 + 小角标（系列 / 时效剩余 / 分数）；悬停出操作：开始做、排期、忽略、换角度。

### 4.4 去重

- 新选题进入「待做」前，与本画像「进行中 + 已完成」比对（标题 + 角度的向量相似度，本机算；无向量时退化为关键词重叠）。
- 相似度超阈值：卡片显示「和《xxx》相近」，点开对比；不阻断。推荐接口请求时把近 30 天已做标题作为排除项传给后端。

### 4.5 与 v2 的关系

v2 P2 第 7 条「智能剪辑并入我的作品、侧栏分 作品/选题」改为：侧栏不再分两项，「我的作品」即选题库看板；智能剪辑产生的作品进「进行中/已完成」列，看板顶部筛选：全部 / 数字人 / 智能剪辑。

### 4.6 从推荐、采集到选题、作品的衔接

**现状的问题（代码核对）**：
- 点推荐的「做这个」会建一个带 `topicBrief` 的作品（`flows.ts projectForRecommendation`）。打开作品后，`initialCreationBrief()`（`contentModel.ts:70`）把 `topicBrief.title + angle` 拼成一段文字，填进文案栏的「创作要求」输入框。真正结构化的选题（角度、讲给谁、理由、大纲、来源、还缺的证据）只在折叠的「参考」里显示。
- 雷达采集的爆款点进去也直接建作品，「创作要求」里填的是**别人视频的原标题**（`inspirationTitle`）。这既不是选题，也不是要求。
- 结果：选题被降级成一段可随手改乱的文字，用户分不清这是「选题」还是「要求」；写稿时选题和要求混在一起传给模型。

**改法：所有来源先变成同一种「选题」，作品只认选题**

1. **统一选题对象**：沿用现有 `TopicBrief`（title / angle / audience / goal / platform / format / reason / outline / missingEvidence / sources），增加两个字段：
   - `origin: { kind: "recommendation" | "breakdown" | "idea" | "calendar"; id: string }`
   - `template?`：仿写时取自拆解的骨架

   作品的 `topicBrief` 改为必填，作品页「选题」步骤直接展示它，各字段可以就地编辑；不再生成 `initialCreationBrief`。
2. **各来源怎么变成选题**：

   | 来源 | 点击后 | 选题从哪来 |
   |---|---|---|
   | 为你推荐 | 「做这个」：建作品并开始写；「收藏」：进选题库「待做」 | 推荐本身就是 `TopicBrief`，原样带入 |
   | 爆款采集（雷达） | 卡片悬停「拆解」（§5.3）；拆好后在拆解详情的 3 个选题里点「做这个」，或点「仿写」 | 拆解出的选题转成 `TopicBrief`，`origin.kind = "breakdown"`，`sources` 指向原视频；仿写时带上 `template` |
   | 贴链接的灵感 | 同上（贴链接即拆解，§5） | 同上 |
   | 一句话想法 | 进「待做」；开始做时由写稿第 ① 步补角度、讲给谁 | `title` = 这句话，其余字段由 ① 补齐并写回 |
   | 日历条目 | 到点生产，或手动「开始做」 | 条目引用的选题 |

   **别人视频的原标题永远不会被当成我们的选题**。不拆就不能直接做，因为拆解才能产出「为你的画像」的选题。
3. **「创作要求」改成可选补充**：输入框默认留空，提示「还有什么要求（可选）」，比如时长、语气、必须提到的点。写稿时选题和要求分开传，选题是主题，要求只是附加条件。
4. **点了之后直接开始**：在推荐或拆解详情里点「做这个」，就是明确要做，建好作品后进入作品页「文案」步骤，并在会话里自动发起写稿（§6.7），不用再点一次「生成」。「收藏」只是放进「待做」，不建作品。
5. **状态联动**（§4.1）：
   - 「收藏」：推荐 `feedback = saved`，卡片在「待做」。
   - 「做这个」：`feedback = selected`，作品建立，卡片移到「进行中」。
   - 推荐或拆解选题被「忽略」：不进看板。
   - 同一个推荐、同一个拆解选题只会建一个作品（沿用现有按 `recommendationId` 去重，拆解选题按 `inspirationId + topicIndex` 去重）。
6. **换角度不另建作品**：在作品的「选题」步骤点「换角度」（沿用现有 `/topics/angles`），新角度覆盖当前选题，旧角度保留在作品历史里；文案步骤提示「选题已变，重写？」。

---

## 5. 模块三：爆款拆解，并入「粘贴链接」（P2）

### 5.1 结论

内容工厂输入框本来就能贴链接加灵感，爆款拆解直接做成这条流程本身，不单开入口：

- **贴完链接直接开始拆解**：卡片显示进度（解析中 → 转写中 → 拆解中），**拆好之后卡片才能用**。
- **抓取沿用已跑通的链路**（TikHub 按分享链接取详情，不需要用户登录），不用 Easel 那套：它是 agent 自己 web_fetch，碰到小红书登录墙就只能根据标题推断。
- **去掉规则版拆解**：现在的 `analyze_copy()` 是正则 + 关键词，结论不对，NexCut 不再展示。后端函数保留给小蚁小程序用。
- **拆解内容有固定查看处**：点卡片打开拆解详情（改造现有灵感详情）；作品页的参考区、选题来源弹窗用同一个组件显示。
- **去向**：拆好的灵感就是选题库「待做」里的一张卡；「仿写」就是现有的从灵感建作品。

### 5.2 现有链路（代码核对）

| 环节 | 现状 | 位置 |
|---|---|---|
| 入口 | 灵感输入框贴链接 → 待解析卡轮询 | 桌面 `InspirationPage.tsx:296`（`PendingLinkCard`），`cloud.ts:347` |
| 抓取 | `POST /inspirations/link` → `create_link_collection_job` → TikHub 按分享链接取详情，**无需用户登录**：抖音 `fetch_one_video_by_share_url`、小红书 `get_video_note_detail / get_image_note_detail`、视频号 `fetch_video_detail` | 后端 `routes/nexcut_content.py`、`routes/xiaoyi.py:513`、`services/xiaoyi_collection.py:940-985` |
| 转写 | 链接任务 `transcription_mode="local"` = 交给桌面引擎转写，引擎用哪个后端由安装包决定：当前内部包（combined-internal.6、qwen-internal）是 **Qwen3-ASR Flash 云端**（`qwen3-asr-flash-filetrans`，词级时间戳，按分钟计费，key `nexcut_asr:qwen3-asr-flash-filetrans`，需登录）；本机 Whisper（Apple 芯片 mlx-whisper，其他 faster-whisper）只在本机运行时版里用。已转写过的同一条内容复用，不重复扣费 | 桌面 `electron/main/nexcut-engine/bundle.ts:24-44`、`localTranscription.ts:24`；后端 `services/nexcut_asr_provider.py:25`、`services/nexcut_content.py:38`、`xiaoyi_collection.py:259` |
| 转写授权 | 现在要用户**打开灵感详情**后，在 `SourceTranscriptionConsent` 里看报价、点确认才转写；没打开就一直没有转写稿 | `InspirationDetail.tsx:95`、`ProjectPage.tsx:187`、`sourceAsrConsent.ts` |
| 拆解 | `analyze_copy()`：正则分句 + 关键词规则，产出 hook / structure / learnable / dependencies。**本次废弃（NexCut 不再展示）** | `xiaoyi_collection.py:998` |
| 评论 | 后端已封装 TikHub 评论接口（抖音 `fetch_video_comments`、小红书 `get_note_comments`、B 站、快手），链接流程目前没调用 | `services/collection_provider.py:66,76,91,101` |
| 展示 | 灵感详情页：视频 / 图片、文案、四块规则拆解；`TopicSourceLink` 以只读方式复用 | `InspirationDetail.tsx`、`TopicSourceLink.tsx:45` |

### 5.3 流程

```
贴链接（或分享文字，v2 P1 统一入口负责提取链接）
  → 解析中：现有链接任务，TikHub 取详情 + 互动数据（+ 评论前 N 条）
  → 转写中：走引擎当前后端（现为 Qwen 云端），图文笔记跳过
  → 拆解中：LLM 一次调用，输出 5.6 的 JSON
  → 拆好：卡片可用，进入选题库「待做」
画面拆解（引擎 /api/extractions：镜头、字幕、节奏）不在默认流程里，在详情页按需点。
```

- 全程在后台跑：卡片留在列表里显示阶段，用户可以离开页面；完成或失败都发系统通知（沿用现有任务通知）。
- 同一条链接重复贴：已有拆好的灵感就直接定位到那张卡，不重复扣费。
- 拖入本地视频：走同一条流程，跳过「解析中」。
- 雷达批量采集来的灵感**不自动拆**（一批几十条，费用不可控）：卡片悬停出「拆解」，点了走同一条流程。

### 5.4 计费：不确认，直接扣

用户已定（2026-12-01）：贴链接不弹报价、不确认，各阶段跑到哪扣到哪。现在转写要进详情页逐条授权，这一步也取消。

- 提交链接即视为同意本条的转写和拆解费用：转写按实际分钟数扣（`nexcut_asr:qwen3-asr-flash-filetrans`），拆解按次扣。
- 不额外设单条上限，也不在扣费前询问；只沿用转写服务现有的文件大小 / 时长硬限制，超出就进「转写失败」，提示视频太长。
- 每张拆好的卡在详情页头部显示本条实际消耗的积分，方便核对。
- 积分不足：卡片停在「积分不足」，悬停出「充值」「重试」；已完成的阶段（如抓取、转写）结果保留，重试时不重复扣。
- 扣费失败返回 402，不触发后续阶段；各阶段的回调都要幂等。
- 雷达批量灵感仍不自动拆（§5.3），用户在卡片上点「拆解」时同样直接扣、不确认。
- 原转写授权组件 `SourceTranscriptionConsent` 在链接灵感上不再出现；只读场景（`TopicSourceLink`）不受影响。

### 5.5 卡片状态

| 状态 | 卡片显示 | 悬停操作 |
|---|---|---|
| 解析中 / 转写中 / 拆解中 | 封面（取到后）+ 标题 + 阶段文字 + 进度动效；不可拖拽，不能「开始做」 | 取消 |
| 拆好 | 普通灵感卡：封面、标题、一句话（`oneLiner`）、互动数 | 开始做、排期、删除；点卡片 = 打开拆解详情 |
| 没取到内容 | 「没取到内容」 | 补充（粘贴文案或拖入视频后继续）、删除 |
| 转写失败 / 拆解失败 | 失败标记 | 重试、删除 |
| 积分不足 | 「积分不足」 | 充值、重试 |

阶段状态存在灵感上（`breakdownStatus: "fetching" | "transcribing" | "analyzing" | "ready" | "no_content" | "failed" | "credits"`，加 `breakdownError`），桌面端沿用现有链接任务的轮询。整条流程挂在一个后端任务下，桌面关掉后仍在服务端继续。注意：转写如果是本机 Whisper，桌面关掉时就会暂停。

没有说明文字，失败时用现有的人话错误组件。

### 5.6 拆解内容

```ts
interface InspirationBreakdown {
  oneLiner: string;                                    // 它卖的是什么
  hook: { quote: string; type: string; why: string };   // 开头 3 秒原句 + 钩子类型 + 为何有效
  segments: { start?: number; end?: number; role: string; summary: string }[]; // 带时间段（来自转写时间戳）
  whyViral: { reusable: string[]; notReusable: string[] }; // 可复用模式 / 热点·投流·账号体量等不可复制因素
  commentNeeds?: string[];                              // 评论区真实需求（抓到评论时）
  template: string;                                     // 可套用骨架（段落功能 + 字数 / 时长）
  topics: { title: string; angle: string; why: string }[]; // 结合当前画像的 3 个选题
  visual?: { cuts: number; avgShotSec: number; subtitleStyle: string; notes: string[] }; // 按需画面拆解
  sourceQuality: "text" | "transcript";                 // 依据：仅正文 / 有转写
  profileId: string; profileRevision: number; model: string; createdAt: string;
}
```

- 存在灵感上（灵感表加 `breakdown_json` 列；旧的 `analysis` 字段 NexCut 不再读），**不新建拆解表**。
- 维度来源：Easel `BreakdownPage.tsx:19-27` 的六段；SMCW 的「可复用 vs 不可复用」；`segments` 的时间段和 `visual` 是 NexCut 独有，两个参考项目都没有。
- 只拿到标题、拿不到正文和视频时**不拆**，进入「没取到内容」，不按标题推断。
- `topics` 依赖当前画像；切换画像后详情页可「按当前画像重出选题」，只重跑这一段（小额计费）。
- 老灵感只有规则拆解：详情页显示「拆解」按钮，按 5.3 补跑。

### 5.7 查看拆解

**主入口：点拆好的卡片 → 拆解详情**。改造现有 `InspirationDetail`，从上到下：

1. 头部：标题、平台、互动数、原链接；右侧主按钮「开始做」（已有作品则为「打开作品」）。
2. 视频（悬停才播）或笔记图片；**点 `segments` 里的某一段，视频跳到对应时间点**。
3. 拆解：一句话 → 开头 3 秒 → 结构时间线 → 为什么火（可复用 / 不可复用两栏）→ 评论区需求 → 可套用模板（带「复制」）→ 为你的画像出的 3 个选题（每个都能「存为想法」）。
4. 画面：有 `visual` 就显示，没有就是一个「拆画面」按钮；拆完可「做成动效预设」，走现有预设申请 `nexcut_breakdown_requests`。
5. 原文：转写稿和正文，默认折叠。

**同一个拆解组件还用在：**
- 作品页参考区：作品来自灵感时，文案栏上方显示拆解摘要（一句话 + 开头 + 模板），可展开全文；写稿时把它作为参考。
- `TopicSourceLink` 的只读弹窗（推荐选题引用了灵感时）。

### 5.8 去向

- **选题库**：拆好的灵感卡在「待做」（§4.1）。`topics` 里每个选题有「做这个」和「收藏」：「做这个」转成 `TopicBrief`（`origin.kind = "breakdown"`）直接建作品并开始写；「收藏」进「待做」。详见 §4.6。
- **仿写**：就是现有「从灵感建作品」。写稿时参考区带上 `template` 和 `hook.type`，按「骨架 + 画像风格」生成；生成后和原稿算相似度，超过阈值就提示并自动重写一次（只借结构，不洗稿）。

### 5.9 计费

| featureKey | 阶段 |
|---|---|
| 不变 | 链接抓取，沿用现有链路 |
| 沿用 `nexcut_asr:qwen3-asr-flash-filetrans` | 转写，按分钟；已转写内容复用不重复扣 |
| 新 `nexcut_inspiration_breakdown` | 拆解（LLM，含评论洞察），按次 |
| 新 `nexcut_inspiration_breakdown:topics` | 换画像后重出选题 |
| 新 `nexcut_inspiration_visual` | 按需画面拆解 |

新 key 用 `nexcut_inspiration_*` 命名，避免和已有的 `nexcut_breakdown_requests`（预设申请）混淆。评论抓取的 TikHub 成本并入拆解单价。仿写的写稿阶段沿用 v2 的文案 key。

---

## 6. 模块四：从选题到标题和正文（P0，取代 v2 §4.4 的一键生成流水线）

### 6.1 各家方案评估

| | 现在的 NexCut（GUI 一键生成） | Easel | SMCW | dbskill | writing-dna |
|---|---|---|---|---|---|
| 顺序 | 一次 JSON 同时出多版正文 + 每版 5 个标题 | 3 个钩子打分 → 按时长套「钩子-痛点-方案-CTA」分秒脚本 → caption、封面 → 自评 100 分 | 简报（一句话判断 + 证据 + 不写什么）→ 正文初稿 → 内部 6–8 个标题，展示 3 个 → 标题确认后才做封面 | **先定选题角度**（标题、封面、开头和选题是一回事）→ 再出标题、封面字、开头；正文只给 ≤3 条改动建议 | 写前读 DNA 全部分层产物 + 5 篇本人原文 → 写 → 用 lieflat 清 AI 痕迹 |
| 风格 | 六字段 4,200 字整包，当成「不可信参考」 | 只读画像里的语气字段 | 修改差异学习（3 次晋级） | 有本人原话时参照口吻（speak-human） | **最强**：结构模板 + 语言 DNA + 原文校准语感；DNA 优先于去 AI 味规则 |
| 开头 | 只有「开头一句抛问题或结论」 | 5 类钩子，按 4 维自评选最高 | 前 3 秒给冲突 / 结果 / 利益 / 场景 | **最好**：前 10 秒讲大问题 + 亮出背书或锚点，给出接回正文的下一句；五种入口 | 跟随 L2 结构模板 |
| 标题 | 5 个通用标题，≤30 字 | 封面 3–5 字 + caption | 3 个候选，必须正文能兑现 | **最好**：按平台分组（小红书 / B 站 3 个，抖音 / 视频号 1–2 个，封面 3 行 × 6 字，抖音主页 2 行），选题梯子扩大受众，兑现检查 | 无 |
| 去 AI 味 | 无 | text-polisher 七轮扫描 + 禁用词表 + 两道自评门 | 「失败信号 → 修正动作」表 | ai-check 只诊断；script-flow 查衔接和划走点；speak-human 改口语 | lieflat 白名单改写 |
| 时长 | 目标字数 ± 20%，靠模型自觉 | **用脚本数字数**，250 字 / 分钟，±10% | 无 | 无 | 无 |
| 交互 | 不停 | 不停（自评门可能反复返工） | 5 个强制确认点 | 选题菜单、背书提问都要停下等用户 | 不停 |
| 主要问题 | 风格没用上、AI 腔、标题泛 | 固定模板导致千篇一律；LLM 给自己打分不可靠 | 太重；以图文为主 | 为对话设计；不代写正文；多次调用成本高 | 需要本人原文；内置风格没有原文 |

结论：
- **正文**按 writing-dna 写，它是唯一真正把「像本人」当目标的方案。
- **开头、标题、封面**按 dbskill，它对国内平台最具体，而且把「选题角度」放在最前面。
- **时长和黑名单**用代码校验，取 Easel 的做法，但语速改成本人或数字人的实际语速。
- **体检**用 dbs-script-flow 和 dbs-ai-check，只改命中处，不整篇重写。
- **不取**：Easel 的固定「痛点-方案-CTA」模板和 LLM 自评门；SMCW 的确认点；dbskill 的停下等待（改成从画像里取答案）；text-polisher 的整篇改写（和 DNA 优先原则冲突）。
- SMCW 的「一条只讲一个判断」「证据边界」「标题必须能兑现」并入各阶段的约束。

### 6.2 方案：本机 agent 按五步写，代码兜底

**执行者：本机 agent（用户已定，2026-12-01）**。写稿在作品绑定的会话里，由本机 agent 用用户当前选择的聊天模型完成，用户可以随时切换模型。好处：
- writing-dna 本来就是读本地文件的方法，风格的分层产物和本人原文都在 `~/Documents/NexCut/写作风格/<名>/`，本机可以完整执行 §6.1 的「写前必读」，服务端做不到。
- dbskill 本来就是为对话设计的，追问、给选项都能原样进行。
- 写稿和改稿在同一个会话里，上下文连续。

前提：选题卡已经带着角度。来源可以是推荐 brief、拆解出的选题、灵感（仿写）或手动想法；画像提供定位、风格、背书、平台和记忆。

```
① 定角度和背书 → ② 写正文 → ③ 体检：流畅度 + AI 味 → ④ 只改命中处 → ⑤ 标题 / 封面字 / 开头 → ⑥ 代码检查（不过就回到④一次）
```

| 步骤 | 输入 | 做法 | 输出 |
|---|---|---|---|
| ① 定角度和背书 | 选题卡、画像（定位、资源、记忆中的「选题」条目） | 按 dbs「流量层级梯子」拉 3 层：原样 / 换说法 / 挂母题，按「正文能兑现、评论区不跑偏、人群最大」选 1 层。背书先从画像「资源 / 经历」和记忆里取。**问而不卡**：角度有明显分歧或缺背书时，在会话里问一句（角度给 2–3 个选项，背书问一个具体问题），同时按推荐角度、带可见占位 `[你的经历或数字]` 继续往下写；用户回答后只重跑受影响的段落 | `angle`、`anchor`、`altAngles` |
| ② 写正文 | `angle`、`anchor`、风格、本人原文、结构来源、红线、记忆中的「表达」条目、目标字数 | 按 writing-dna §6：读完 DNA 分层产物 + 5 篇本人原文再下笔。结构优先级：仿写用拆解 `template` → 风格 L2 匹配体裁的模板 → SMCW 兜底规则（一条只讲一个判断；前 5 秒用「你」；15 秒内抛问题；母题句重复 2–3 次；约 2/3 处一个具体的人和细节；结尾回扣开头）。证据规则「默默遵守，缺事实就绕开写」 | 正文 |
| ③ 体检 | 正文 | 依次加载 `dbs-script-flow`（按「用户已说：帮我改」取标记式改稿）和 `dbs-ai-check`（逐处报告） | 衔接改动 + AI 味命中处 |
| ④ 改写 | 正文 + ③ | 先应用衔接改动；AI 味命中处：有本人原文用 `dbs-speak-human` 参照口吻改，没有就用 `lieflat-less-ai-tone` 白名单改。只改命中位置；DNA 与去 AI 味规则冲突时以 DNA 为准 | 定稿正文 + 体检摘要 |
| ⑤ 包装 | 定稿正文、`angle`、`anchor`、画像平台、记忆中的「包装」条目 | `dbs-title-cover-intro` 走「方向已定」分支，制作状态为「还没拍，稿子可以改」，只出画像勾选的平台；新开头替换正文第一段，原开头作备选 | 按平台分组的标题、封面字、抖音主页封面；`opening` |
| ⑥ 代码检查 | 全部产出 | 见 6.3 | 通过 / 带命中项回到 ④ 一次 |

编排写成一个 NexCut 自有技能 `nexcut-write-script.md`，放在 `nexcut.writing-dna` 插件的 NexCut 自有目录（与 `nexcut-writing-style.md` 并列，不动上游目录），负责：按步骤调度 writing-dna 和 dbs-* 技能、规定何时可以问、规定返回格式。现有 `nexcut-script-review.md` 继续负责对话里的单项体检和改写。

### 6.3 质量兜底：不依赖模型自觉

用户可以换模型，所以质量下限必须由代码保证，而不是靠提示词：

1. **检查工具**：在 `autoedit.studio` 插件现有的 MCP 服务里加一个 `nexcut_script_check` 工具（纯本地、不计费），agent 在 ⑥ 调用。检查项：
   - 字数 = 目标时长 × 语速，偏差 ≤10%。语速取画像里从本人作品算出的值；用数字人时用现有的 `CHARS_PER_SECOND = 4.87`（约 292 字 / 分钟）。
   - 黑名单 = Easel `zh-ai-markers` 禁用词 ∪ dbs-ai-check 高频命中 ∪ 画像记忆「避免」条目，不拦 DNA 里本来就有的口头禅。
   - 仿写时与原稿算相似度。
   - 标题字数、封面字行宽（每行 ≤6 字，最多 3 行）。
2. **App 侧复核**：agent 返回的 `nexcut-script` / `nexcut-publish` 代码块，App 解析时用同一套检查再跑一遍。不过就自动在会话里发一条「检查没过：…，请只改这些地方」，最多一次；第二次仍不过，照常收下，并在体检里标出没过的项。这样即使模型没调用检查工具，结果也会被兜住。
3. **步骤摘要**：每一步完成后，agent 在返回块里带一句话摘要，App 写进作品的 `steps`（§6.7），之后的对话和复盘只读摘要。

### 6.4 关键决定

- **先角度，后正文，最后标题。** 采纳 dbskill「选题找准了再写」：① 先定角度和背书，正文围绕它写；标题和开头在正文定稿后写，保证能兑现。
- **默认一版正文（用户已定，2026-12-01）。** 一版做透，另外两个方向（`altAngles`）只以一句话显示，点了再写，结果进作品的版本列表（`ScriptDraft.versions`，最多 12 个）。
- **问而不卡。** 只在 ① 的角度和背书处可以问，问的同时按推荐继续写完；用户什么都不回，也能拿到完整稿子。点按钮触发时同样如此。
- **按钮发起的结果直接采用，对话里的改动需要用户采用。** 点「写文案」是明确要求，返回的稿子存为新版本并设为当前版本；对话里提的修改，沿用现有的「建议改动」（`ChatEditProposal`），由用户点采用。
- **返回格式升级。** `nexcut-script` 增加 `angle`、`anchor`、`opening`、`summary` 字段；标题统一走 `nexcut-publish`（按平台分组），存进 `publishCopy`。原来每版 5 个通用标题的 `titles` 字段保留兼容，用小红书组 3 个加抖音组第 1 个填充。
- **本人原文的来源。** 已有账号的画像会拉自己主页作品并转写（§3.4），转写稿存进该风格的 `raw/`，② 和 ④ 直接读。内置风格没有原文，④ 改用 lieflat。
- **学习回路。** 用户改正文 → 改稿差异学习（§7.1）→ 记忆「表达」条目；选了哪个标题和开头 → 记忆「包装」条目；发布数据 → 复盘（§9）。都回到 ①②⑤ 的输入。

### 6.5 模型、计费与日历自动生产

- **模型**：用会话当前选择的模型。评测（6.6）要覆盖目录里 2–3 个常用模型，结果用来决定新会话的默认写稿模型；不限制用户切换。
- **计费**：本机写稿按现有对话的模型用量计费，不再走 `nexcut_script_generate` 的分阶段价格；检查工具不计费。
- **日历自动生产**：日历到点自动生成（`/calendar/{id}/produce`）在服务端跑，关掉 App 也要能完成，本机 agent 做不到。短期保留服务端写稿，但做三处改动对齐本方案：风格放进系统提示词并只发四段 DNA；同一套黑名单和字数检查改写成 Python 在服务端执行；默认一版。之后用户打开这个作品，会话里能看到当时的运行卡，可以继续让本机 agent 改（见 §11）。
- **对话链路**：「新建任务」里的写稿对话和作品会话用同一个 `nexcut-write-script` 技能，不再分两套。

### 6.6 评测

10 个选题 × 4 个风格，外加 5 条仿写；每条用 2–3 个模型各跑一遍。对比现在的一键生成，记以下指标：
- 黑名单命中率
- 字数偏差
- 风格符合度（逐条 DNA 规则打分）
- 标题能否被正文兑现（人工判断）
- 盲评偏好
- 每条耗时和积分

新流程在盲评和黑名单两项都明显更好才上线。

### 6.7 作品页：步骤条 + 停靠会话

取代 v2「作品页三张卡」。

**顶部步骤条**：选题 → 文案 → 口播 → 剪辑 → 封面 → 发布。

| 步骤 | 工作区内容 | 可跳过 |
|---|---|---|
| 选题 | 结构化选题卡（§4.6）：标题、角度、讲给谁、理由、大纲、来源、还缺的证据、背书，可就地编辑；拆解参考（§5.7 组件）；换角度 | 否 |
| 文案 | 「还有什么要求（可选）」输入框，默认留空；正文、按平台分组的标题、体检（默认收起）、版本 | 已有文案时直接粘贴 |
| 口播 | 数字人选择；或上传自己录的口播（引擎转写回填文案） | 自己录 |
| 剪辑 | 现有剪辑选项 | 不剪辑 |
| 封面 | 接入引擎发布页现有能力：候选帧 + 小红书 3:4 / 抖音 9:16（`AutoeditPublish.tsx`），叠加文案步骤的封面字 | 是 |
| 发布 | 各平台发布文案、标记已发布、填链接（§9.1） | — |

- 节点状态：未开始 / 进行中 / 等你回答 / 完成 / 失败；点节点切换工作区，默认停在当前该做的一步。主按钮固定在工作区底部。
- 作品新增 `steps: { stage, status, summary, outputRef, at }[]`（接力摘要），步骤条和会话都读它。

**右侧停靠会话**：作品绑定的会话（现有 `ProjectAgent`）从覆盖式抽屉（`project-agent.css` 中 `position: fixed`）改为停靠面板，打开时挤窄工作区、不遮挡；可拖动调宽，可收成细栏（有新消息显示红点）。

**按钮和对话是同一件事**：
- 选题、文案两步的按钮（写文案、换角度、体检、说人话、标题封面开头），都是往会话里发一条消息，由本机 agent 执行；会话里同时出现一张运行卡，显示 ①–⑥ 的进度。现有三个快捷按钮（`projectAgent.ts:20-32`）并入这里。
- agent 需要问时（角度、背书），问题出现在会话里，步骤条对应节点显示「等你回答」，但流程不停。
- 口播、剪辑这类付费任务：对话里可以发起，但必须由 App 渲染一张带积分的按钮卡，用户点了才扣费，agent 不能自己触发。贴链接拆解「直接扣」的规则不受影响。

**自动生产的作品**（日历）：不打开会话，按服务端流程跑完；用户打开作品后，会话里有运行卡，可以接着追问和修改。

---

## 7. 模块五：内容回流（P2–P3）

内容库的价值不在「存档浏览」，在于回流到下一次生成。按投入产出排序：

### 7.1 改稿差异学习（P2，数据现成）

- 触发：作品文案被「采用」（生成口播或手动确认终稿）时，取最后一个 AI 版本与终稿。
- 本机做字符级 diff，变动 >5% 才进入分析；LLM 把改动归类：删掉的套话、补的一手细节、替换的词句、结构调整、开头/结尾改动。
- 写入画像 `memory`，`kind: expression`，`stage: observed`，按 §3.6 规则晋级。
- 同时把终稿存为该风格的「本人原文」候选（§6 ② ④ 需要的本人原文来源）。

### 7.2 去重与系列延续（P2）

见 §4.4；另外「已完成」中同 `series` 的作品在推荐时作为系列上下文，推荐下一期。

### 7.3 我的模板（P3）

复盘结论为「加码」的作品，一键「存为模板」：抽取段落骨架 + 钩子类型（复用 §5.6 的拆解结构跑在自己作品上），写稿时可选「按我的模板」。

---

## 8. 技能复用

### 8.1 原则

- 只取作者自研、许可清楚的；逐字内置为插件资源，留 `UPSTREAM.md`（来源 commit、许可、署名），不就地改；与 dbskill、writing-dna 同样处理。
- 与已接入的 dbskill 重叠的（钩子、AI 检测、说人话）不重复引入。

### 8.2 清单

| 来源 | 内容 | 许可 | 用在 | 方式 |
|---|---|---|---|---|
| dbskill（已购会员） | `dbs-title-cover-intro` 选题梯子、开头、按平台标题与封面字；`dbs-script-flow`；`dbs-ai-check`；`dbs-speak-human` | 用户确认已授权，见 `nexcut.dbskill/UPSTREAM.md` | §6 ① ③ ④ ⑤ | 本机 agent 通过 `nexcut.dbskill` 插件加载，由 `nexcut-write-script` 编排；不改技能文件 |
| writing-dna（已购商业授权） | 写前读 DNA + 本人原文、写作优先级、lieflat 清理 | 见 `nexcut.writing-dna/UPSTREAM.md` | §6 ② ④ | 本机 agent 通过 `nexcut.writing-dna` 插件加载；已购档位也覆盖服务端使用（用户 2026-12-01 确认），日历自动生产的服务端写稿可用 |
| Easel `video-script` | 7–60 秒分秒脚本、Hook 评分、时长字数校验 | Easel 自研 / Apache-2.0 | §6 ⑥ 字数校验（语速改用本人 / 数字人实际值）；钩子类型词表用于拆解分类 | 校验改写为 TS；不取固定模板和自评门 |
| Easel `skill-topic-evaluator` + `shared/scoring-dimensions.md` | 七维选题评分（成本、合规反向），≥70 做 / 50–69 改 / <50 不做 | 同上 | 只取敏感赛道清单（§4.3 `sensitive`）和推荐批次内部排序 | 不显示分数、不做「做 / 改 / 不做」结论 |
| Easel `skill-content-matrix` | 支柱 × 形式生成选题池 | 同上 | 画像建好后的首批选题 | 后端提示词 |
| Easel `text-polisher` 中文禁用词表 | 七轮扫描 + 禁用词 | 同上 | §6 ⑥ 黑名单 | 词表并入代码检查；不取整篇改写 |
| SMCW `explainer-narrative.md` | 解说节奏规范 | MIT | §6 ② 无结构模板时的兜底规则 | 规则进提示词 |
| SMCW `quality-gates.md` §2 | 「失败信号 → 修正动作」表 | MIT | §6 ④ 改写 | 规则进提示词 |
| SMCW `style-learning.md` | 风格晋级规则 | MIT | §3.6、§7.1 | 产品规则 |
| SMCW `content-analytics` | 复盘口径与模板 | MIT | §9 | 产品规则 + 提示词 |

### 8.3 不取

- Easel `gzh-design`（AGPL-3.0）、各「许可待核实」的移植技能（`skill-content-calendar` 等）。
- Easel 平台发布 / `skill-xhs-analyzer`（依赖 Cookie、风控风险）。
- Easel `post-scorer`（依赖其历史数据格式，§9 自建基线替代）。

---

## 9. 模块六：发布与数据复盘（P3）

### 9.1 发布标记

作品成片卡增加「标记已发布」：选平台、填链接、发布时间（默认现在），可多平台。存 `publishRecords: { platform, url, publishedAt, isSponsored }[]`。不做自动发布。

### 9.2 数据采集（三档，均不自动登录平台）

1. **公开数据**：用雷达同一套采集器按链接抓点赞 / 评论 / 收藏 / 分享（灵感已在用）。
2. **截图识别**：播放、完播、新关注等不公开数据，用户上传后台截图，视觉模型识别成字段，用户核对后保存。
3. **手填**：兜底。

观察窗口：发布后 24h / 72h / 7d 自动提醒或自动抓一次公开数据，存快照。

### 9.3 指标台账

```ts
interface MetricSnapshot {
  projectId: string; profileId: string; platform: string; window: "24h" | "72h" | "7d";
  views?: number; completion?: number; likes?: number; comments?: number;
  saves?: number; shares?: number; newFollowers?: number;
  source: "public" | "screenshot" | "manual"; capturedAt: string;
}
```

派生指标（缺字段留空，不填 0）：深度互动率 =（评论 + 收藏 + 分享）÷ 播放；每千播放新关注；没有播放量时用「互动量相对本画像中位数」。制作耗时由作品各任务起止时间自动算。

### 9.4 比较与归因

- 只比同画像、同平台、同类型（口播 / 智能剪辑 / 系列）、相近窗口；用中位数和 P75。
- 样本门槛：<3 条只显示数据不下结论；≥3 条描述初步模式；≥4 条才影响推荐和记忆晋级。商单与自然内容分开。
- 归因维度直接用作品里的结构化数据：选题（brief）、标题封面开头（publishCopy / 脚本首句）、结构（steps 摘要）、**数字人与剪辑预设**、发布时间；外部因素（热点、投流）由用户勾选，无法排除时标「不确定」。

### 9.5 结论与动作

| 结论 | 动作 |
|---|---|
| 加码 | 选题库生成同系列「待做」；可存为模板 |
| 改包装 | 重写标题 / 封面字 / 开头，作为二次发布版本 |
| 改系列 | 调整画像内容支柱建议（待用户确认） |
| 平台再适配 | 生成其他平台版本 |
| 停止 | 写入记忆 `stopped`（避免项） |
| 样本不足 | 仅记录 |

每次只建议一个实验变量（如「同支柱下只换开头类型」），写清假设、成功标准、观察窗口；NexCut 能精确控制数字人 / 预设 / 开头，这是参考项目做不到的单变量实验。

### 9.6 画像周报

每周一条通知：本周完成数、发布数、总耗时、最强内容、样本不足的判断、下周唯一实验。复盘结论按 §3.6 写回记忆（需确认）。

### 9.7 计费

`nexcut_metrics_fetch`（公开数据抓取）、`nexcut_metrics_ocr`（截图识别）、`nexcut_content_review`（单条 / 周复盘生成）分别挂后台。

---

## 10. 里程碑与验收

| 里程碑 | 内容 | 验收 |
|---|---|---|
| M0 写稿 + 作品页 | `nexcut-write-script` 技能；`nexcut_script_check` 工具 + App 复核；返回格式升级；作品页步骤条 + 停靠会话；日历服务端写稿对齐 | §6.6 评测：2–3 个模型下盲评和黑名单两项都明显优于现有一键生成；字数偏差 ≤10%；用户不回答追问也能拿到完整稿子；会话不再遮挡作品页 |
| M1 画像 | 画像表 + 迁移 + 切换器 + 画像页 + 3 步引导 + 基线/增强 + 按环节加载 | 老用户升级后默认画像与原方向/雷达/自动化一致；小蚁小程序采集配置不变；新建画像必填仅 2 项、30 秒内可用；切换画像后推荐/日历/作品互不串 |
| M2 选题库 + 拆解 | 三列看板、id 关联、去重、贴链接直接拆解（不确认直接扣费、卡片阶段状态、拆解详情页）、仿写、改稿差异学习 | 所有卡可反查来源；贴链接后不弹任何确认、不进详情页也能完成转写和拆解；详情页显示本条实际消耗；拆好前卡片不可用；关掉桌面端后云端阶段继续；失败重试不重复扣已完成阶段；取不到正文时提示补充、不按标题推断；仿写稿与原稿相似度低于阈值；推荐和拆解选题「做这个」后作品页直接展示结构化选题，「创作要求」默认为空，别人视频的原标题不会进入选题或要求；改稿 3 次同类修改产生待确认记忆 |
| M3 发布复盘 | 发布标记、三档采集、快照、基线、六类结论、周报、写回记忆 | <3 条样本不下结论；缺字段留空；结论动作可一键执行 |

每个付费阶段上线前在 `/admin/credits` 配好 key；扣费失败 402 且不触发后续；回调幂等。

---

## 11. 风险与待决定

1. **画像数量与收费**：免费几个、是否会员才能多画像？（建议先定 5 个上限，不单独收费）
2. **小蚁共用数据**：`XiaoyiCollectionConfig`、`XiaoyiProfile`、灵感与小蚁小程序共用。默认画像映射现有行可保兼容，但小程序以后是否也要多画像需另定。
3. **风格跨画像共用**：一个风格被多个画像引用时，改稿差异学习写进画像记忆而不是风格本身，避免互相污染。
4. **公开数据抓取的合规与稳定性**：沿用雷达现有采集器和频率限制；截图识别只处理用户主动上传的图片。
5. **参考项目许可**：Easel 根目录 Apache-2.0，但多数移植技能标「许可待核实」，只取 §8.2 列出的自研部分；SMCW 为 MIT。
6. **计费 key 命名**：现有下划线（`nexcut_script_generate`）与 v2 点号（`nexcut.script:flow`）两种风格并存，落地前统一。本机写稿按对话用量计费后，v2 预留的 `nexcut.script*` 分阶段 key 只剩日历自动生产会用到。
7. **表结构变更**需人工 review；迁移脚本可重入、可回滚。
8. **日历自动生产**：短期保留服务端写稿并按 §6.5 对齐；长期是否改成「到点时如果 App 开着就交给本机 agent」，待定。
