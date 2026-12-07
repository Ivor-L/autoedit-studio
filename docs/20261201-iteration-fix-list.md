# 12 月迭代修复清单（交给实现方）

> 2026-12-01。来源：对三仓库 `feat/nexcut-iteration-complete-20261201` 的整体审查（只读）。
> 设计依据：`20261201-iteration-design` worktree 的 `docs/20261201-nexcut-iteration-design.md`。
> 画像生成单独见同目录 `20261201-profile-generation-fix.md`（已定：服务端、创建后自动生成、直接扣费），本清单不重复。
> 路径缩写：`cf/` = `apps/desktop/src/features/content-factory/`，`main/` = `apps/desktop/electron/main/`，`B/` = 后端 `apps/api/app/`。

## 做事规矩（这次必须遵守）

- 每修完一项就本地提交一次（全局规则），不要再把几百个文件堆在工作区。
- 修完推送三个分支并开 PR；**不要再部署生产**，部署前单独找用户确认。
- 每项都要有能在旧代码上失败的回归测试；涉及异常分支（超时、格式错、402、重试）的必须测异常分支。
- 文件 I/O 不准在 Main 线程同步执行新增调用。

---

## P0 先修流程风险（在改任何功能之前）

0.1 **生产代码补回 Git**。把生产实际跑的覆盖版 `main.py`、`models.py` 差异，以及合并迁移 `20261201iterprod` 和它的父迁移 `20261130notifydelivery` 补进后端仓库，保证 `alembic heads` 只有一个且等于生产版本；提交并推送 `feat/nexcut-iteration-complete-20261201`，开 PR。
0.2 **改掉后端分支的上游**：现在是 `github/main [ahead 9]`，改成同名远端分支，避免误推主线。
0.3 把桌面端、引擎现有改动按模块拆成若干提交（可以先一个 `wip` 提交兜底），推送并开 PR。

## P1 会让用户卡住或白扣积分（必须修）

1.1 **画像生成**：按 `20261201-profile-generation-fix.md` 全部完成。
1.2 **写稿永久卡在「写作中」**（`cf/ProjectAgent.tsx:414-421`，`cf/projectAgent.ts:252-254`）
   - 现象：回答正常结束但没有合格的 `nexcut-script` 块（标题不是 5 个、漏 requestId、JSON 坏、两个块、问完就停），`writeRequest` 永远 running，所有写稿相关按钮被挡住。
   - 改法：会话回合结束（非 running）后，若该 requestId 没有合格块，自动发一次「请按约定交回 nexcut-script / nexcut-publish」；仍没有就置为 failed 并显示「重试」。另加兜底超时（例如 15 分钟无新输出置为 failed）。标题不足 5 个时不要整块判无效：正文先收下，标题按实际数量保存并在体检里标出。
1.3 **流式输出时反复写作品数据和风格文件**（`cf/ProjectAgent.tsx:377`，`cf/StyleFeedbackObserver.tsx`，`main/nexcut-style-learning.ts`，`main/ipc/nexcut-local-ipc.ts:77-80`，`main/nexcut-local.ts:35-43`）
   - 写稿进度先比较，进度步骤或问题变化了才 patch。
   - `record-final`（进风格语料）只在**采用终稿事件**发生时调用一次：生成口播、手动确认终稿、标记发布。不要在每次 factory 状态变化时调用；写稿采用不算终稿。
   - Main 侧风格学习、工作区准备全部改成 `fs/promises`，按风格串行排队；`StyleRedistillationObserver` 每 30 秒的轮询改成按事件触发。
   - 这很可能是 internal.9 退出/启动卡住（Main 卡在同步 open）的原因：修完后在装好的 App 上复测退出和启动各 20 次。
1.4 **扣费后失败不退款，卡片永远「拆解中」**（`B/services/nexcut_iteration_billing.py:70-85`，`B/services/nexcut_inspiration_pipeline.py:131,380-383`）
   - TikHub 4xx/5xx、网络超时、LLM 超时或 5xx、截图识别网络错误、进程崩溃超过租期：能确定上游没产生结果的，判定为失败并退款；只有真正无法判断（请求已被上游接受）的才进「待核对」。
   - 「待核对」要有定时对账：超过一定时间（例如 30 分钟）仍无结果就退款并把卡片置为失败、可重试。
   - 失败时 `breakdown_status` 必须同步改成 failed，重试要用新的 operation，已完成阶段不重复扣。
