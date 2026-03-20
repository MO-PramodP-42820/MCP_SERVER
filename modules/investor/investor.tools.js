/**
 * investor.tools.js
 *
 * MCP tool definitions for the Investor module.
 *
 * Register tools here as investor APIs are integrated.
 * Each tool requires a valid accessToken in session (complete login flow first).
 *
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 */
export function registerInvestorTools(server) {
  // Tools will be added here as investor APIs are integrated.
  // Example structure:
  //
  // server.tool(
  //   'get_portfolio_summary',
  //   'Fetch the investor portfolio summary including holdings value and P&L.',
  //   {},
  //   async () => {
  //     if (!session.accessToken) return err('Not logged in. Complete the login flow first.');
  //     const result = await getPortfolioSummary({ accessToken: session.accessToken, ... });
  //     return ok(result);
  //   }
  // );
}
