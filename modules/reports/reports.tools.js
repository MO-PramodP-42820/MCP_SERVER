/**
 * reports.tools.js
 *
 * MCP tool definitions for the Reports module.
 *
 * Register tools here as reports APIs are integrated.
 * Each tool requires a valid accessToken in session (complete login flow first).
 *
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 */
export function registerReportsTools(server) {
  // Tools will be added here as reports APIs are integrated.
  // Example structure:
  //
  // server.tool(
  //   'get_equity_pnl',
  //   'Fetch equity profit & loss report for the given date range.',
  //   {
  //     from_date: z.string().describe('Start date in DD/MM/YYYY format'),
  //     to_date:   z.string().describe('End date in DD/MM/YYYY format'),
  //   },
  //   async ({ from_date, to_date }) => {
  //     if (!session.accessToken) return err('Not logged in. Complete the login flow first.');
  //     const result = await getEquityPnl({ accessToken: session.accessToken, fromDate: from_date, toDate: to_date });
  //     return ok(result);
  //   }
  // );
}
