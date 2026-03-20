# MOSL Rise App — Password-Based Login MCP Server

A Node.js MCP (Model Context Protocol) server that exposes the MOSL Rise App password-based login flow as callable tools. Implements the full **Init → IdentifyUser → ValidatePanDob → Authorize** sequence using protobuf binary transport.

---

## Project Structure

```
mcp/
├── index.js                          # Main MCP server entry point
├── package.json
├── README.md
├── src/
│   ├── encryption.js                 # AES-128-CBC/PKCS7 encryption (mirrors Flutter DataEncryption)
│   ├── proto-client.js               # Protobuf loader + axios HTTP client
│   └── session.js                    # In-memory session state
└── protos/
    ├── Core/
    │   └── MoslCommon.proto          # ApiCore.UserType, Platform, AppType
    ├── TradingCore/
    │   ├── MoslCommon.proto          # TradingCore.Platform
    │   ├── CoreEnums.proto           # TradingCore.ProductType
    │   └── Exchange.proto            # TradingCore.Exchange
    ├── Init/
    │   ├── InitRequest.proto         # InitRequest, AppInfo, DeviceInfo
    │   └── InitResponse.proto        # InitResponse, KeyValueEntry, AppLevelConfig
    └── Login/
        └── LoginModels.proto         # All login messages and enums
```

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

> If you hit an npm cache permission error, install with a temp cache:
> ```bash
> npm install --cache /tmp/npm-cache
> ```

---

## Running the Server

```bash
node index.js
```

The server communicates over **stdio** (MCP standard transport). Startup logs are written to stderr.

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `MOSL_INIT_BASE_URL` | `https://api.dev.riseapp.in/` | Base URL for Init API |
| `MOSL_LOGIN_BASE_URL` | `https://api.dev.riseapp.in/userlogin/` | Base URL for Login APIs |
| `MOSL_APP_VERSION` | `6.0.75(UAT-1)` | App version string sent in InitRequest |
| `MOSL_APP_VERSION_CODE` | `6071` | App version code sent in InitRequest |

Override example:
```bash
MOSL_LOGIN_BASE_URL=https://api.uat.riseapp.in/userlogin/ node index.js
```

---

## Claude Desktop Integration

Add the following to `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "mosl-login": {
      "command": "node",
      "args": ["/Users/pramodpatil/Desktop/MCP-Scratch/Login/mcp/index.js"]
    }
  }
}
```

Restart Claude Desktop after saving.

---

## Login Flow

```
┌─────────────┐     appId (for encryption)
│  initialize │ ──────────────────────────────┐
└─────────────┘                               │
                                              ▼
┌───────────────┐   loginToken + ApiState    AES key = appId[0:16]
│ identify_user │ ───────────────────────────────────────────────►
└───────────────┘
        │
        │ ApiState == ValidatePanDob?
        ▼
┌──────────────────┐   new loginToken + NextStep
│ validate_pan_dob │ ──────────────────────────►
└──────────────────┘
        │
        │ NextStep == Authorize
        ▼
┌───────────┐   accessToken + refreshToken + LoginInfo
│ authorize │ ──────────────────────────────────────►
└───────────┘
```

### ApiState → Next Action Mapping

| ApiState | What to do next |
|----------|----------------|
| `PasswordRequired` | Call `authorize` directly |
| `ValidatePanDob` | Call `validate_pan_dob` first, then `authorize` |
| `FirstTimePasswordLogin` | Call `validate_pan_dob` (purpose=`SetNewPassword`), then `authorize` |
| `PasswordExpired` | Password must be reset before login |
| `OtpSent` | OTP flow required (not handled by this server) |
| `PinRequired` | mPIN flow — use the mPIN MCP server instead |
| `NotFound` | Check clientCode / mobile / email and retry |
| `Dormant` | Account needs reactivation via the app |

---

## Tools Reference

### 1. `initialize`

Calls the Init API to register the device and obtain an `appId`. The `appId` is the AES encryption key seed — **must be called first in every session**.

**Input parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `os` | `ANDROID \| IOS` | `ANDROID` | Target platform |
| `os_version` | string | `13` | OS version (e.g. `"17.2"` for iOS) |
| `device_model` | string | `sdk_gphone64_arm64` | Device model identifier |
| `device_vendor` | string | `Google` | Device manufacturer |
| `device_uuid` | string | `mcp-node-client-001` | Unique device UUID — use a stable value |

**Returns:** `appId`, `currentTime`, `config`, `updateInfo`

---

### 2. `identify_user`

Identifies the user by clientCode, mobile number, or email. Returns the current `ApiState` and a short-lived `loginToken` (5-minute TTL).

