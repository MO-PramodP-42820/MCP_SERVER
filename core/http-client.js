/**
 * http-client.js
 *
 * Protobuf HTTP client for MOSL Rise App APIs.
 *
 * All MOSL APIs:
 *   - Accept and return:  application/x-protobuf
 *   - Wrap responses in:  BaseResponse { data: google.protobuf.Any | error: ApiError }
 *
 * callApi() encodes the request proto, posts it, unwraps BaseResponse,
 * and returns the decoded inner message as a plain JS object.
 */

import axios from 'axios';
import { getApiVersion } from '../config/api-versions.js';

const APP_VERSION = process.env.MOSL_APP_VERSION ?? '6.0.75(UAT-1)';

// ── Manual wire-format helpers ─────────────────────────────────────────────────

/**
 * Read a protobuf varint from buf starting at pos.
 * @returns {{ value: number, nextPos: number }}
 */
function readVarint(buf, pos) {
  let value = 0, shift = 0, b;
  do {
    if (pos >= buf.length) throw new RangeError('Varint extends past buffer end');
    b = buf[pos++];
    value |= (b & 0x7f) << shift;
    shift += 7;
  } while (b & 0x80);
  return { value, nextPos: pos };
}

/**
 * Extract the inner message bytes from a BaseResponse-wrapped protobuf buffer.
 *
 * Server always returns one of:
 *   BaseResponse { data[1] = Any { type_url[1], value[2] } }
 *   BaseResponse { error[2] = ApiError { code[1], message[2] } }
 *
 * @param {Buffer} rawBuf
 * @returns {{ valueBytes: Buffer, typeUrl: string }}
 * @throws if the server returned an ApiError
 */
function parseBaseResponse(rawBuf) {
  let pos = 0;

  while (pos < rawBuf.length) {
    const tagByte = rawBuf[pos++];
    const fieldNum = tagByte >>> 3;
    const wireType = tagByte & 0x7;

    if (wireType !== 2) {
      // Skip non-length-delimited fields
      if (wireType === 0) { while (rawBuf[pos++] & 0x80) {} }
      continue;
    }

    const { value: fieldLen, nextPos } = readVarint(rawBuf, pos);
    pos = nextPos;
    const fieldStart = pos;
    pos += fieldLen;

    if (fieldNum === 1) {
      // data = google.protobuf.Any { type_url[1], value[2] }
      let anyPos = fieldStart, typeUrl = '', valueStart = -1, valueLen = 0;
      while (anyPos < fieldStart + fieldLen) {
        const anyTag = rawBuf[anyPos++];
        const af = anyTag >>> 3, aw = anyTag & 0x7;
        if (aw !== 2) { if (aw === 0) { while (rawBuf[anyPos++] & 0x80) {} } continue; }
        const { value: aLen, nextPos: aN } = readVarint(rawBuf, anyPos);
        anyPos = aN;
        if (af === 1) typeUrl = rawBuf.slice(anyPos, anyPos + aLen).toString('utf8');
        else if (af === 2) { valueStart = anyPos; valueLen = aLen; }
        anyPos += aLen;
      }
      if (valueStart >= 0) {
        return { valueBytes: rawBuf.slice(valueStart, valueStart + valueLen), typeUrl };
      }

    } else if (fieldNum === 2) {
      // error = ApiError { code[1]: int32, message[2]: string }
      let errPos = fieldStart, errCode = 0, errMsg = '';
      while (errPos < fieldStart + fieldLen) {
        const errTag = rawBuf[errPos++];
        const ef = errTag >>> 3, ew = errTag & 0x7;
        if (ew === 0) {
          const { value: v, nextPos: n } = readVarint(rawBuf, errPos);
          errPos = n;
          if (ef === 1) errCode = v;
        } else if (ew === 2) {
          const { value: eLen, nextPos: eN } = readVarint(rawBuf, errPos);
          errPos = eN;
          if (ef === 2) errMsg = rawBuf.slice(errPos, errPos + eLen).toString('utf8');
          errPos += eLen;
        } else break;
      }
      const err = new Error(`Server error [${errCode}]: ${errMsg}`);
      err.serverError = { code: errCode, message: errMsg };
      throw err;
    }
  }

  throw new Error('BaseResponse: no data or error field found');
}