1.5 **看板「已完成」进不去**（`cf/topicBoardModel.ts:20-23`，`cf/flows.ts:192`，`cf/WorkModel.ts:31`）
   - 已完成 = 剪辑完成（成片做好）或 `manualStatus === "done"`；不要求封面、发布。
   - 看板卡悬停给「标记完成 / 移回」，调用已有的 `setTopicProjectState`；支持拖到已完成列。
   - 修改选题标题不能把选题步骤回退成「待确定」；已有成片的作品不因此回到进行中。
   - 拆解中、失败的灵感卡放在「待做」列（设计 §4.1），不是「进行中」。
   - 修复 `test/content-factory-pages.test.mjs:147` 对应的旧作品升级场景。
1.6 **贴链接时余额不足不建卡**（`B/services/nexcut_inspiration_pipeline.py:88-89`）
   - 先建卡片，状态置为「积分不足」，返回卡片；卡片上有「充值」「重试」。
1.7 **拆解后台任务默认关闭**（`B/services/nexcut_inspiration_pipeline.py:426`）
   - 默认开启，或在服务启动时如果关闭就打出明确的错误日志，并让 `/inspirations/link` 返回 503 而不是让卡片永远「解析中」。
1.8 **付费任务没有锁住**（`apps/desktop/resources/plugins/autoedit.studio/skills/autoedit.md:31`，`cf/projectAgent.ts:189`）
   - 作品会话里禁止 agent 直接调用生成数字人、剪辑、云端写稿等付费工具（工具级拦截，不只靠提示词）。
   - 需要时由 App 在会话里渲染带积分的按钮卡，用户点了才执行。

## P2 功能缺口和数据错误

2.1 **作品页选题步骤补齐**（`cf/WorkTopicStep.tsx`，`cf/WorkTopicOutput.tsx`，`cf/ProjectPage.tsx:112`）
   - 结构化选题可编辑：标题、角度、讲给谁、理由、大纲、来源、还缺的证据、背书；显示 `reason` 和 `missingEvidence`（修复 `test/content-discovery-projects.test.mjs:73`）。
   - 参考爆款卡：原片、结构时间线、借法切换（只借选题 / 借结构 / 贴近仿写）、加参考、移除参考（文案已在 `cf/workText.ts`，没接上）。
   - 换角度保留旧角度历史，文案步骤提示「选题已变，重写？」，不自动重写（`cf/ProjectPage.tsx:129`）。
2.2 **覆盖正文导致丢稿**（`cf/writeRun.ts:33-34`，`cf/scriptVersionPick.ts:14`，`cf/ScriptEditor.tsx:62-63`）
   - 任何覆盖正文的动作，先把当前正文存进版本列表。
   - 写稿进行中正文只读。
2.3 **对话改动被自动采用**（`cf/ProjectAgent.tsx:270`）：只有按钮发起的那一轮回复可以自动采用；requestId 用过一次即作废，后续回合带同一 requestId 也只当作候选。
2.4 **选版本被当成改稿学习**（`cf/scriptVersionPick.ts:16-19`，`cf/styleEditAnalysis.ts:26`）：选版本记为 `source: "pick"` 的偏好，不跑改稿差异分析；改稿差异只在采用终稿时比对「最后一个 AI 版本 → 终稿」。
2.5 **风格学习细节**
   - 提案点「采用」直接变 `kept`（`cf/StyleLearningPanel.tsx:64-70`）。
   - 后台重新提炼用便宜模型（`cf/styleRedistillation.ts:30-34`）；遇到不认识的 corpusId 只跳过该条，不中断全部风格（`:53`）。
   - `adjustments.json` 某一条坏掉只丢那一条，不能让整个风格写稿失败（`main/nexcut-style-learning.ts:65`，`cf/projectContext.ts:39`）。
   - 修订规则注入按体裁相关度排序。
   - 风格原文校准：PROJECT_DATA 里加上风格 `raw/` 已有原文（按权重挑 5 篇），不只列 App 管理的语料（`cf/projectContext.ts:41`，`cf/projectAgent.ts:195`）。
   - 没有本人原文时 ④ 改用 `lieflat-less-ai-tone`（`nexcut.creator/skills/nexcut-write-script.md:32`）。
2.6 **后端日历写稿检查与 App 端一致**（`B/services/nexcut_script_checks.py:31-33,49,86-96`）：第二次不过照常交付并标出；allow 不能豁免显式禁用词；close 模式阈值与 TS 版一致（三份实现用同一套固定样例测试）。
2.7 **拆解卡片状态**（`cf/factoryBoardText.ts:16`，`cf/InspirationPage.tsx:70,308`）
   - 看板卡分别显示解析中 / 转写中 / 拆解中 / 积分不足 / 没取到内容 / 失败，卡上悬停给取消、重试、充值、补充。
   - 去掉 PendingLinkCard 和后端卡片同时出现的重复卡；不要 5 分钟后报「链接失败」；列表轮询在有进行中卡片时持续。
   - 同一链接重复粘贴定位到已有卡片。
   - 视频过长时提示「视频太长」。
