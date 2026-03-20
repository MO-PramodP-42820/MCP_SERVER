/**
 * ipo.tools.js
 *
 * MCP tool definitions for the IPO module.
 *
 * Tools:
 *   get_ipo_list    — Fetch all IPOs (current / upcoming / closed / listed)
 *   get_ipo_detail  — Full details for a single IPO by issueId
 */

import { z } from 'zod';
import { fetchIpoList, fetchIpoDetail } from './ipo.service.js';
import { formatIpoList, formatIpoDetail } from './ipo.formatter.js';
import session from '../../../core/session.js';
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
 * Register IPO tools on the MCP server.
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 */
export function registerIpoTools(server) {

  // ── get_ipo_list ─────────────────────────────────────────────────────────────
  server.tool(
    'get_ipo_list',
    'Fetch the complete IPO dashboard showing all IPOs grouped into four categories: ' +
    'Open Now, Upcoming, Closed, and Listed. ' +
    'Includes price band, subscription status with demand indicators, closing urgency alerts, ' +
    'and listing gains for completed IPOs. Requires login (call initialize + authorize flow first).',
    {},
    async () => {
      const authErr = requireAuth();
      if (authErr) return authErr;

      try {
        const dashboard = await fetchIpoList({
          accessToken: session.accessToken,
          appId:       session.appId,
          deviceInfo:  session.deviceInfo,
        });
        const text = formatIpoList(dashboard, ENV_NAME);
        return ok(text);
      } catch (e) {
        return err(e.message);
      }
    }
  );

  // ── get_ipo_detail ────────────────────────────────────────────────────────────
  server.tool(
    'get_ipo_detail',
    'Fetch full details for a specific IPO by its issueId. ' +
    'Returns issue overview, key dates, subscription breakdown by investor category ' +
    '(QIB / NII / Retail / Employee), investor category limits, analyst view, ' +
    'company profile, and 3-year financial summary. ' +
    "Use get_ipo_list first to discover issueIds. Requires login.",
    {
      issue_id: z.string()
        .min(1)
        .describe(
          'The IPO issueId returned by get_ipo_list (the "Issue ID" field). ' +
          'Example: "1234" or "IPO-ABC-2025".'
        ),
      is_active: z.boolean()
        .default(true)
        .describe(
          'true for open or upcoming IPOs, false for closed or listed IPOs. ' +
          'If unsure, try true first; use false if you get no data.'
        ),
    },
    async ({ issue_id, is_active }) => {
      const authErr = requireAuth();
      if (authErr) return authErr;

      try {
        const detail = await fetchIpoDetail({
          issueId:     issue_id,
          isActive:    is_active ? 1 : 0,
          accessToken: session.accessToken,
          appId:       session.appId,
          deviceInfo:  session.deviceInfo,
        });
        const text = formatIpoDetail(detail, ENV_NAME);
        return ok(text);
      } catch (e) {
        return err(e.message);
      }
    }
  );
}
