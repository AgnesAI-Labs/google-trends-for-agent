# Google Trends for Agent 使用约定

本插件在 `mcp.json` 里声明的连接是上游的本地 stdio MCP 服务 `gtfa-mcp`（`npx -y -p google-trends-for-agent gtfa-mcp`）。正是它注册了下面四个原生工具：
`trends_ask`、`trends_snapshot`、`trends_compare`、`trends_now`。连接启用后，工具名由客户端按 `mcp__<连接名>__<工具名>` 的约定呈现（连接名为 `google-trends`）。

上游是**非官方**项目，调用未公开的 Google Trends 端点，不隶属也不被 Google 认可。

## 四个工具与参数

参数名以服务端输入模式为准；下面列出的都是真实字段，不存在 `timeframe`、`terms[]`、`category`、`hours` 之外的别名。

| 工具 | 用途 | 参数 |
|---|---|---|
| `trends_ask` | 单关键词动量快检，可选锚点校验 | `term`(必填)、`geo`、`time`、`fresh`、`validate`、`points`、`full`、`timeoutMs` |
| `trends_snapshot` | 单关键词完整快照：曲线、标定日搜索量、相关查询、图表 | `term`(必填)、`geo`、`time`、`anchor`、`fresh`、`svg`、`points`、`tz`、`timeoutMs` |
| `trends_compare` | 1–5 个不同关键词并排对比 | `keywords`(必填数组)、`geo`、`time`、`calibrate`、`fresh`、`timeoutMs` |
| `trends_now` | 实时热搜，可跨多个国家 | `geos`、`hours`、`limit`、`relatedLimit`、`full`、`timeoutMs` |

- `geo` 默认 `US`，传 `""` 表示 Worldwide，国家码会规范成大写。
- `time` 取值 `now 1-H`、`now 4-H`、`now 1-d`、`now 7-d`、`today 1-m`、`today 3-m`、`today 12-m`、`today 5-y`、`all`，默认 `now 7-d`。小时级窗口采样稀疏，流量基线优先用 `now 7-d`。
- 请求固定走 **web search / category 0**，没有 `category` 参数；标定基线也只覆盖这一口径。
- `trends_now` 的 `geos` 默认 30 个国家，显式列表会去重并封顶 30；`hours` 默认 24，`limit` 默认 10，`relatedLimit` 默认 5。
- `trends_compare` 用 `keywords`（不是 `terms`），关键词必须互不重复；`calibrate: true` 才会附带每日搜索量估算 `batchVolume`。

## 读数注意

- `0–100` 是相对兴趣，不是搜索量；绝对量看 `calibration` / `traffic` / `traffic7d`，并留意置信与区间。
- 未固定锚点时，首轮超量程会二轮换锚重试，`calibration` 会标出过程；不要当成单次请求。
- 默认信封是 agent 瘦身版：`points` / `full` / `svg` 才展开逐点、完整地区列表与 SVG 文本，注意 token 成本。
- `tables.popular` / `tables.rising` 是相关查询，`rising[].value` 是 Google 原始增长百分比（如 250 = +250%），≥5000 显示为 Breakout，不是搜索量。
- 图表时间轴默认 `GTFA_TZ`，再退回 UTC；需要本地日历日时用 `tz` 指定 IANA 时区。

## 限流与失败

- 直连容易遇到 429。先降低频率、缩短时间窗；需要住宅代理轮换时用 egress 选项（`--egress actor-public` / `actor-own`，或环境变量 `GTFA_EGRESS` / `GTFA_APIFY_ACTOR` 配合 `APIFY_TOKEN`）。
- 明确区分 `BLOCKED`、`RATE_LIMITED`、`NETWORK_ERROR` 与 `no_data`：不要编造数值，也不要为了绕过限流切换部署。
- 凭据每次调用重新解析：已存储 OAuth 会话优先，其次配置里的 token，最后 `APIFY_TOKEN`。会话过期需要重新登录，不会静默回退；不要把凭据写进提示词或结果。

## 托管网关（不是本插件声明的连接）

Apify 托管网关 `https://mcp.apify.com?tools=meka.im/google-trends-for-agent` 暴露的是 **Actor 的输入/结果读取/中止工具**，不是上面四个 `trends_*` 名字。用 `tool` + `terms` 提交，再读 Dataset；需要完整原生信封时走 `toolRequest` 并读 `TOOL_RESPONSE`。需要四个原生工具就用本插件声明的 stdio 连接或 `gtfa` CLI。

## 使用边界

上游端点可能随时变更或失败，也可能与 Google 服务条款冲突。只做轻量、交互式分析，不要批量抓取，也不要当作 SLA 数据源。引用结果时说明这是相对兴趣加标定估算，并给出 `geo` 与时间窗。
