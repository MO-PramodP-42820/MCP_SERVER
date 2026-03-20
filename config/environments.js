/**
 * environments.js
 *
 * Base URL configuration for all 3 environments: uat | pilot | prod
 *
 * Select environment via MOSL_ENV environment variable (default: uat).
 *
 * Module → base URL mapping:
 *   init     — MOSL Trading API (Init handshake, required by all modules)
 *   trader   — Trading APIs (orders, watchlist, scrip data, charts)
 *   investor — Superapp/Investor APIs (MF, IPO, portfolio, home)
 *   login    — User auth APIs (IdentifyUser, ValidatePanDob, Authorize)
 *   reports  — Reports/StratX APIs
 *   pwm      — Wealth Management APIs
 */

export const ENVIRONMENTS = {
  uat: {
    init:     'https://tradingapi.motilaloswaluat.com/TradingApiV2/',
    trader:   'https://tradingapi.motilaloswaluat.com/TradingApiV2/',
    investor: 'https://dic541g2t9.execute-api.ap-south-1.amazonaws.com/dev/',
    login:    'https://api.dev.riseapp.in/userlogin/',
    reports:  'https://onlinereportsuat.motilaloswaluat.com/StratX_API/api/MobileApi/',
    pwm:      'https://api.dev.riseapp.in/pwmapiv2/',
  },
  pilot: {
    init:     'https://stagingapi.motilaloswal.com/TradingApiV2/',
    trader:   'https://stagingapi.motilaloswal.com/TradingApiV2/',
    investor: 'https://r8jqgcdx92.execute-api.ap-south-1.amazonaws.com/test/',
    login:    'https://api.pilot.riseapp.in/userlogin/',
    reports:  'https://moalgo.motilaloswal.com/stratx_api_preprod/api/MobileApi/',
    pwm:      'https://api.pilot.riseapp.in/pwmapiv2/',
  },
  prod: {
    init:     'https://tradingapi.mofsl.net/TradingApiV2/',
    trader:   'https://tradingapi.mofsl.net/TradingApiV2/',
    investor: 'https://api.riseapp.in/',
    login:    'https://api.riseapp.in/userlogin/',
    reports:  'https://stratx.motilaloswal.com/Stratx_Api_V2/api/MobileApi/',
    pwm:      'https://api.riseapp.in/pwmapiv2/',
  },
};

const envName = (process.env.MOSL_ENV ?? 'uat').toLowerCase();

if (!ENVIRONMENTS[envName]) {
  process.stderr.write(
    `[config] Unknown MOSL_ENV="${envName}". Valid values: uat | pilot | prod. Defaulting to uat.\n`
  );
}

/** Active environment name */
export const ENV_NAME = ENVIRONMENTS[envName] ? envName : 'uat';

/** Active environment URL map */
export const ENV = ENVIRONMENTS[ENV_NAME];

/**
 * Returns the base URL (with trailing slash) for a given module.
 * @param {'init'|'trader'|'investor'|'login'|'reports'|'pwm'} module
 * @returns {string}
 */
export function getBaseUrl(module) {
  const url = ENV[module];
  if (!url) {
    throw new Error(
      `Unknown module "${module}". Valid values: init, trader, investor, login, reports, pwm`
    );
  }
  return url;
}
