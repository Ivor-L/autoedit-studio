# NexCut 账号、积分、更新与官方预设：规划

2026-11-20。范围：注册登录、充值、积分、系统更新、官方预设管理。只是规划，没有改代码。

## 进度（2026-11-21，已上线）

线上版本 `nexskill-api:nexcut-gateway-20261121-r1`（回滚：同目录 `rollback.runtime.json`，回到 `credits-adjust-20261121-r1`）。
- **登录**：一打开软件就是整屏登录页（只有图标、标题、登录按钮），设备码登录（`nexcut-desktop` 客户端，令牌只能用于
  `/api/nexcut/*`）。桌面端和剪辑引擎共用 `~/.config/auto-edit-lab/account.json`（0600），刷新令牌会轮换，两边用
  `account.json.lock` 跨进程加锁。
- **模型统一走网关**：所有推理（聊天、子代理、插件、引擎的导演 / 口误 / 文案 / 打标签 / 生图）都走
  `https://skill-api.atomx.top/api/nexcut/llm/v1`（OpenAI 兼容），上游 OpenLux，**一把 Key 只在服务器上**
  （`OPENLUX_API_KEY`，分组 default，令牌名 Nexcut）。用户不能自己加 / 改模型服务（相关 IPC 被拦，`NEXCUT_ENFORCE_GATEWAY=0` 开发时关闭）。
  可选模型：Claude Sonnet 5.5（默认）、Claude Opus 5.5、GPT-6.2、Gemini 3.1 Pro、DeepSeek V4.1 Flash。
- **计费**：对话按实际用量扣（价格表 `model_billing_policies` id `nexcut-openlux`，上游美元成本 × 2 × 720 积分 / 美元，
  不足 1 积分的零头累计）。OpenLux 的 default 分组会把同一模型路由到不同渠道，实测分组倍率：Claude 0.176–0.294、
  GPT-6 0.014–0.037、Gemini 3.1 Pro 0.956、DeepSeek 0.50；价格表按各家族可能的最高倍率定（Claude-Code-2 /
  Codex-Gpt-3 / Aistudio-Gemini-4 / Self-Deployed-3），实际毛利 ≥ 2 倍。改价：`scripts/sync_nexcut_openlux_prices.py … --apply`。
  生图按张 `nexcut.image` 60 积分（1536×1024 中等质量上游约 $0.028），高质量按 3 张计；默认 `gpt-image-2.5-flare`。
  粗剪 / 导演 / 文案的平台服务费改为 0（模型按用量另计），成片 / 草稿导出 0。
- **实测**：桌面端一句话对话（系统提示约 1 万 token）扣 8 积分，首字节前网关耗时约 0.4 秒；OpenLux 不返回缓存命中，
  每轮都按全量输入计费——长对话成本主要在系统提示，后续可考虑压缩系统提示或换支持缓存的渠道。
- **界面**：积分在侧边栏左下角一行（头像 + 硬币图标 + 余额，右边设置齿轮），悬停出账号卡片（充值、退出登录）；
  设置里「模型」「语音」页和引导里的选模型步骤在 NexCut 隐藏。

## 0. 总原则

- **账号和积分都接 SubscriptionSystem（NexSkill 后端，FastAPI）**，不另起一套。Web 的积分本来就记在它上面；它还已经有设备码登录、可注销的 API Key、支付宝 / 微信 Native 充值、套餐和优惠券。积分目前 Web 和小程序是同一套代码的两个部署、两个数据库（见第 1 节），NexCut 先接 Web 这一个，长期合成一个。
- 服务器只管"账号、钱、规则、版本、预设"这些轻的东西；转写、渲染这些重活继续在用户电脑上。
- 按 content_factory 的规范：付费功能都在 `/admin/credits` 挂 `featureKey`，按阶段拆价，扣费失败返回 402，回调扣费幂等。
- 数据库改动（content_factory 的 Prisma、SubscriptionSystem 的 Alembic）都需要人工 review、手动迁移（见第 7 节清单）。

## 1. 现状（已核对代码）