/**
 * Safe manual protobuf field parser — never throws on out-of-bounds reads.
 * Works around a protobufjs bug on large buffers (~198 KB+) where uint32()
 * advances pos by 5 bytes past the buffer end.
 *
 * @returns {Map<number, Array>} fieldNum → array of raw values
 */
function parseProtoFields(buf, start = 0, end = buf.length) {
  const fields = new Map();
  let pos = start;

  const safeReadByte = () => (pos < end ? buf[pos++] : 0);

  const readVarintSafe = () => {
    let v = 0, s = 0;
    for (let i = 0; i < 10; i++) {
      const b = safeReadByte();
      v = (v | ((b & 0x7f) * Math.pow(2, s))) >>> 0; // Math.pow avoids JS int32 overflow
      s += 7;
      if (!(b & 0x80)) break;
    }
    return v;
  };

  while (pos < end) {
    const tag = readVarintSafe();
    if (tag === 0) break;
    const fieldNum = tag >>> 3, wireType = tag & 0x7;

    switch (wireType) {
      case 0: {
        const v = readVarintSafe();
        if (!fields.has(fieldNum)) fields.set(fieldNum, []);
        fields.get(fieldNum).push(v);
        break;
      }
      case 1: pos += 8; break;
      case 2: {
        const len = readVarintSafe();
        const ds = pos;
        pos = Math.min(pos + len, end);
        const data = buf.slice(ds, ds + len);
        if (!fields.has(fieldNum)) fields.set(fieldNum, []);
        fields.get(fieldNum).push(data);
        break;
      }
      case 5: pos += 4; break;
      default: pos = end; break;
    }
  }

  return fields;
}

/**
 * Convert a parseProtoFields() Map → plain object using the protobufjs
 * type definition for field-name lookup and type coercion.
 */
function fieldsToObject(root, typeName, fields) {
  const Type = root.lookupType(typeName);
  const obj = {};

  for (const [fieldNum, values] of fields.entries()) {
    const fieldDesc = Object.values(Type.fields).find(f => f.id === fieldNum);
    const key = fieldDesc ? fieldDesc.name : `field${fieldNum}`;

    const coerce = (val) => {
      if (!fieldDesc) return val;
      const t = fieldDesc.type;
      if (t === 'string') return Buffer.isBuffer(val) ? val.toString('utf8') : String(val);
      if (t === 'bytes')  return val;
      if (t === 'bool')   return val !== 0;
      if (['int32','uint32','int64','uint64','float','double'].includes(t)) return val;
      if (Buffer.isBuffer(val) && fieldDesc.resolvedType) {
        return fieldsToObject(
          root,
          fieldDesc.resolvedType.fullName.replace(/^\./, ''),
          parseProtoFields(val)
        );
      }
      return Buffer.isBuffer(val) ? val.toString('utf8') : val;
    };

    const coerced = values.map(coerce);
    obj[key] = fieldDesc?.repeated ? coerced : coerced[coerced.length - 1];
  }

  return obj;
}

/**
 * Unwrap BaseResponse and decode the inner message.
 * Tries protobufjs fast path first; falls back to manual parser on large responses.
 */
function unwrapBaseResponse(root, resType, rawBuf) {
  const { valueBytes } = parseBaseResponse(rawBuf);
  const InnerType = root.lookupType(resType);

  try {
    return InnerType.toObject(InnerType.decode(valueBytes), {
      longs: String, enums: String, defaults: true,
    });
  } catch (e) {
    if (!e.message.startsWith('index out of range')) throw e;
    // Fall through to manual parser for large responses
  }

  return fieldsToObject(root, resType, parseProtoFields(valueBytes));
}

