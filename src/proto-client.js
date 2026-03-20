/**
 * proto-client.js
 *
 * Loads .proto definitions and provides typed encode/decode helpers plus
 * an axios-based HTTP client that uses application/x-protobuf as transport.
 *
 * All APIs return a BaseResponse wrapper. callProtoApi() automatically
 * unwraps BaseResponse → google.protobuf.Any → actual response bytes.
 */

import protobuf from 'protobufjs';
import axios from 'axios';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROTOS_DIR = path.resolve(__dirname, '..', 'protos');

/** Lazily-loaded proto roots */
let _initRoot  = null;
let _loginRoot = null;
let _baseRoot  = null;

/**
 * Build a protobufjs Root whose resolvePath resolves imports
 * relative to PROTOS_DIR so that inter-proto imports work correctly.
 */
async function buildRoot(entryFiles) {
  const root = new protobuf.Root();

  root.resolvePath = (_origin, target) => {
    if (path.isAbsolute(target)) return target;
    return path.join(PROTOS_DIR, target);
  };

  await root.load(
    entryFiles.map((f) => path.join(PROTOS_DIR, f)),
    { keepCase: true }
  );

  return root;
}

/** Load proto roots once and cache them */
export async function loadProtos() {
  if (!_baseRoot) {
    _baseRoot = await buildRoot(['Base/BaseResponse.proto']);
  }

  if (!_initRoot) {
    _initRoot = await buildRoot([
      'Base/BaseResponse.proto',
      'Init/InitRequest.proto',
      'Init/InitResponse.proto',
    ]);
  }

  if (!_loginRoot) {
    _loginRoot = await buildRoot([
      'Base/BaseResponse.proto',
      'Login/LoginModels.proto',
    ]);
  }
}

export function getInitRoot()  { return _initRoot;  }
export function getLoginRoot() { return _loginRoot; }

/** ------------------------------------------------------------------ *
 *  Encode a plain JS object → Uint8Array using the named message type
 * ------------------------------------------------------------------ */
export function encode(root, typeName, data) {
  const Type = root.lookupType(typeName);
  const err  = Type.verify(data);
  if (err) throw new Error(`Proto encode error [${typeName}]: ${err}`);
  return Buffer.from(Type.encode(Type.create(data)).finish());
}

/** ------------------------------------------------------------------ *
 *  Decode a Buffer / Uint8Array → plain JS object
 * ------------------------------------------------------------------ */
export function decode(root, typeName, buffer) {
  const Type = root.lookupType(typeName);
  return Type.toObject(Type.decode(buffer), {
    longs: String,
    enums: String,
    defaults: true,
  });
}

/**
 * Manually decode a protobuf varint from a Buffer starting at pos.
 * Returns { value, nextPos }.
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
 * Manually extract the inner message bytes from a BaseResponse-wrapped protobuf.
 *
 * The server always returns:
 *   BaseResponse {
 *     data[1] = Any {
 *       type_url[1] = "type.motilaloswal.com/<Package>.<MessageName>"
 *       value[2]    = <encoded inner message bytes>
 *     }
 *   }
 *   OR
 *   BaseResponse { error[2] = ApiError { code[1], message[2] } }
 *
 * By parsing the wire format directly (instead of via protobufjs schema), we get a
 * precise Buffer.slice() with no offset-inheritance issues.
 *
 * @param {Buffer} rawBuf - Raw response bytes from server
 * @returns {{ valueBytes: Buffer, typeUrl: string } | { errorCode: number, errorMessage: string }}
 */
