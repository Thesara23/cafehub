import { createHash, createHmac } from "node:crypto";
import { assertStorageKey, type StorageAdapter } from "./storage-adapter";

export type S3ObjectInput = { bucket: string; key: string };
export interface S3Client {
  putObject(input: S3ObjectInput & { contents: Buffer; contentType?: string }): Promise<void>;
  getObject(input: S3ObjectInput): Promise<Buffer | null>;
  deleteObject(input: S3ObjectInput): Promise<void>;
}

export class S3Storage implements StorageAdapter {
  constructor(private readonly client: S3Client, private readonly bucket: string) {}
  put(key: string, contents: Buffer, contentType?: string) {
    return this.client.putObject({ bucket: this.bucket, key: assertStorageKey(key), contents, contentType });
  }
  get(key: string) { return this.client.getObject({ bucket: this.bucket, key: assertStorageKey(key) }); }
  delete(key: string) { return this.client.deleteObject({ bucket: this.bucket, key: assertStorageKey(key) }); }
}

type S3Config = { endpoint: string; region: string; accessKeyId: string; secretAccessKey: string };
type FetchLike = typeof fetch;

function hmac(key: Buffer | string, value: string) { return createHmac("sha256", key).update(value, "utf8").digest(); }
function sha256(value: Buffer | string) { return createHash("sha256").update(value).digest("hex"); }
function encodeSegment(value: string) {
  return encodeURIComponent(value).replace(/[!'()*]/g, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
}

export class S3CompatibleClient implements S3Client {
  private readonly endpoint: URL;
  constructor(private readonly config: S3Config, private readonly fetcher: FetchLike = fetch, private readonly now: () => Date = () => new Date()) {
    this.endpoint = new URL(config.endpoint);
    if (!/^https?:$/.test(this.endpoint.protocol) || this.endpoint.username || this.endpoint.password || this.endpoint.search || this.endpoint.hash) {
      throw new Error("S3_ENDPOINT must be an HTTP(S) endpoint without embedded credentials or query values.");
    }
  }

  private async request(method: "PUT" | "GET" | "DELETE", input: S3ObjectInput, contents?: Buffer, contentType?: string) {
    const url = new URL(this.endpoint.toString());
    const basePath = url.pathname.replace(/\/$/, "");
    url.pathname = `${basePath}/${encodeSegment(input.bucket)}/${encodeSegment(input.key)}`;
    const payloadHash = sha256(contents ?? Buffer.alloc(0));
    const date = this.now().toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = date.slice(0, 8);
    const values: Record<string, string> = {
      host: url.host,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": date,
    };
    if (contentType) values["content-type"] = contentType;
    const headerNames = Object.keys(values).sort();
    const canonicalHeaders = headerNames.map(name => `${name}:${values[name].trim()}\n`).join("");
    const signedHeaders = headerNames.join(";");
    const canonicalRequest = [method, url.pathname, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");
    const scope = `${dateStamp}/${this.config.region}/s3/aws4_request`;
    const stringToSign = ["AWS4-HMAC-SHA256", date, scope, sha256(canonicalRequest)].join("\n");
    const dateKey = hmac(`AWS4${this.config.secretAccessKey}`, dateStamp);
    const regionKey = hmac(dateKey, this.config.region);
    const serviceKey = hmac(regionKey, "s3");
    const signingKey = hmac(serviceKey, "aws4_request");
    const signature = createHmac("sha256", signingKey).update(stringToSign, "utf8").digest("hex");
    const authorization = `AWS4-HMAC-SHA256 Credential=${this.config.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
    let response: Response;
    try {
      response = await this.fetcher(url, {
        method,
        headers: { ...values, authorization },
        ...(contents ? { body: new Uint8Array(contents) } : {}),
        signal: AbortSignal.timeout(10_000),
      });
    } catch { throw new Error("S3_STORAGE_UNAVAILABLE"); }
    if (method === "GET" && response.status === 404) return null;
    if (method === "DELETE" && response.status === 404) return null;
    if (!response.ok) throw new Error(`S3_STORAGE_REQUEST_FAILED_${response.status}`);
    return method === "GET" ? Buffer.from(await response.arrayBuffer()) : null;
  }

  async putObject(input: S3ObjectInput & { contents: Buffer; contentType?: string }) {
    await this.request("PUT", input, input.contents, input.contentType);
  }
  async getObject(input: S3ObjectInput) { return this.request("GET", input) as Promise<Buffer | null>; }
  async deleteObject(input: S3ObjectInput) { await this.request("DELETE", input); }
}