/**
 * Build the standard headers required by all MOSL APIs.
 * Mirrors Flutter's RequestInterceptor.
 *
 * @param {object} opts
 * @param {string} opts.endpointPath   — used to look up X-Api-Version
 * @param {string} [opts.appId]        — AppId header (from Init response)
 * @param {string} [opts.bearerToken]  — Authorization: Bearer value
 * @param {object} [opts.deviceInfo]   — { os, osVersion, model, uuid }
 */
function buildHeaders({ endpointPath = '', appId = '', bearerToken = '', deviceInfo = {} } = {}) {
  const os      = deviceInfo.os        ?? 'android';
  const osVer   = deviceInfo.osVersion ?? '13';
  const model   = deviceInfo.model     ?? 'sdk_gphone64_arm64';
  const uuid    = deviceInfo.uuid      ?? 'mcp-node-client-001';
  const platform = os.toLowerCase() === 'ios' ? 'iOS' : 'Android';

  const headers = {
    'Content-Type':  'application/x-protobuf',
    'Accept':        'application/x-protobuf',
    'X-Api-Version': getApiVersion(endpointPath),
    'User-Agent':    `MoslRiseApp/${APP_VERSION} (${platform}; ${model}; ${osVer})`,
    'os':            os.toLowerCase(),
    'osVersion':     osVer,
    'model':         model,
    'uuid':          uuid,
  };

  if (appId)       headers['AppId']         = appId;
  if (bearerToken) headers['Authorization'] = `Bearer ${bearerToken}`;

  return headers;
}

/**
 * Build a query string that supports repeated array parameters.
 * e.g. buildQuery({ isins: ['A','B'], tenure: '12' }) → "?isins=A&isins=B&tenure=12"
 */
function buildQueryString(params = {}) {
  const parts = [];
  for (const [key, val] of Object.entries(params)) {
    if (Array.isArray(val)) {
      for (const v of val) parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(v)}`);
    } else if (val !== undefined && val !== null && val !== '') {
      parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(val)}`);
    }
  }
  return parts.length ? '?' + parts.join('&') : '';
}

/**
 * Make a JSON-based GET/POST request to a MOSL Superapp API.
 * These APIs use XApiKey (AWS API Gateway) instead of protobuf transport.
 *
 * @param {object}  opts
 * @param {string}  opts.baseUrl          — Module base URL from getBaseUrl()
 * @param {string}  opts.endpoint         — Endpoint path, e.g. 'master/v2/api/MFComparison/fundetails'
 * @param {'GET'|'POST'} [opts.method]    — Default: 'GET'
 * @param {object}  [opts.queryParams]    — Query params; array values become repeated params
 * @param {object}  [opts.body]           — JSON body for POST requests
 * @param {string}  [opts.apiKey]         — XApiKey header value
 * @param {string}  [opts.bearerToken]    — Authorization: Bearer token
 * @param {object}  [opts.deviceInfo]     — { os, osVersion, model, uuid }
 * @returns {Promise<object>}             Parsed JSON response body
 */