| 能力 | 已有 | 位置 |
|---|---|---|
| 注册 / 登录 | 手机验证码、邮箱验证码 / 密码、微信登录、微信绑定 | `app/api/auth/*`、`app/(auth)/login`、`register` |
| 桌面端登录 | 设备码登录（像电视登录：应用显示 6 位码，浏览器里确认） | `lib/agent-auth/device-login.ts`、表 `AgentCliDeviceLogin` |
| 接口鉴权 | 用户 API Key（`profiles.api_key`），`Authorization: Bearer` | `lib/agent-auth/api-key.ts` |
| 积分计价 | 后台按 `featureKey` / `featureKey:modelKey` 配价，带成本价、售价 | 表 `CreditConfig`、`/admin/credits`、`lib/creditCosts.ts` |
| 扣费 / 退款 | `deductConfiguredCredits()`，实际余额在外部积分服务 `api.atomx.top` | `lib/creditBilling.ts`、`lib/credits.ts` |
| 预扣（冻结） | Agent 能力的积分冻结记录 | 表 `AgentCapabilityCreditHold` |
| 充值 | 支付宝网页支付 + 回调，1 元 = 100 积分 | `lib/nexapi/payment.ts`、表 `RechargeOrder` / `Wallet` / `Transaction` |
| 用户管理 | 用户列表、详情、手动加减积分、封禁、套餐 `plan` / `plan_expires_at` | `/admin/users` |
| NexCut 更新 | electron-updater，**更新源还指向上游 `vastsa/PI-Desktop` 的 GitHub Releases** | `apps/desktop/package.json` → `publish`，`electron/main/updater.ts` |
| 预设 | 剪辑预设是引擎仓库里的 `styles/*.json`；用户拆解生成的预设也放这里（`p-*.json`）；动效库有"官方"标记 | `auto-edit-lab/styles/`、`tools/engine_presets.py` |

**两个要先定的问题**

1. **现在有三本积分账**（2026-11-20 核对代码）：

   | 账本 | 谁在用 | 后端 | 数据库 | 充值 |
   |---|---|---|---|---|
   | Web 积分 | content_factory 网页（`deductConfiguredCredits` → `api.atomx.top/api/credits/deduct`） | SubscriptionSystem，部署名 `sub_api`（`docker-compose.yml`） | `sub_postgres` / `subscription_db` 的 `credit_ledgers` | 支付宝、微信 Native（`/payments/alipay/*`、`/recharge/wechat-native`） |
   | 小程序积分 | 小程序（`skill-api.atomx.top`） | **同一套 SubscriptionSystem 代码**，另一个部署 `nexskill_api`（`docker-compose.skill.yml`） | `nexskill_postgres` / `nexskill_db` 的 `credit_ledgers` | 微信小程序虚拟支付（道具直购积分包） |
   | NexAPI 钱包 | NexAPI | content_factory（Next.js） | Supabase 的 `Wallet` / `Transaction` | 支付宝网页支付 |

   代码位置：`~/Desktop/xiaoyi-recovered-20261106/SubscriptionSystem`（`apps/api`）。域名对应关系来自它的 `nginx/conf.d/app.conf`：`api.atomx.top` → `sub_api`，`skill-api.atomx.top` → `nexskill_api`。以上按仓库里的配置判断，线上如果改过数据库连接，要以服务器上的实际配置为准。

   所以 Web 和小程序**表结构完全一样，只是两个库**。同一个人在网页和小程序上是两个用户 ID、两份余额。小程序里的"绑定网页 API Key"（`/api/auth/wechat/bind`）只是在 content_factory 的 `profiles` 上记下 openid，不会合并两边的积分。

   **建议**：
   - **短期**：NexCut 只接 **Web 积分**（按用户 API Key 扣费、网页充值）。桌面用户在网页登录和充值最自然，也不涉及微信小程序支付的规则。
   - **长期**：两个库合成一个（代码一样，合并主要是数据迁移：按手机号 / 微信 unionid 把同一个人的两个用户合成一个，余额相加、流水保留来源），Web、小程序、NexCut 都连同一个 SubscriptionSystem，各端只保留自己的充值渠道。NexAPI 钱包也可以一起并进来。
   - 合并前要先确认：微信小程序虚拟支付买的积分，能不能在小程序以外（网页、桌面端）消费。如果平台规则不允许，小程序充值的积分要单独标记来源，只能在小程序里用。
