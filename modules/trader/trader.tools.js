/**
 * trader.tools.js
 *
 * MCP tool definitions for the Trader module.
 *
 * Register tools here as trader APIs are integrated.
 * Each tool requires a valid accessToken in session (call login flow first).
 *
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 */
export function registerTraderTools(server) {
  // Tools will be added here as trader APIs are integrated.
  // Example structure:
  //
  // server.tool(
  //   'place_order',
  //   'Place a new buy or sell order.',
  //   {
  //     exchange:    z.enum(['NSE', 'BSE']).describe('Exchange'),
  //     symbol:      z.string().describe('Trading symbol e.g. "RELIANCE"'),
  //     quantity:    z.number().int().positive().describe('Number of shares'),
  //     order_type:  z.enum(['MARKET', 'LIMIT']).describe('Order type'),
  //     price:       z.number().optional().describe('Limit price (required for LIMIT orders)'),
  //     transaction: z.enum(['BUY', 'SELL']).describe('Transaction type'),
  //   },
  //   async (params) => {
  //     if (!session.accessToken) return err('Not logged in. Complete the login flow first.');
  //     const result = await placeOrder({ accessToken: session.accessToken, ...params });
  //     return ok(result);
  //   }
  // );
}