export async function callJsonApi({
  baseUrl, endpoint,
  method = 'GET',
  queryParams = {},
  body = null,
  apiKey = '',
  bearerToken = '',
  deviceInfo = {},
}) {
  const qStr = buildQueryString(queryParams);
  const url   = `${baseUrl}${endpoint}${qStr}`;

  const os      = deviceInfo.os        ?? 'android';
  const osVer   = deviceInfo.osVersion ?? '13';
  const model   = deviceInfo.model     ?? 'sdk_gphone64_arm64';
  const uuid    = deviceInfo.uuid      ?? 'mcp-node-client-001';
  const platform = os.toLowerCase() === 'ios' ? 'iOS' : 'Android';

  const headers = {
    'Accept':       'application/json',
    'Content-Type': 'application/json',
    'X-Api-Version': '1.0',
    'User-Agent':   `MoslRiseApp/${APP_VERSION} (${platform}; ${model}; ${osVer})`,
    'os':           os.toLowerCase(),
    'osVersion':    osVer,
    'model':        model,
    'uuid':         uuid,
  };

  if (apiKey)       headers['XApiKey']       = apiKey;
  if (bearerToken)  headers['Authorization'] = `Bearer ${bearerToken}`;

  let res;
  if (method === 'POST') {
    res = await axios.post(url, body ?? {}, {
      headers,
      responseType: 'json',
      timeout: 30_000,
      validateStatus: () => true,
    });
  } else {
    res = await axios.get(url, {
      headers,
      responseType: 'json',
      timeout: 30_000,
      validateStatus: () => true,
    });
  }

  if (res.status !== 200) {
    const detail = typeof res.data === 'object'
      ? JSON.stringify(res.data).substring(0, 200)
      : String(res.data ?? '').substring(0, 200);
    throw new Error(`HTTP ${res.status} from ${url}: ${detail}`);
  }

  return res.data;
}

/**
 * Encode, POST or GET, and decode a single MOSL protobuf API call.
 *
 * @param {object}  opts
 * @param {string}  opts.baseUrl         — Module base URL from getBaseUrl()
 * @param {string}  opts.endpoint        — Endpoint path, e.g. 'api/Login/IdentifyUser'
 * @param {'POST'|'GET'} [opts.method]   — HTTP method (default: 'POST')
 * @param {object}  [opts.queryParams]   — Query string params for GET requests
 * @param {object}  [opts.reqRoot]       — protobufjs Root for the request type (POST only)
 * @param {string}  [opts.reqType]       — Fully-qualified request message name (POST only)
 * @param {object}  [opts.reqData]       — JS object to encode as the request body (POST only)
 * @param {object}  opts.resRoot         — protobufjs Root for the response type
 * @param {string}  opts.resType         — Fully-qualified response message name
 * @param {string}  [opts.appId]         — AppId header value
 * @param {string}  [opts.bearerToken]   — Authorization Bearer token
 * @param {object}  [opts.deviceInfo]    — { os, osVersion, model, uuid }
 * @returns {Promise<object>}            Decoded inner message as plain JS object
 */
export async function callApi({
  baseUrl, endpoint,
  method = 'POST',
  queryParams = {},
  reqRoot, reqType, reqData,
  resRoot, resType,
  appId = '',
  bearerToken = '',
  deviceInfo = {},
}) {
  // Build URL — keep endpoint clean for version lookup, append query string separately
  const qStr = Object.keys(queryParams).length
    ? '?' + new URLSearchParams(queryParams).toString()
    : '';
  const url = `${baseUrl}${endpoint}${qStr}`;

  const headers = buildHeaders({ endpointPath: endpoint, appId, bearerToken, deviceInfo });

  let res;
  if (method === 'GET') {
    res = await axios.get(url, {
      headers,
      responseType: 'arraybuffer',
      timeout: 30_000,
      validateStatus: () => true,
    });
  } else {
    const ReqType  = reqRoot.lookupType(reqType);
    const verifyErr = ReqType.verify(reqData);
    if (verifyErr) throw new Error(`Proto verify [${reqType}]: ${verifyErr}`);
    const body = Buffer.from(ReqType.encode(ReqType.create(reqData)).finish());
    res = await axios.post(url, body, {
      headers,
      responseType: 'arraybuffer',
      timeout: 30_000,
      validateStatus: () => true,
    });
  }

  const rawBuf = Buffer.from(res.data ?? []);

  if (res.status !== 200) {
    const txt = rawBuf.toString('utf8').replace(/[^\x20-\x7E]/g, '.');
    throw new Error(`HTTP ${res.status} from ${url}: ${txt.substring(0, 200)}`);
  }

  return unwrapBaseResponse(resRoot, resType, rawBuf);
}
