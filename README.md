# MOSL Rise App — MCP Server

A Node.js MCP (Model Context Protocol) server that exposes the MOSL Rise App APIs as callable tools. Supports **3 modules** (trader, investor, reports), **3 environments** (uat, pilot, prod), and uses protobuf binary transport with per-endpoint API versioning.

---

## Project Structure

```
mcp/
├── index.js                              # Entry: loads protos, registers all module tools
├── package.json
├── test-apis.js                          # Smoke test for the full login flow
├── README.md
│
├── config/
│   ├── environments.js                   # Base URLs per module × environment (uat/pilot/prod)
│   └── api-versions.js                   # X-Api-Version per endpoint path
│
├── core/
│   ├── http-client.js                    # callApi() + BaseResponse unwrapper + manual proto parser
│   ├── encryption.js                     # AES-128-CBC encrypt/decrypt (mirrors Flutter DataEncryption)
│   ├── proto-loader.js                   # Lazy proto bundle loader/cache
│   └── session.js                        # In-memory auth session state
│
├── modules/
│   ├── login/
│   │   ├── login.constants.js            # Endpoints, ApiState/NextStep enums, next-action hints
│   │   ├── login.service.js              # initialize / identifyUser / validatePanDob / authorize
│   │   └── login.tools.js               # MCP tool definitions (5 tools)
│   ├── trader/
│   │   ├── trader.constants.js           # Trader endpoint paths (stubs ready to fill)
│   │   ├── trader.service.js             # Trader service functions
│   │   └── trader.tools.js              # Trader MCP tools
│   ├── investor/
│   │   ├── investor.constants.js         # Investor endpoint paths
│   │   ├── investor.service.js           # Investor service functions
│   │   └── investor.tools.js            # Investor MCP tools
│   └── reports/
│       ├── reports.constants.js          # Reports endpoint paths
│       ├── reports.service.js            # Reports service functions
│       └── reports.tools.js             # Reports MCP tools
│
└── protos/
    ├── Base/
    │   └── BaseResponse.proto            # BaseResponse wrapper (all APIs)
    ├── Core/
    │   └── MoslCommon.proto              # ApiCore.UserType, Platform, AppType
    ├── TradingCore/
    │   ├── CoreEnums.proto               # TradingCore.ProductType
    │   ├── Exchange.proto                # TradingCore.Exchange
    │   └── MoslCommon.proto              # TradingCore.Platform
    ├── Init/
    │   ├── InitRequest.proto             # InitRequest, AppInfo, DeviceInfo
    │   └── InitResponse.proto            # InitResponseV4, KeyValueEntry, AppLevelConfig
    └── Login/
        └── LoginModels.proto             # All login messages and enums
```

---

## Environments

Select the environment with the `MOSL_ENV` variable (default: `uat`):

```bash
MOSL_ENV=uat    node index.js   # UAT  (default)
MOSL_ENV=pilot  node index.js   # Pilot / Staging
MOSL_ENV=prod   node index.js   # Production
```

### Base URL mapping per module and environment

| Module | UAT | Pilot | Prod |
|--------|-----|-------|------|
| **init** | `tradingapi.motilaloswaluat.com/TradingApiV2/` | `stagingapi.motilaloswal.com/TradingApiV2/` | `tradingapi.mofsl.net/TradingApiV2/` |
| **trader** | `tradingapi.motilaloswaluat.com/TradingApiV2/` | `stagingapi.motilaloswal.com/TradingApiV2/` | `tradingapi.mofsl.net/TradingApiV2/` |
| **investor** | `dic541g2t9.execute-api.ap-south-1.amazonaws.com/dev/` | `r8jqgcdx92.execute-api.ap-south-1.amazonaws.com/test/` | `api.riseapp.in/` |
| **login** | `api.dev.riseapp.in/userlogin/` | `api.pilot.riseapp.in/userlogin/` | `api.riseapp.in/userlogin/` |
| **reports** | `onlinereportsuat.motilaloswaluat.com/StratX_API/api/MobileApi/` | `moalgo.motilaloswal.com/stratx_api_preprod/api/MobileApi/` | `stratx.motilaloswal.com/Stratx_Api_V2/api/MobileApi/` |
| **pwm** | `api.dev.riseapp.in/pwmapiv2/` | `api.pilot.riseapp.in/pwmapiv2/` | `api.riseapp.in/pwmapiv2/` |

---

## API Versioning

Every endpoint's `X-Api-Version` header is registered in `config/api-versions.js`. Add new entries there when integrating additional APIs.

| Endpoint | Version |
|----------|---------|
| `api/Init` | `4.0` |
| `api/Login/IdentifyUser` | `1.0` |
| `api/Login/ValidatePanDob` | `1.0` |
| `api/Login/Authorize` | `1.0` |
| `api/Login/ValidateOtp` | `1.0` |
| `api/Login/Logout` | `1.0` |
| `api/Login/RefreshToken` | `1.0` |
| *(all others)* | `1.0` *(default fallback)* |