2. **更新源是上游项目的**：如果现在把 NexCut 发给别人，自动更新可能会装上上游的 PI-Desktop，覆盖掉 NexCut。对外发版前必须改（第 4 节）。

## 2. 注册与登录

**流程（推荐设备码登录，复用现有能力）**

1. NexCut 首次打开 → "登录 / 注册"按钮 → 拿到 6 位码，自动打开浏览器确认。两边都有现成的设备码登录：SubscriptionSystem 的 `/oauth/device/code`（表 `oauth_device_authorizations`），和 content_factory 的 `/api/agent/auth/device/code`。积分在 SubscriptionSystem，**建议直接用它的**。
2. 用户在网页上用手机验证码 / 微信扫码登录（没账号就顺手注册），点"允许 NexCut 登录"。
3. NexCut 每 3 秒轮询，拿到令牌，存进系统钥匙串（Electron `safeStorage`），之后所有云端请求带上它。

好处：登录、注册、找回密码、微信登录全在网页上，桌面端不写任何登录界面；以后加登录方式也不用发版。

**要补的地方**

- **桌面端用"设备令牌"，不要直接下发账号主 API Key**。现在设备登录批准后给的是账号的系统 API Key（`profiles.api_key`，长期有效、全账号通用；见 `device-login.ts` 的 `getProfileApiKeyForUser`），被人从电脑里拷走就等于账号被盗。建议：每台设备一个令牌，可以在网页"我的设备"里看到并一键注销。SubscriptionSystem 的 `api_keys` 表已经支持一个用户多把 Key、只存哈希、带权限范围（`scopes`）和注销时间（`revoked_at`），给每台设备发一把 `scopes=nexcut` 的 Key 就行，**不用加新表**。它还有 Today 桌面端的设备注册和心跳（`routes/today_devices.py`），设备列表、在线状态可以照着做。
- **设备数上限**：每个账号同时登录 3 台电脑（可按套餐调），超出时让用户选一台下线。
- **新用户赠送**：注册赠送试用积分，必须手机号验证后才发（防刷号），复用 `/api/auth/provision-credits`。
- **离线**：没网时可以打开应用、看历史任务，但不能新建任务（新建要扣费）。

## 3. 充值与积分

### 3.1 计价（`featureKey`，后台可改价）

按 content_factory 规范，复合流程按阶段拆价。建议的 key（价格只是占位，在 `/admin/credits` 配）：

| featureKey | 计费单位 | 说明 |
|---|---|---|
| `nexcut.roughcut` | 每分钟口播 | 去气口 + 口误（口误判断要调模型） |
| `nexcut.direct:<modelKey>` | 每分钟口播 | 导演规划；不同模型不同价 |
| `nexcut.materials.image:<modelKey>` | 每张 | AI 生图 / 抠图 |
| `nexcut.materials.search` | 每次 | 素材搜索 |
| `nexcut.render` | 每次导出 | 成片导出（本地渲染，收的是"出片"这一步的服务费，可设 0） |
| `nexcut.draft` | 每次导出 | 剪映草稿导出（可设 0） |
| `nexcut.publish` | 每次 | 标题、文案、封面 |
| `nexcut.preset.extract:<modelKey>` | 每条参考视频 | 拆解爆款生成预设 |

注意：**导演现在用的是用户在 NexCut 里自己选的模型（用户自己的 Key）**。如果要按 `nexcut.direct` 收费，就要改成由我们的服务器调用模型（用我们的 Key）；否则这一步只能收平台服务费，不能收模型费。建议默认用我们的模型（收积分），高级设置里保留"用自己的 Key"（只收少量服务费或免费）。

### 3.2 扣费时机

1. 新建任务时按视频时长**预估并冻结**积分（复用 `AgentCapabilityCreditHold` 的做法）；余额不够直接返回 402，任务不开始。
2. 每个阶段成功后按实际用量**结算**；失败的阶段**自动退回**冻结的积分。
3. 幂等：每次扣费带 `jobId:stage` 作为唯一键，重试、重跑不重复扣。
4. 任务详情里显示"这条用了多少积分、每一步多少"。

### 3.3 充值