function parseBaseResponse(rawBuf) {
  let pos = 0;

  while (pos < rawBuf.length) {
    const tagByte = rawBuf[pos++];
    const fieldNum = tagByte >>> 3;
    const wireType = tagByte & 0x7;

    if (wireType !== 2) {
      // Skip non-length-delimited fields (shouldn't happen in BaseResponse, but be safe)
      if (wireType === 0) { while (rawBuf[pos++] & 0x80) {} } // skip varint
      continue;
    }

    // Read the length of this field
    const { value: fieldLen, nextPos } = readVarint(rawBuf, pos);
    pos = nextPos;
    const fieldStart = pos;
    pos += fieldLen;

    if (fieldNum === 1) {
      // data = google.protobuf.Any — parse inner fields
      let anyPos = fieldStart;
      let typeUrl = '';
      let valueStart = -1, valueLen = 0;

      while (anyPos < fieldStart + fieldLen) {
        const anyTag = rawBuf[anyPos++];
        const anyField = anyTag >>> 3;
        const anyWire  = anyTag & 0x7;

        if (anyWire !== 2) {
          if (anyWire === 0) { while (rawBuf[anyPos++] & 0x80) {} }
          continue;
        }
        const { value: aLen, nextPos: aN } = readVarint(rawBuf, anyPos);
        anyPos = aN;
        if (anyField === 1) {
          typeUrl = rawBuf.slice(anyPos, anyPos + aLen).toString('utf8');
        } else if (anyField === 2) {
          valueStart = anyPos;
          valueLen   = aLen;
        }
        anyPos += aLen;
      }

      if (valueStart >= 0) {
        return { valueBytes: rawBuf.slice(valueStart, valueStart + valueLen), typeUrl };
      }

    } else if (fieldNum === 2) {
      // error = ApiError — parse error code and message
      let errPos = fieldStart;
      let errorCode = 0, errorMessage = '';

      while (errPos < fieldStart + fieldLen) {
        const errTag = rawBuf[errPos++];
        const errField = errTag >>> 3;
        const errWire  = errTag & 0x7;

        if (errWire === 0) {
          const { value: v, nextPos: n } = readVarint(rawBuf, errPos);
          errPos = n;
          if (errField === 1) errorCode = v;
        } else if (errWire === 2) {
          const { value: eLen, nextPos: eN } = readVarint(rawBuf, errPos);
          errPos = eN;
          if (errField === 2) errorMessage = rawBuf.slice(errPos, errPos + eLen).toString('utf8');
          errPos += eLen;
        } else {
          break;
        }
      }

      const err = new Error(`Server error [${errorCode}]: ${errorMessage}`);
      err.serverError = { code: errorCode, message: errorMessage };
      throw err;
    }
  }

  throw new Error('BaseResponse: no data or error field found');
}

/**
 * Robustly decode a protobuf message buffer using a manual wire-format walker.
 *
 * Unlike protobufjs, this parser:
 * - Never throws on out-of-bounds reads (returns 0 / '' for missing bytes)
 * - Correctly skips unknown fields
 * - Handles large repeated fields without triggering uint32() overflow
 *
 * Returns a plain object with only the top-level scalar/string fields.
 * Nested messages are returned as raw Buffers for further decoding.
 *
 * @param {Buffer} buf  - Message bytes
 * @param {number} [start=0] - Start offset in buf
 * @param {number} [end]     - End offset (exclusive), defaults to buf.length
 * @returns {object}  { fields: Map<fieldNum, value[]> }
 */
function parseProtoFields(buf, start = 0, end = buf.length) {
  const fields = new Map(); // fieldNum → array of values
  let pos = start;

  function safeReadByte() {
    return pos < end ? buf[pos++] : 0;
  }

  function readVarintSafe() {
    let value = 0, shift = 0;
    for (let i = 0; i < 10; i++) {
      const b = safeReadByte();
      value = (value | ((b & 0x7f) * Math.pow(2, shift))) >>> 0;
      shift += 7;
      if (!(b & 0x80)) break;
    }
    return value;
  }

  function skipVarint() { for (let i = 0; i < 10; i++) { if (!(safeReadByte() & 0x80)) break; } }

  while (pos < end) {
    const tag = readVarintSafe();
    if (tag === 0) break; // zero tag = end of message / garbage
    const fieldNum = tag >>> 3;
    const wireType = tag & 0x7;

    switch (wireType) {
      case 0: { // varint
        const v = readVarintSafe();
        if (!fields.has(fieldNum)) fields.set(fieldNum, []);
        fields.get(fieldNum).push(v);
        break;
      }
      case 1: pos += 8; break; // 64-bit fixed — skip
      case 2: { // length-delimited
        const len = readVarintSafe();
        const dataStart = pos;
        pos += len;
        if (pos > end) { pos = end; break; } // clamp — skip malformed field
        const data = buf.slice(dataStart, dataStart + len);
        if (!fields.has(fieldNum)) fields.set(fieldNum, []);
        fields.get(fieldNum).push(data);
        break;
      }
      case 5: pos += 4; break; // 32-bit fixed — skip
      default: pos = end; break; // unknown wire type — abort
    }
  }

  return fields;
}

/**
 * Convert a parseProtoFields() Map into a plain object using the
 * protobufjs type definition for field-name lookup and type coercion.
 *
 * Falls back to {fieldN: ...} keys for unknown fields.
 */
