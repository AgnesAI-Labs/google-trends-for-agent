# google-trends-for-agent（AGH 插件）

把 [Google Trends for Agent](https://github.com/meka-im/google-trends-for-agent) 的本地 stdio MCP 服务 `gtfa-mcp` 声明为 AGH 连接，并附带一个只读接入自检工具与一份取数约定技能。

- `mcp.json` — 声明 `npx -y -p google-trends-for-agent gtfa-mcp`，`APIFY_TOKEN` 使用 `${APIFY_TOKEN}` 占位符（仅 Actor egress 需要）。
- `google_trends_connection_status` — 只读工具，报告声明的启动命令、本机可执行文件与凭据是否就位，缺失时给出修复步骤；不发网络请求。
- `google-trends-usage` — 技能，说明 `trends_*` 的真实参数、标定口径、限流与使用边界。

`trends_ask` / `trends_snapshot` / `trends_compare` / `trends_now` 由 `gtfa-mcp` 进程注册，本插件不复制、不伪造这些工具。可选的 Apify 托管网关暴露的是 Actor 输入/结果读取工具，不是这四个名字，只作说明、不作声明。

安装与凭据填写见 [SETUP.md](SETUP.md)。上游为 MIT 许可的非官方项目，不隶属也不被 Google 或 Apify 认可。