- 桌面端点"充值"→ 打开网页充值页（已登录状态）→ 付款 → 应用自动刷新余额（轮询或推送）。桌面端不接支付 SDK。
- 支付方式：SubscriptionSystem 已有支付宝和微信 Native 扫码（`/payments/alipay/*`、`/recharge/wechat-native`），还有套餐（`plans`）和优惠券（`coupons`），直接用。
- 档位：如 30 / 100 / 300 / 1000 元，大档位送积分。
- 积分分两种：**充值积分**（不过期，可按规定退款）和**赠送积分**（有有效期，先扣赠送的，不退款）。需要在流水里区分来源。
- 以后可加**会员**（月卡 / 年卡）：每月送积分 + 解锁会员预设 + 更多并发；用现有 `profiles.plan` / `plan_expires_at`。
- 发票、退款：先做后台人工处理，网页上提供申请入口。

### 3.4 用户能看到的

- 应用右上角：头像、余额、充值按钮。
- 网页"我的账户"：余额（充值 / 赠送分开）、充值记录、消费流水（每条任务）、我的设备、发票申请。

### 3.5 后台

- 已有：计价配置、用户详情、手动加减积分、封禁。
- 要加：订单列表和对账（按天核对支付平台流水和积分变动）、NexCut 任务消耗统计（哪个阶段花得多、成本 vs 售价）、异常告警（单用户短时间大量扣费、失败率突增）。

## 4. 系统更新

NexCut 有三层东西，更新方式不同：

| 层 | 内容 | 大小 | 更新方式 |
|---|---|---|---|
| 应用 | Electron 界面、插件 | 约 150–300MB | electron-updater 整包 / 差量更新 |
| 剪辑引擎 | auto-edit-lab 的代码、组件、规则 | 几 MB | 单独版本号，应用启动时检查，后台下载、校验、替换，**不用重装应用** |
| 运行环境 | Python 环境、语音模型、Chromium、ffmpeg | 约 6GB | 很少变；按需下载、断点续传、校验哈希 |

**要做的事**

1. **换更新源（对外发版前必须做）**：`publish` 从上游 GitHub 改成我们自己的地址（generic provider，放在自己的对象存储 / CDN，如 `https://download.atomx.top/nexcut/`，放 `latest-mac.yml` / `latest.yml` 和安装包）。私有 GitHub 仓库不能直接给用户下更新。
2. **代码签名**：Mac 需要 Apple 开发者账号签名 + 公证，否则用户打不开、自动更新也会失败；Windows 需要代码签名证书，否则会被 SmartScreen 拦。
3. **渠道**：正式版 / 测试版两个渠道；测试版只推给指定账号。
4. **灰度**：新版本先推 10% 的用户，没问题再全量（服务器按账号决定给不给新版本）。
5. **最低版本**：服务器接口检查客户端版本（请求头带版本号），低于最低版本返回 426，应用提示"必须更新才能继续"。计价规则或接口变了时靠它让老版本停用。
6. **更新说明**：每个版本写中文更新说明，更新弹窗里显示；后台可发公告（维护通知、活动）。
7. **引擎更新包签名**：引擎包下载后先校验签名再替换，防止被篡改；替换失败自动回滚到上一版。

## 5. 官方预设管理

**现状**：预设是引擎仓库里的 JSON 文件，跟着代码一起发；用户拆解的预设也放在同一个目录。

**目标**：官方预设放到服务器上管，可以随时上新、下架、调顺序，不用发版。

- **预设包**：一个预设 = 预设 JSON（字体、配色、字幕、节奏、音效规则、用哪些动效）+ 用到的字体 / 动效示例 + 封面图 + 示例视频。每个包有版本号，打包后签名。
- **后台**（content_factory `/admin/nexcut/presets`）：
  - 上传 / 编辑预设，状态：草稿 → 测试（只有测试账号能看到）→ 已发布 → 已下架；
  - 可见范围：所有人 / 会员 / 指定账号；
  - 排序、分类标签（财经、科普、生活方式…）、"新""热门"角标；
  - 每个预设的使用次数、出片成功率；
  - 改了预设会生成新版本，旧版本保留，可回滚。