function fieldsToObject(root, typeName, fields) {
  const InnerType = root.lookupType(typeName);
  const obj = {};

  for (const [fieldNum, values] of fields.entries()) {
    // Look up the field descriptor by number
    const fieldDesc = Object.values(InnerType.fields).find(f => f.id === fieldNum);
    const key = fieldDesc ? fieldDesc.name : `field${fieldNum}`;

    const coerce = (val) => {
      if (!fieldDesc) return val;
      const t = fieldDesc.type;
      if (t === 'string') return Buffer.isBuffer(val) ? val.toString('utf8') : String(val);
      if (t === 'bytes')  return val;
      if (t === 'bool')   return val !== 0;
      if (t === 'int32' || t === 'uint32' || t === 'int64' || t === 'uint64') return val;
      if (t === 'float' || t === 'double') return val;
      // Nested message — recursively decode
      if (Buffer.isBuffer(val) && fieldDesc.resolvedType) {
        const nestedFields = parseProtoFields(val);
        return fieldsToObject(root, fieldDesc.resolvedType.fullName.replace(/^\./, ''), nestedFields);
      }
      return Buffer.isBuffer(val) ? val.toString('utf8') : val;
    };

    const coerced = values.map(coerce);
    // repeated fields → array; singular fields → scalar
    obj[key] = (fieldDesc && fieldDesc.repeated) ? coerced : coerced[coerced.length - 1];
  }

  return obj;
}

/**
 * Unwrap a BaseResponse envelope and return the decoded inner message.
 *
 * First tries protobufjs (fast). Falls back to the manual wire-format
 * parser if protobufjs throws a range error (large Init responses).
 *
 * @param {object} root    - protobufjs Root that knows resType
 * @param {string} resType - Expected inner message name (e.g. "Init.InitResponseV4")
 * @param {Buffer} rawBuf  - Raw response bytes from server
 * @returns {object}        Decoded inner message object
 */
function unwrapBaseResponse(root, resType, rawBuf) {
  const { valueBytes } = parseBaseResponse(rawBuf);

  const InnerType = root.lookupType(resType);

  // Attempt 1: fast path via protobufjs
  try {
    return InnerType.toObject(InnerType.decode(valueBytes), {
      longs: String, enums: String, defaults: true,
    });
  } catch (e) {
    if (!e.message.startsWith('index out of range')) throw e;
    // Fall through to manual parser
  }

  // Attempt 2: manual wire-format parser (handles large responses safely)
  const fields = parseProtoFields(valueBytes);
  return fieldsToObject(root, resType, fields);
}

/** ------------------------------------------------------------------ *
 *  Generic protobuf HTTP POST
 *
 *  @param {object} opts
 *  @param {string}  opts.url           - Full endpoint URL
 *  @param {object}  opts.reqRoot       - protobufjs Root for request type
 *  @param {string}  opts.reqType       - Fully-qualified request message name
 *  @param {object}  opts.reqData       - JS object to encode as request body
 *  @param {object}  opts.resRoot       - protobufjs Root for response type
 *  @param {string}  opts.resType       - Fully-qualified response message name
 *  @param {string}  [opts.bearerToken] - Optional Authorization bearer value
 *  @param {string}  [opts.apiVersion]  - X-Api-Version header (default "1.0")
 *  @param {object}  [opts.deviceInfo]  - Device info headers { os, osVersion, model, uuid }
 *  @param {string}  [opts.appId]       - AppId header value
 * ------------------------------------------------------------------ */
export async function callProtoApi({
  url,
  reqRoot,
  reqType,
  reqData,
  resRoot,
  resType,
  bearerToken = '',
  apiVersion  = '1.0',
  deviceInfo  = {},
  appId       = '',
}) {
  const requestBody = reqData ? encode(reqRoot, reqType, reqData) : Buffer.alloc(0);

  const headers = {
    'Content-Type':  'application/x-protobuf',
    'Accept':        'application/x-protobuf',
    'X-Api-Version': apiVersion,
    'User-Agent':    'MoslRiseApp/6.0.75 (Android; sdk_gphone64_arm64; 13)',
    'os':            deviceInfo.os        ?? 'android',
    'osVersion':     deviceInfo.osVersion ?? '13',
    'model':         deviceInfo.model     ?? 'sdk_gphone64_arm64',
    'uuid':          deviceInfo.uuid      ?? 'mcp-node-client-001',
  };

  if (appId) {
    headers['AppId'] = appId;
  }

  if (bearerToken) {
    headers['Authorization'] = `Bearer ${bearerToken}`;
  }

  const response = await axios.post(url, requestBody, {
    headers,
    responseType: 'arraybuffer',
    timeout: 30_000,
  });

  const rawBuf = Buffer.from(response.data);

  // All APIs wrap their response in BaseResponse { data: Any { value: <inner bytes> } }
  return unwrapBaseResponse(resRoot, resType, rawBuf);
}