2.8 **拆解校验过严**（`B/services/nexcut_inspiration_pipeline.py:210-218`）：hook 原句做规范化后包含即可；时间戳允许 ±1 秒容差。
2.9 **换画像重出选题**（`B/services/nexcut_inspiration_pipeline.py:444-452`）：付费成功前不要把副本置为 analyzing；失败回滚；取消后重试不重复扣已完成部分。
2.10 **拆解详情页**（`cf/InspirationDetail.tsx:27`）：头部加「开始做」主按钮；有画面拆解时给「做成动效预设」；作品文案栏上方显示拆解摘要（一句话、开头、模板）。
2.11 **看板收藏卡「创建作品」也要自动开写**（`cf/TopicBoard.tsx:51-55`，改用 `openTopicProject`）。
2.12 **看板顶部筛选**：全部 / 数字人 / 智能剪辑（`SmartEditBoard` 已写未接）。
2.13 **会话收起后的细栏和未读红点**（`cf/project-agent.css:3-4`，`tx.unread` 未用）。
2.14 **完成通知标题**：`/notices` 返回作品或来源标题，不要显示原始 sourceId（`B/routes/nexcut_iteration.py:188`）。

## P3 数据复盘

3.1 **同一窗口多来源快照合并**（`B/services/nexcut_analytics.py:130`）：公开数据和手填、截图识别按字段合并，缺失字段不覆盖已有值；深度互动率能算出来。
3.2 **样本门槛**：复盘「确认执行」改系列或支柱需该分组 ≥4 条（`cf/reviewActions.ts:58`）；`memoryEligible` 用结论所在分组的样本数（`nexcut_analytics.py:171`）。
3.3 **发布记录**：允许同一作品同一平台多次发布（二次发布）（`B/nexcut_iteration_models.py:28`）；B 站链接校验与 UI 选项一致（`B/nexcut_iteration_schemas.py:140`）。
3.4 **归因字段**：传给复盘模型的样本带上选题、开头、数字人、剪辑预设、发布时间。
3.5 **「加码」**：在选题库生成同系列「待做」，不是直接新建作品（`cf/reviewActions.ts:36`）。
3.6 无播放量时用「互动量相对本画像中位数」。
3.7 前端失败后可重试：每次重试生成新的操作编号（`cf/AnalyticsWorkspace.tsx:50,90`）。
3.8 周报：持久通知；「最强内容」不依赖分组数量；周报页能把结论写回画像记忆（需确认）。
3.9 同一个截图识别任务不能被多条快照重复引用（`nexcut_analytics.py:101`）。

## P4 其他

4.1 后端迁移：以后的大表迁移拆成「先加列，再分批回填」，不要在一个事务里锁 15 张表逐用户插入。
4.2 降级保护：默认画像的发布记录、快照、复盘、记忆也算「有数据」，有则拒绝降级。
4.3 新用户未调画像列表前调用 `writing-context` 或增强接口返回 404：入口处先 `ensure_default`。
4.4 公开数据采集的计价 `modelKey` 不要用 LLM 模型名。
4.5 `answer.steps` 写进作品；问题被回答后清掉「等你回答」状态（`cf/ProjectAgent.tsx:378`，`cf/WorkModel.ts:33`）；已自动采用的发布块不再显示「保存到作品」（`cf/ProjectAgent.tsx:449-453`）。
4.6 日历自动生产的作品打开后，会话里显示当时的运行卡（§6.5）。
4.7 `titles` 兼容字段按设计取小红书组 3 个 + 抖音组第 1 个（`cf/writeRun.ts:27`）。

## 验收

- 上面每项都有回归测试，测试在旧代码上失败、修复后通过。
- 桌面端 lint、`tsc --noEmit`、内容工厂相关全部测试；后端 NexCut 全部测试；引擎测试。全部通过后再打内部包。
- 装好的 App 上走一遍完整链路：新建画像（自动生成）→ 为你推荐出题 → 做这个 → 自动写稿 → 口播 → 剪辑 → 封面 → 标记发布 → 录入数据 → 复盘；另外走一遍贴链接拆解 → 做这个。
- 退出和启动各 20 次，不再出现卡住。
- 最后汇报：三仓库分支、PR 链接、未提交内容（应为零）、安装包路径。
