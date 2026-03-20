/**
 * index.js — MOSL Rise App MCP Server
 *
 * Entry point: loads proto definitions, creates the MCP server,
 * and delegates tool registration to each module.
 *
 * Modules:
 *   login    — Auth flow (Init → IdentifyUser → ValidatePanDob → Authorize)
 *   trader   — Trading APIs (orders, watchlist, positions, holdings)
 *   investor — Investor/Superapp APIs (MF, IPO, portfolio, home)
 *   reports  — Reports/StratX APIs (P&L, ledger, tax reports)
 *
 * Environment:
 *   Set MOSL_ENV=uat|pilot|prod (default: uat)
 *
 * Transport: stdio — compatible with Claude Desktop and any MCP client.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { loadProtos } from './core/proto-loader.js';
import { ENV_NAME, ENV } from './config/environments.js';

import { registerLoginTools }    from './modules/login/login.tools.js';
import { registerTraderTools }   from './modules/trader/trader.tools.js';
import { registerInvestorTools } from './modules/investor/investor.tools.js';
import { registerReportsTools }  from './modules/reports/reports.tools.js';

// ── Server instance ────────────────────────────────────────────────────────────
const server = new McpServer({
  name:    'mosl-mcp',
  version: '2.0.0',
});

// ── Register module tools ──────────────────────────────────────────────────────
registerLoginTools(server);
registerTraderTools(server);
registerInvestorTools(server);
registerReportsTools(server);

// ── Boot ───────────────────────────────────────────────────────────────────────
async function main() {
  await loadProtos();

  const transport = new StdioServerTransport();
  await server.connect(transport);

  // stderr only — stdout is reserved for MCP protocol messages
  console.error('[mosl-mcp] Server running');
  console.error(`[mosl-mcp] Environment : ${ENV_NAME}`);
  console.error(`[mosl-mcp] Init URL    : ${ENV.init}`);
  console.error(`[mosl-mcp] Login URL   : ${ENV.login}`);
  console.error(`[mosl-mcp] Trader URL  : ${ENV.trader}`);
  console.error(`[mosl-mcp] Investor URL: ${ENV.investor}`);
  console.error(`[mosl-mcp] Reports URL : ${ENV.reports}`);
}

main().catch(err => {
  console.error('[mosl-mcp] Fatal error:', err);
  process.exit(1);
});