Available version strings (from Flutter `Constants`): `1.0` `1.1` `1.2` `2.0` `2.1` `2.2` `3.0` `3.1` `3.2` `4.0` `4.1` `4.2` `4.3` `4.4` `5.0`

---

## Prerequisites

- Node.js v18+
- npm

---

## Installation

```bash
cd /Users/pramodpatil/Desktop/MCP-Scratch/Login/mcp
npm install
```

---

## Running the Server

```bash
# UAT (default)
node index.js

# Pilot
MOSL_ENV=pilot node index.js

# Production
MOSL_ENV=prod node index.js
```

The server communicates over **stdio** (MCP standard transport). Startup logs go to stderr.

### Other environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `MOSL_ENV` | `uat` | Active environment: `uat` \| `pilot` \| `prod` |
| `MOSL_APP_VERSION` | `6.0.75(UAT-1)` | App version string sent in InitRequest |
| `MOSL_APP_VERSION_CODE` | `6071` | App version code sent in InitRequest |

---

## Smoke Testing

```bash
# UAT (default)
TEST_CLIENT_CODE=EMUM378474 \
TEST_PAN_DOB=<pan_or_dob> \
TEST_PASSWORD=<password> \
node test-apis.js

# Pilot
MOSL_ENV=pilot \
TEST_CLIENT_CODE=<code> \
TEST_PAN_DOB=<pan_or_dob> \
TEST_PASSWORD=<password> \
node test-apis.js
```

Expected output (UAT):
```
=== MOSL Login API Full Flow Smoke Test — UAT ===

1️⃣  Initialize
  ✅  appId = 2a8f9a2e-...

2️⃣  IdentifyUser  (clientCode=...)
  ✅  apiState=ValidatePanDob, clientName=..., loginToken=(set)

3️⃣  ValidatePanDob
  ✅  nextStep=Authorize, loginToken=(updated)

4️⃣  Authorize
  ✅  Login SUCCESS
  ℹ️   accessToken=eyJhbGci...
  ℹ️   expiresIn=2400 seconds

=== Done ===
```

---

## Claude Desktop Integration

Add to `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "mosl-mcp": {
      "command": "node",
      "args": ["/Users/pramodpatil/Desktop/MCP-Scratch/Login/mcp/index.js"],
      "env": {
        "MOSL_ENV": "uat"
      }
    }
  }
}
```

Restart Claude Desktop after saving.

---

## Login Flow

All post-login module tools (trader, investor, reports) require a completed login flow to obtain the `accessToken`.

```
┌─────────────┐
│  initialize │  → appId  (AES key seed, required for encryption)
└──────┬──────┘
       │ appId stored in session
       ▼
┌───────────────┐
│ identify_user │  → loginToken + apiState
└──────┬────────┘
       │
       ├─ apiState == ValidatePanDob ──►┌──────────────────┐
       │                                │ validate_pan_dob │ → new loginToken + nextStep
       │                                └────────┬─────────┘
       │                                         │
       └─────────────────────────────────────────┘
       │ loginToken available
       ▼
┌───────────┐
│ authorize │  → accessToken + refreshToken + LoginInfo
└───────────┘
       │ accessToken stored in session
       │
       ├─► trader tools   (orders, watchlist, positions)
       ├─► investor tools (portfolio, MF, IPO)
       └─► reports tools  (P&L, ledger, tax)
```

### ApiState → Next Action

| ApiState | Next action |
|----------|-------------|
| `PasswordRequired` | Call `authorize` directly |
| `ValidatePanDob` | Call `validate_pan_dob`, then `authorize` |
| `FirstTimePasswordLogin` | Call `validate_pan_dob` (`purpose=SetNewPassword`), then `authorize` |
| `PasswordExpired` | Password must be reset |
| `OtpSent` | OTP flow (not handled here) |
| `PinRequired` | mPIN flow (not handled here) |
| `NotFound` | Check input and retry |
| `Dormant` | Account needs reactivation |

---

## Tools Reference

### Login Module

#### `initialize`
Calls the Init API to register the device and obtain an `appId`. **Must be called first in every session.**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `os` | `android \| ios` | `android` | Target platform |
| `os_version` | string | `13` | OS version |
| `device_model` | string | `sdk_gphone64_arm64` | Device model |
| `device_vendor` | string | `Google` | Device manufacturer |
| `device_uuid` | string | `mcp-node-client-001` | Stable unique device UUID |

Returns: `appId`, `currentTime`

---

#### `identify_user`
Identifies the user and returns the current `apiState` and a short-lived `loginToken` (5-min TTL).

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `input` | string | required | ClientCode / mobile / email (AES-encrypted) |
| `is_mobile` | boolean | `false` | Set `true` when input is a mobile number |
| `biometric_enabled` | boolean | `false` | Whether biometric auth is available |

Returns: `apiState`, `clientCode`, `clientName`, `userType`, `nextAction`

---

#### `validate_pan_dob`
Validates PAN card or date of birth. Required when `identify_user` returns `apiState = ValidatePanDob`.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `pan_or_dob` | string | required | PAN (`ABCDE1234F`) or DOB (`DD/MM/YYYY`) (AES-encrypted) |
| `purpose` | enum | `Login` | `Login \| SetNewPin \| ChangePin \| InteractiveLogin \| SetNewPassword \| ChangePassword \| TwoFactor` |