- **客户端**：启动时拉预设列表（只拉名字、封面、示例），用户选中时再下载预设包并缓存；下架的预设已下载的照常能用，但列表里不再显示。
- **用户自己的预设**（拆解爆款生成的）：先只存本地；以后可以"同步到云端"（换电脑还在），再往后可以做"分享 / 预设市场"。
- **和"关键上云"的关系**：现在导演还在本地，预设包必须下发到用户电脑。以后导演搬到服务器后，预设就只留在服务器上，客户端只拿名字和示例——到那时这套后台不用改。

## 6. 推进顺序

| 阶段 | 内容 | 前提 |
|---|---|---|
| P0 先决 | 定钱包方案（建议 NexCut 先接 Web 积分，三本账以后合并）；换更新源 + 申请签名证书；Hypit 商业授权 | 需要你决定 / 办理 |
| P1 能收钱 | 设备码登录 + 设备 Key；应用里显示余额、充值跳网页；新建任务冻结积分、按阶段结算 / 退回；`nexcut.*` 计价上后台 | 扣费记录表 review |
| P2 能运营 | 官方预设后台和下发；引擎单独更新；最低版本控制；公告 | P1 |
| P3 做大 | 微信支付、会员、发票；灰度更新；用户预设云同步；对账和告警 | P2 |

P1 是最小可收费版本，做完就能给外部用户试用。

## 7. 需要人工 review 的数据库改动（不会自动执行）

- 设备登录：**不用新表**，复用 SubscriptionSystem 的 `oauth_device_authorizations` 和 `api_keys`（`scopes=nexcut`）。
- 积分流水区分来源（充值 / 赠送 / 退款）和有效期：改 SubscriptionSystem 的 `credit_ledgers`（Alembic 迁移）；合并两个库时一起做。
- `NexcutJobCharge`：任务按阶段的冻结 / 结算 / 退回记录（唯一键 `jobId + stage`）。SubscriptionSystem 的扣费 / 退款接口已经支持 `external_request_id` 幂等，用 `jobId:stage` 当这个 ID，就能防重复扣；冻结如果要做成真冻结（而不是先扣后退），才需要这张表。
- `NexcutPreset` / `NexcutPresetVersion`：官方预设和版本。
- `AppRelease`：版本、渠道、灰度比例、最低版本、更新说明。

## 8. 需要你拍板的问题

1. 钱包：NexCut 先接 Web 积分（`api.atomx.top` 这个库）可以吗？Web 和小程序两个库、加上 NexAPI 钱包，以后要不要合成一个？（建议先接 Web，再合并）
2. 收费方式：按视频分钟数计费、按次计费，还是会员包月为主？
3. 导演模型：默认用我们的模型收积分，还是继续用用户自己的 Key？
4. 新用户送多少试用积分？
5. 要不要会员？会员独享哪些预设 / 功能？

## 发版与最低版本（2026-11-21 已上线）

- **更新源**：我们自己的 OSS，`https://oss.atomx.top/nexcut/updates/`（electron-builder generic provider，`package.json` 的
  `build.publish`）；下载页 `https://oss.atomx.top/nexcut/download.html`。应用内自动更新已打开（打包版本；开发版不检查）。
  Mac 自动更新要求应用签名 + 公证，**签名证书还没办**：没签名前 Mac 只能手动下载安装。
- **发版**：打包后一条命令（文件经服务器传到 OSS，凭证不出服务器；先传安装包、最后传 latest*.yml；生成下载页；登记最新版本）：
  `scripts/publish-nexcut-release.sh apps/desktop/release 0.24.0 [--notes "…"] [--min-version 0.24.0] [--dry-run]`
- **最低版本**：服务器 `/api/nexcut/version`（公开）返回最低版本、最新版本、下载地址；客户端所有账号接口带 `X-NexCut-Version`，
  低于最低版本返回 426。应用启动和每次刷新账号时检查，过旧就整屏「NexCut 需要更新」+ 下载按钮（处在这个页面时每分钟再查一次，
  服务器调低后自动恢复）。改最低版本：发版脚本 `--min-version`，或后台 `PUT /api/nexcut/admin/release`（运营账号，不用发版）。
  先发新版、确认能下载，再提最低版本。没带版本号的请求（老版本 / 引擎）放行。
