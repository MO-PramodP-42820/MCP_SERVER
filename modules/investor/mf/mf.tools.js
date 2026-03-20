/**
 * mf.tools.js
 *
 * MCP tool definitions for the Mutual Fund Compare module.
 *
 * Tools:
 *   compare_mf  — Compare 2–4 mutual funds side-by-side with full details,
 *                 returns comparison, holdings, sectors, and technical params.
 */

import { z } from 'zod';
import { fetchFundDetails, fetchFundNav, fetchKnowFund } from './mf.service.js';
import { formatMfComparison } from './mf.formatter.js';
import session    from '../../../core/session.js';
import { ENV_NAME } from '../../../config/environments.js';

// ── Response helpers ──────────────────────────────────────────────────────────

function ok(text) {
  return { content: [{ type: 'text', text }] };
}

function err(message) {
  return {
    content: [{ type: 'text', text: `❌  Error: ${message}` }],
    isError: true,
  };
}

function requireAuth() {
  if (!session.accessToken) {
    return err(
      'You are not logged in. Complete the login flow first:\n' +
      "  1. Call 'initialize'\n" +
      "  2. Call 'identify_user'\n" +
      "  3. Call 'validate_pan_dob' (if required)\n" +
      "  4. Call 'authorize'"
    );
  }
  return null;
}

// ── Tool registration ─────────────────────────────────────────────────────────

/**
 * Register MF tools on the MCP server.
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 */
export function registerMfTools(server) {

  // ── compare_mf ────────────────────────────────────────────────────────────
  server.tool(
    'compare_mf',
    'Compare 2 to 4 mutual funds side-by-side using their ISIN codes. ' +
    'Shows a comprehensive comparison including: fund overview (category, risk, rating, AUM), ' +
    'investment details (min SIP, expense ratio, exit load), ' +
    'historical returns (1M/3M/6M/1Y/3Y/5Y/10Y) with winner highlights 🏆, ' +
    'category rankings, NAV performance sparkline, ' +
    'fund manager details, top holdings, market cap allocation, ' +
    'top sectors, and technical parameters (Sharpe, Alpha, Beta, Std Dev). ' +
    'Requires login. Get ISINs from a fund search or the app.',
    {
      isins: z.array(z.string().min(5))
        .min(2)
        .max(4)
        .describe(
          'Array of 2 to 4 ISIN codes to compare. ' +
          'Example: ["INF090I01JF0", "INF769K01EW2"]. ' +
          'ISIN format: 12-character alphanumeric code starting with "INF".'
        ),
      tenure: z.enum(['3M', '6M', '1Y', '3Y', '5Y', 'MAX'])
        .default('1Y')
        .describe(
          'Time period for the NAV performance chart. ' +
          '3M=3 months, 6M=6 months, 1Y=1 year (default), ' +
          '3Y=3 years, 5Y=5 years, MAX=since inception.'
        ),
    },
    async ({ isins, tenure }) => {
      const authErr = requireAuth();
      if (authErr) return authErr;

      const uniqueIsins = [...new Set(isins)];
      if (uniqueIsins.length < 2) {
        return err('Please provide at least 2 different ISIN codes to compare.');
      }

      try {
        // Fetch all 3 data sources in parallel
        const [funds, navData, knowFunds] = await Promise.all([
          fetchFundDetails({ isins: uniqueIsins, accessToken: session.accessToken }),
          fetchFundNav({    isins: uniqueIsins, tenure, accessToken: session.accessToken }),
          fetchKnowFund({   isins: uniqueIsins, accessToken: session.accessToken }),
        ]);

        if (!funds.length) {
          return err(
            'No fund data returned for the provided ISINs. ' +
            'Please verify the ISIN codes are correct and try again.'
          );
        }

        const text = formatMfComparison(funds, navData, knowFunds, tenure, ENV_NAME);
        return ok(text);

      } catch (e) {
        return err(e.message);
      }
    }
  );
}
