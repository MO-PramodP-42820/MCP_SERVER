/**
 * investor.tools.js
 *
 * Entry point for the Investor module — aggregates and registers
 * all investor feature tools on the MCP server.
 *
 * Current features:
 *   ipo — IPO list and detail (get_ipo_list, get_ipo_detail)
 *
 * Add new feature registrations here as the module grows.
 *
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 */

import { registerIpoTools } from './ipo/ipo.tools.js';
import { registerMfTools }  from './mf/mf.tools.js';

export function registerInvestorTools(server) {
  registerIpoTools(server);
  registerMfTools(server);

  // Add more feature registrations here:
  // registerPortfolioTools(server);
}
