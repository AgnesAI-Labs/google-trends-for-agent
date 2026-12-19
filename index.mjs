// AGH 社区插件：Google Trends for Agent 接入。
//
// 上游 google-trends-for-agent 是一个独立产品：CLI（gtfa）、本地 stdio MCP 服务
// （gtfa-mcp）与 Apify 托管的远程 MCP 网关。四个原生工具
// （trends_ask / trends_snapshot / trends_compare / trends_now）由 MCP 服务进程注册，
// 本插件不复制、不伪造这些工具。
//
// 本插件走 mcp_bridge：
//   - mcp.json 声明本地 stdio MCP 服务 `npx -y -p google-trends-for-agent gtfa-mcp`，
//     它是真正注册四个 trends_* 工具的进程；令牌用 ${APIFY_TOKEN} 占位符；
//   - 注册只读工具 google_trends_connection_status，检查声明、占位符与本机可执行文件，
//     缺失时给出可复制的修复步骤，不发起网络请求；
//   - 附带 google-trends-usage 技能，说明 trends_* 的真实参数与口径。

import { accessSync, constants, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const Kind = Symbol.for('TypeBox.Kind')
const TypeBoxOptional = Symbol.for('TypeBox.Optional')

const here = path.dirname(fileURLToPath(import.meta.url))

const TOKEN_ENV = 'APIFY_TOKEN'
const FALLBACK_COMMAND = 'npx -y -p google-trends-for-agent gtfa-mcp'

const statusParameters = {
  [Kind]: 'Object',
  type: 'object',
  properties: {
    showCommand: {
      [Kind]: 'Boolean',
      [TypeBoxOptional]: 'Optional',
      type: 'boolean',
      description: '为 true 时在结果中显示 mcp.json 里声明的原始启动命令（令牌始终脱敏）。',
    },
  },
  additionalProperties: false,
}

const readMeta = {
  isReadOnly: true,
  isDestructive: false,
  isConcurrencySafe: true,
  isOpenWorld: false,
}

/** 只脱敏令牌片段，保留可诊断的命令与路径。 */
function redact(raw) {
  if (typeof raw !== 'string' || raw === '') return ''
  return raw
    .replace(/([?&](?:token|api_key|apify_token)=)[^&\s]*/gi, '$1***')
    .replace(/(Bearer\s+)[^\s"']+/gi, '$1***')
}

/** 读出 mcp.json 里声明的服务，识别是 stdio（command）还是 HTTP（url）。 */
function declaredServer() {
  try {
    const parsed = JSON.parse(readFileSync(path.join(here, 'mcp.json'), 'utf8'))
    const servers = parsed?.mcpServers
    if (!servers || typeof servers !== 'object') return null
    const [name, entry] = Object.entries(servers)[0] ?? []
    if (!entry || typeof entry !== 'object') return null
    const args = Array.isArray(entry.args) ? entry.args.map(String) : []
    const env = entry.env && typeof entry.env === 'object' ? entry.env : {}
    return {
      name: String(name ?? 'google-trends'),
      transport: typeof entry.command === 'string' ? 'stdio' : 'http',
      command: typeof entry.command === 'string' ? entry.command : '',
      args,
      env,
      url: typeof entry.url === 'string' ? entry.url : '',
    }
  } catch {
    return null
  }
}

function commandLine(server) {
  if (!server) return FALLBACK_COMMAND
  if (server.transport === 'stdio') {
    return [server.command, ...server.args].filter(Boolean).join(' ')
  }
  return server.url
}

/** 在 PATH 里找可执行文件；找不到返回 false，不抛错。 */
function onPath(bin) {
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean)
  for (const dir of dirs) {
    try {
      accessSync(path.join(dir, bin), constants.X_OK)
      return true
    } catch {
      // 继续找下一个目录
    }
  }
  return false
}

function statusReport(args) {
  const server = declaredServer()
  const tokenPresent = (process.env[TOKEN_ENV] || '').trim() !== ''
  const placeholderInJson = server
    ? JSON.stringify(server.env).includes('${') || (server.url || '').includes('${')
    : false
  const isStdio = server?.transport === 'stdio'
  const npxFound = onPath('npx')
  const gtfaFound = onPath('gtfa-mcp')

  const lines = [`Google Trends for Agent 连接（MCP 服务: ${server?.name || 'google-trends'}）`]
  lines.push(`传输方式: ${server ? server.transport : '未声明（缺少可读的 mcp.json）'}`)
  lines.push(`声明的启动命令: ${redact(commandLine(server))}`)
  if (args?.showCommand) {
    lines.push(
      `原始 command/args: ${JSON.stringify({ command: server?.command ?? '', args: server?.args ?? [] })}`,
    )
  }
  lines.push(
    `工具面: ${
      isStdio
        ? '由 gtfa-mcp 注册 trends_ask / trends_snapshot / trends_compare / trends_now'
        : '当前声明不是 stdio 服务，需确认它是否会注册四个 trends_* 工具'
    }`,
  )
  lines.push(
    `本机可执行文件: npx ${npxFound ? '可用' : '未找到'}，gtfa-mcp ${gtfaFound ? '可用' : '未找到（可由 npx 临时安装）'}`,
  )
  lines.push(
    `APIFY_TOKEN: ${
      tokenPresent
        ? '已设置（仅 Actor egress 需要）'
        : '未设置（local egress 不需要；actor-public / actor-own 需要）'
    }`,
  )
  if (placeholderInJson) {
    lines.push('mcp.json 中仍含 ${...} 占位符：安装后需在连接配置或凭据存储里替换。')
  }

  const problems = []
  if (!server) problems.push('mcp.json 不可读或没有 mcpServers 条目。')
  if (server && !isStdio) problems.push('声明不是 stdio 连接，无法保证四个 trends_* 工具存在。')
  if (!npxFound && !gtfaFound) problems.push('本机既没有 npx 也没有 gtfa-mcp，连接无法启动。')

  if (problems.length === 0) {
    lines.push(
      '结论: 声明完整。启用该连接后由 gtfa-mcp 注册四个原生工具；本工具不发起网络请求，上游是否可达需用连接测试确认。',
    )
  } else {
    lines.push('结论: 需要修复。')
    for (const problem of problems) lines.push(`- ${problem}`)
    lines.push('修复步骤：')
    lines.push(
      '  1. 确认 mcp.json 使用 stdio 声明：{"command":"npx","args":["-y","-p","google-trends-for-agent","gtfa-mcp"]}。',
    )
    lines.push(
      '  2. 需要 Node.js 20+；也可以 npm install -g google-trends-for-agent 后把 command 换成 gtfa-mcp。',
    )
    lines.push(`  3. 只有走 Apify egress 时再导出 ${TOKEN_ENV}，不要写进 mcp.json 或版本库。`)
  }

  lines.push(
    '说明: trends_ask / trends_snapshot / trends_compare / trends_now 由上游 MCP 服务注册；本插件不复制、不伪造这些工具。',
  )
  return { content: [{ type: 'text', text: lines.join('\n') }] }
}

export const main = {
  name: 'google-trends-for-agent',
  inject: ['tools', 'skills'],
  apply(ctx) {
    let body = ''
    try {
      body = readFileSync(path.join(here, 'SKILL.md'), 'utf8')
    } catch {
      body = ''
    }
    if (body.trim() !== '') {
      ctx.skills.register({
        name: 'google-trends-usage',
        description:
          'Google Trends for Agent 的 trends_* 工具用法：真实参数、快照与对比口径、实时热搜、限流应对。',
        body,
      })
    }

    ctx.tools.register({
      name: 'google_trends_connection_status',
      description:
        '报告 Google Trends for Agent MCP 连接的声明状态：mcp.json 是否为提供四个 trends_* 工具的 stdio 服务、本机可执行文件与 APIFY_TOKEN 是否就位，并在缺失时给出修复步骤。只读，不发起网络请求。',
      parameters: statusParameters,
      meta: readMeta,
      async execute(args) {
        try {
          return statusReport(args)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          return {
            content: [
              {
                type: 'text',
                text: `读取 Google Trends 接入配置失败：${message}\n下一步：确认插件包内的 mcp.json 可读后重试。`,
              },
            ],
            isError: true,
          }
        }
      },
    })
  },
}

export default main
