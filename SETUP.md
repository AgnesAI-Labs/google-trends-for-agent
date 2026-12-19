# Google Trends for Agent 接入配置

本插件通过 `mcp.json` 声明上游的**本地 stdio MCP 服务 `gtfa-mcp`**，由它注册四个原生工具
`trends_ask` / `trends_snapshot` / `trends_compare` / `trends_now`。声明里不含任何真实令牌，
只有 `${APIFY_TOKEN}` 占位符。可选的 Apify 托管网关属于另一种 Actor 交互方式，本插件不声明它。

## 1. 要填的是什么

`mcp.json` 已经写好启动命令，只有凭据是占位符：

```json
{
  "mcpServers": {
    "google-trends": {
      "command": "npx",
      "args": ["-y", "-p", "google-trends-for-agent", "gtfa-mcp"],
      "env": { "APIFY_TOKEN": "${APIFY_TOKEN}" }
    }
  }
}
```

- **command / args**：`npx -y -p google-trends-for-agent gtfa-mcp` 启动本地 MCP 服务，需要 Node.js 20+。
  全局安装后可以把 `command` 改成 `gtfa-mcp`、`args` 改成 `[]`，省掉每次启动的 npx 解析。
- **APIFY_TOKEN**：只有走 Apify egress（`actor-public` / `actor-own`）时才必需。默认 `local` egress
  直接访问 Google Trends 公开端点，不需要令牌，但容易遇到 429。

**永远不要把真实 token 写进本仓库或 `mcp.json`。** 占位符 `${APIFY_TOKEN}` 是唯一应当提交进版本库的形态。

## 2. 在哪里改

- 本包内的 `mcp.json`：安装前的声明来源，可改成自己的 `command` / `args`。
- 安装后：在 AGH 的 **Connections（MCP）** 里编辑 `google-trends` 连接，替换 `env` 里的占位符，
  或在凭据存储里登记 `APIFY_TOKEN`；改完重新做连接测试并手动启用。
- 容器或 CI 场景：直接导出环境变量，不必改文件。

```bash
export APIFY_TOKEN='<your-apify-token>'           # 仅 Actor egress 需要
export GTFA_EGRESS='actor-public'                 # 可选：local | actor-public | actor-own
export GTFA_APIFY_ACTOR='<username>/<actor-name>' # 仅 actor-own 需要
```

代理、超时与默认 `geo` 等运行参数由上游 CLI/MCP 自身的选项与 `GTFA_*` 环境变量控制，本插件不复制这套配置。

## 3. 去哪里申请 token

只有使用 Apify 托管 egress 时才需要令牌：在 Apify 控制台的账号设置里生成 API token
（上游文档写作 `APIFY_TOKEN`，作用域为账号级 `full_api_access`）。上游文档没有给出其他注册地址；
不要使用来源不明的第三方地址。纯本机 `local` egress 不需要账号。

## 4. 启用后能调用什么

连接启用后，客户端按 `mcp__google-trends__<tool>` 约定暴露四个工具，参数口径见包内 `SKILL.md`：

| 工具 | 主要参数 |
|---|---|
| `trends_ask` | `term`、`geo`、`time`、`fresh`、`validate`、`points`、`full`、`timeoutMs` |
| `trends_snapshot` | `term`、`geo`、`time`、`anchor`、`fresh`、`svg`、`points`、`tz`、`timeoutMs` |
| `trends_compare` | `keywords`、`geo`、`time`、`calibrate`、`fresh`、`timeoutMs` |
| `trends_now` | `geos`、`hours`、`limit`、`relatedLimit`、`full`、`timeoutMs` |

先跑一次 `trends_ask`，`term` 填单个关键词即可。请求固定走 web search / category 0，没有 `category` 参数。

## 5. 验证

1. 调用只读工具 `google_trends_connection_status`：它报告 `mcp.json` 里声明的启动命令、`APIFY_TOKEN`
   是否就位，以及本机能否找到 `npx` / `gtfa-mcp`；它不发起网络请求，也不代表上游可达。
2. 在客户端里做一次连接测试，再调用 `trends_ask`（例如 `term: "chatgpt"`）确认返回信封。
3. 失败时区分 `BLOCKED` / `RATE_LIMITED` / `NETWORK_ERROR` / `no_data`：前两者是上游限流，
   需要降频或改用 Actor egress；第三种查本机网络与代理。

## 6. 托管网关（可选，未声明）

Apify 托管网关 `https://mcp.apify.com?tools=meka.im/google-trends-for-agent` 走 OAuth 或 Bearer 令牌，
暴露的是 **Actor 的输入/结果读取/中止工具**，用 `tool` + `terms` 提交再读 Dataset，
**不提供**上面四个原生 `trends_*` 名字。需要原生工具时用本插件声明的 stdio 连接或 `gtfa` CLI；
需要托管执行时再自行添加一条 HTTP 连接，不要替换本插件的 stdio 连接。