**Input parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `input` | string | required | ClientCode (e.g. `EMUM378474`), mobile (`+91...`), or email |
| `is_mobile` | boolean | `false` | Set `true` when input is a mobile number |
| `biometric_enabled` | boolean | `false` | Whether biometric auth is available |

**Returns:** `apiState`, `clientCode`, `clientName`, `userType`, `nextAction` guidance

> The `input` value is AES-encrypted with the `appId` before transmission.

---

### 3. `validate_pan_dob`

Validates the user's PAN card number or date of birth. Required when `identify_user` returns `apiState = ValidatePanDob`. Returns a refreshed `loginToken`.

**Input parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `pan_or_dob` | string | required | PAN (`ABCDE1234F`) or DOB (`DD/MM/YYYY`) |
| `purpose` | enum | `Login` | Validation purpose — use `Login` for standard login |

**Purpose enum values:** `Login`, `SetNewPin`, `ChangePin`, `InteractiveLogin`, `SetNewPassword`, `ChangePassword`, `TwoFactor`

**Returns:** `nextStep` (e.g. `Authorize`), updated `loginToken` in session

> The `pan_or_dob` value is AES-encrypted with the `appId` before transmission.

---

### 4. `authorize`

Final step — submits the encrypted password using the current `loginToken`. On success returns the `accessToken`, `refreshToken`, and full `LoginInfo`.

**Input parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `password` | string | required | User's plain-text password (encrypted before sending) |

**Returns:** `accessToken` (truncated), `refreshToken` indicator, `expiresIn`, full `LoginInfo`

> The `password` is AES-encrypted with the `appId` before transmission.

---

### 5. `get_session`

Utility tool — returns current in-memory session state with sensitive values masked. Useful for debugging or confirming which steps have been completed.

**Input parameters:** none

**Returns:** `appId` (first 8 chars), `loginToken` presence, `clientCode`, `clientName`, `accessToken` (first 20 chars), `sessionNo`, etc.

---

## Encryption Details

Mirrors Flutter's `DataEncryption.encryptStringWithAppId()`:

```
algorithm : AES-128-CBC
key       : appId.substring(0, 16)  →  UTF-8 bytes (16 bytes)
iv        : same as key
padding   : PKCS7
output    : Base64-encoded ciphertext
```

Implementation: `src/encryption.js`

---

## API Transport

All requests use **protobuf binary encoding**:

```
Content-Type:  application/x-protobuf
Accept:        application/x-protobuf
X-Api-Version: 1.0
Authorization: Bearer <loginToken>   (where required)
```

Implementation: `src/proto-client.js`

---

## Endpoints Used

| Tool | Method | Endpoint |
|------|--------|----------|
| `initialize` | POST | `{INIT_BASE_URL}api/Init` |
| `identify_user` | POST | `{LOGIN_BASE_URL}api/Login/IdentifyUser` |
| `validate_pan_dob` | POST | `{LOGIN_BASE_URL}api/Login/ValidatePanDob` |
| `authorize` | POST | `{LOGIN_BASE_URL}api/Login/Authorize` |

---

## Proto Sources

The `.proto` files in `protos/` are extracted from the MOSL Rise App monorepo:

| Local path | Source in monorepo |
|------------|--------------------|
| `protos/Login/LoginModels.proto` | `packages/m_pin_proto/proto/Login/LoginModels.proto` |
| `protos/Init/InitRequest.proto` | `packages/trader_proto_gen/proto/Init/InitRequest.proto` |
| `protos/Init/InitResponse.proto` | `packages/trader_proto_gen/proto/Init/InitResponse.proto` |
| `protos/Core/MoslCommon.proto` | `packages/m_pin_proto/proto/Core/MoslCommon.proto` |
| `protos/TradingCore/*.proto` | `packages/trader_proto_gen/proto/TradingCore/` |

---

## Session Lifecycle

Session state is held **in memory** and is scoped to one server process lifetime. It is not persisted to disk.

| Field | Set by | Used by |
|-------|--------|---------|
| `appId` | `initialize` | All tools (encryption key seed) |
| `loginToken` | `identify_user`, `validate_pan_dob` | `validate_pan_dob`, `authorize` |
| `clientCode`, `clientName` | `identify_user` | `get_session` |
| `accessToken`, `refreshToken` | `authorize` | Downstream API calls |

---

## Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| `@modelcontextprotocol/sdk` | ^1.0.0 | MCP server framework |
| `protobufjs` | ^7.2.5 | Protobuf encode/decode |
| `axios` | ^1.6.0 | HTTP client (arraybuffer response type) |
| `zod` | ^3.22.0 | Tool input schema validation |