Returns: `nextStep`, updated `loginToken` in session

---

#### `authorize`
Final login step — submits the encrypted password. Stores `accessToken` in session.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `password` | string | required | Plain-text password (AES-encrypted before transmission) |

Returns: `accessToken` (truncated), `refreshToken` indicator, `expiresIn`, `LoginInfo`

---

#### `get_session`
Utility — returns masked session state. Useful for debugging.

Returns: `environment`, `appId` (8 chars), token presence flags, `clientCode`, `clientName`, `expiresIn`

---

### Trader Module *(coming soon)*

Will expose: `place_order`, `modify_order`, `cancel_order`, `get_order_book`, `get_trade_book`, `get_positions`, `get_holdings`, `get_watchlist`

---

### Investor Module *(coming soon)*

Will expose: `get_portfolio_summary`, `get_holdings`, `get_mf_portfolio`, `get_ipo_list`, `apply_ipo`

---

### Reports Module *(coming soon)*

Will expose: `get_equity_pnl`, `get_derivatives_pnl`, `get_ledger`, `get_capital_gains`, `get_contract_notes`

---

## Encryption Details

Mirrors Flutter's `DataEncryption.encryptStringWithAppId()`:

```
algorithm : AES-128-CBC
key       : appId.substring(0, 16)  →  UTF-8 bytes (16 bytes)
IV        : same as key
padding   : PKCS7
output    : Base64-encoded ciphertext
```

Implementation: `core/encryption.js`

---

## API Transport

All requests use **protobuf binary encoding**:

```
Content-Type:  application/x-protobuf
Accept:        application/x-protobuf
X-Api-Version: <from config/api-versions.js>
Authorization: Bearer <loginToken or accessToken>
AppId:         <appId from initialize>
os / osVersion / model / uuid: <device headers>
```

All responses are wrapped in `BaseResponse { data: google.protobuf.Any | error: ApiError }`. The `callApi()` function in `core/http-client.js` unwraps this automatically.

Implementation: `core/http-client.js`

---

## Adding a New API

1. **Add endpoint path** to the module's `constants.js`:
   ```js
   export const TRADER_ENDPOINTS = {
     placeOrder: 'api/Order/PlaceOrder',
   };
   ```

2. **Register API version** in `config/api-versions.js`:
   ```js
   'api/Order/PlaceOrder': '2.0',
   ```

3. **Add proto files** to `protos/` and register the bundle in `core/proto-loader.js`:
   ```js
   const BUNDLES = {
     trader: ['Base/BaseResponse.proto', 'Trader/OrderModels.proto'],
   };
   ```

4. **Add service function** in the module's `service.js`:
   ```js
   export async function placeOrder({ accessToken, appId, deviceInfo, ...params }) {
     return callApi({ baseUrl: getBaseUrl('trader'), endpoint: TRADER_ENDPOINTS.placeOrder, ... });
   }
   ```

5. **Add MCP tool** in the module's `tools.js`:
   ```js
   server.tool('place_order', 'Place a buy/sell order.', { ... }, async (params) => { ... });
   ```

---

## Session Lifecycle

Session state is held **in memory** and scoped to one server process. Not persisted to disk.

| Field | Set by | Used by |
|-------|--------|---------|
| `appId` | `initialize` | All tools (AES encryption key) |
| `deviceInfo` | `initialize` | All subsequent API calls |
| `loginToken` | `identify_user`, `validate_pan_dob` | `validate_pan_dob`, `authorize` |
| `clientCode`, `clientName` | `identify_user` | `get_session`, downstream tools |
| `accessToken`, `refreshToken` | `authorize` | Trader / Investor / Reports tools |
| `expiresIn`, `reLoginAfter` | `authorize` | Token refresh logic |

---

## Proto Sources

The `.proto` files in `protos/` are extracted from the MOSL Rise App monorepo:

| Local path | Monorepo source |
|------------|----------------|
| `protos/Login/LoginModels.proto` | `packages/m_pin_proto/proto/Login/LoginModels.proto` |
| `protos/Init/InitRequest.proto` | `packages/trader_proto_gen/proto/Init/InitRequest.proto` |
| `protos/Init/InitResponse.proto` | `packages/trader_proto_gen/proto/Init/InitResponse.proto` |
| `protos/Base/BaseResponse.proto` | `packages/trader_proto_gen/proto/Base/BaseResponse.proto` |
| `protos/Core/MoslCommon.proto` | `packages/m_pin_proto/proto/Core/MoslCommon.proto` |
| `protos/TradingCore/*.proto` | `packages/trader_proto_gen/proto/TradingCore/` |

---

## Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| `@modelcontextprotocol/sdk` | ^1.0.0 | MCP server framework |
| `protobufjs` | ^7.2.5 | Protobuf encode/decode |
| `axios` | ^1.6.0 | HTTP client (arraybuffer response type) |
| `zod` | ^3.22.0 | Tool input schema validation |
