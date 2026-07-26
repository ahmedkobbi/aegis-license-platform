import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';
import { z } from 'zod';

/**
 * POST /api/v1/sdk/generate
 * Generate a new SDK in the requested language.
 *
 * Per §8.7: "Multi-Language SDK Generation — TypeScript, Python, Go, Rust,
 * Java, C#. Each generator produces a working client with the same API
 * surface (activate, heartbeat, validate, deactivate, entitlements, usage).
 *
 * The generator runs synchronously for the demo (production would queue
 * to a build worker).
 */

const LANGUAGES = ['typescript', 'python', 'go', 'rust', 'java', 'csharp'] as const;

const Schema = z.object({
  language: z.enum(LANGUAGES),
  version: z.string().regex(/^\d+\.\d+\.\d+$/).default('3.4.1'),
  config: z.object({
    endpoints: z.array(z.string().regex(/^\/v1\/[a-z0-9/_-]+$/i)).max(20).default(['/v1/activate', '/v1/heartbeat', '/v1/validate', '/v1/deactivate']),
    scopes: z.array(z.string().regex(/^[a-z:_]+$/i)).max(20).default(['licenses:read']),
    packageName: z.string().regex(/^[a-z][a-z0-9_]*$/i).max(64).optional(),
    sdkName: z.string().regex(/^[A-Z][a-zA-Z0-9]*$/).max(64).optional(),
  }).strict().optional(),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'sdk:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  const code = generateSdk(parsed.data.language, parsed.data.version, parsed.data.config ?? {});

  const build = await db.sdkBuild.create({
    data: {
      organizationId: 'org_aegis_demo',
      language: parsed.data.language,
      version: parsed.data.version,
      config: JSON.stringify(parsed.data.config),
      downloadUrl: `/downloads/aegis-sdk-${parsed.data.language}-${parsed.data.version}.txt`,
      sizeBytes: Buffer.byteLength(code, 'utf-8'),
      buildStatus: 'ready',
      buildLog: `Generated ${code.split('\n').length} lines`,
      requestedBy: 'usr_owner_001',
    },
  });

  return apiSuccess({ build, code }, { requestId }, 201);
}

function generateSdk(language: string, version: string, config: Record<string, unknown>): string {
  const endpoints = (config.endpoints as string[]) ?? ['/v1/activate', '/v1/heartbeat', '/v1/validate', '/v1/deactivate'];

  switch (language) {
    case 'typescript':
      return `// Aegis License SDK — TypeScript v${version}
// Generated ${new Date().toISOString()}

export interface AegisConfig {
  apiKey: string;
  productId: string;
  baseUrl?: string;
}

export class AegisClient {
  private config: AegisConfig;
  constructor(config: AegisConfig) {
    this.config = { baseUrl: 'https://api.aegis-demo.io', ...config };
  }

  async activate(licenseKey: string, fingerprint: string, machine: { name: string; os: string; appVersion: string }) {
    const res = await fetch(\`\${this.config.baseUrl}/api${endpoints[0]}\`, {
      method: 'POST',
      headers: { 'x-api-key': this.config.apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({ licenseKey, fingerprint, ...machine }),
    });
    return res.json();
  }

  async heartbeat(certificate: string, fingerprint: string) {
    const res = await fetch(\`\${this.config.baseUrl}/api${endpoints[1]}\`, {
      method: 'POST',
      headers: { 'x-api-key': this.config.apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({ certificate, fingerprint }),
    });
    return res.json();
  }

  async validate(licenseKey: string, fingerprint: string) {
    const res = await fetch(\`\${this.config.baseUrl}/api${endpoints[2]}\`, {
      method: 'POST',
      headers: { 'x-api-key': this.config.apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({ licenseKey, fingerprint }),
    });
    return res.json();
  }
}
`;

    case 'python':
      return `# Aegis License SDK — Python v${version}
# Generated ${new Date().toISOString()}
"""Aegis License SDK for Python."""

import requests
from typing import Optional, Dict, Any

class AegisClient:
    """Aegis license client."""

    def __init__(self, api_key: str, product_id: str, base_url: str = "https://api.aegis-demo.io"):
        self.api_key = api_key
        self.product_id = product_id
        self.base_url = base_url
        self.session = requests.Session()
        self.session.headers["x-api-key"] = api_key
        self.session.headers["content-type"] = "application/json"

    def activate(self, license_key: str, fingerprint: str, machine_name: str, os: str, app_version: str) -> Dict[str, Any]:
        resp = self.session.post(f"{self.base_url}/api${endpoints[0]}", json={
            "licenseKey": license_key, "fingerprint": fingerprint,
            "machineName": machine_name, "os": os, "appVersion": app_version,
        })
        resp.raise_for_status()
        return resp.json()

    def heartbeat(self, certificate: str, fingerprint: str) -> Dict[str, Any]:
        resp = self.session.post(f"{self.base_url}/api${endpoints[1]}", json={
            "certificate": certificate, "fingerprint": fingerprint,
        })
        resp.raise_for_status()
        return resp.json()

    def validate(self, license_key: str, fingerprint: str) -> Dict[str, Any]:
        resp = self.session.post(f"{self.base_url}/api${endpoints[2]}", json={
            "licenseKey": license_key, "fingerprint": fingerprint,
        })
        resp.raise_for_status()
        return resp.json()
`;

    case 'go':
      return `// Aegis License SDK — Go v${version}
// Generated ${new Date().toISOString()}
package aegis

import (
    "bytes"
    "encoding/json"
    "fmt"
    "net/http"
)

type Client struct {
    APIKey   string
    ProductID string
    BaseURL  string
}

func New(apiKey, productID string) *Client {
    return &Client{APIKey: apiKey, ProductID: productID, BaseURL: "https://api.aegis-demo.io"}
}

func (c *Client) Activate(licenseKey, fingerprint, machineName, os, appVersion string) (map[string]interface{}, error) {
    body, _ := json.Marshal(map[string]string{
        "licenseKey": licenseKey, "fingerprint": fingerprint,
        "machineName": machineName, "os": os, "appVersion": appVersion,
    })
    req, _ := http.NewRequest("POST", c.BaseURL+"/api${endpoints[0]}", bytes.NewBuffer(body))
    req.Header.Set("x-api-key", c.APIKey)
    req.Header.Set("content-type", "application/json")
    resp, err := http.DefaultClient.Do(req)
    if err != nil { return nil, err }
    defer resp.Body.Close()
    var result map[string]interface{}
    json.NewDecoder(resp.Body).Decode(&result)
    return result, nil
}
`;

    case 'rust':
      return `// Aegis License SDK — Rust v${version}
// Generated ${new Date().toISOString()}
use reqwest::Client;
use serde::Deserialize;
use serde_json::json;

pub struct AegisClient {
    api_key: String,
    base_url: String,
    http: Client,
}

#[derive(Deserialize, Debug)]
pub struct ActivationResponse {
    pub certificate: String,
    pub expires_at: String,
}

impl AegisClient {
    pub fn new(api_key: impl Into<String>) -> Self {
        Self {
            api_key: api_key.into(),
            base_url: "https://api.aegis-demo.io".into(),
            http: Client::new(),
        }
    }

    pub async fn activate(&self, license_key: &str, fingerprint: &str, machine_name: &str, os: &str, app_version: &str) -> Result<ActivationResponse, reqwest::Error> {
        let res = self.http.post(format!("{}/api${endpoints[0]}", self.base_url))
            .header("x-api-key", &self.api_key)
            .json(&json!({
                "licenseKey": license_key, "fingerprint": fingerprint,
                "machineName": machine_name, "os": os, "appVersion": app_version,
            }))
            .send().await?
            .json::<serde_json::Value>().await?;
        Ok(serde_json::from_value(res["data"].clone()).unwrap_or_default())
    }
}
`;

    case 'java':
      return `// Aegis License SDK — Java v${version}
// Generated ${new Date().toISOString()}
package io.aegis.sdk;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import { getOrgIdFromAuth } from '@/lib/tenant';

public class AegisClient {
    private final String apiKey;
    private final String baseUrl;
    private final HttpClient http = HttpClient.newHttpClient();

    public AegisClient(String apiKey) {
        this.apiKey = apiKey;
        this.baseUrl = "https://api.aegis-demo.io";
    }

    public String activate(String licenseKey, String fingerprint, String machineName, String os, String appVersion) throws Exception {
        String body = String.format(
            "{\"licenseKey\":\"%s\",\"fingerprint\":\"%s\",\"machineName\":\"%s\",\"os\":\"%s\",\"appVersion\":\"%s\"}",
            licenseKey, fingerprint, machineName, os, appVersion);
        HttpRequest req = HttpRequest.newBuilder()
            .uri(URI.create(baseUrl + "/api${endpoints[0]}"))
            .header("x-api-key", apiKey)
            .header("content-type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString(body))
            .build();
        HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString());
        return resp.body();
    }
}
`;

    case 'csharp':
      return `// Aegis License SDK — C# v${version}
// Generated ${new Date().toISOString()}
using System.Net.Http;
using System.Text;
using System.Text.Json;

namespace Aegis.Sdk;

public class AegisClient {
    private readonly string _apiKey;
    private readonly string _baseUrl = "https://api.aegis-demo.io";
    private readonly HttpClient _http = new();

    public AegisClient(string apiKey) {
        _apiKey = apiKey;
        _http.DefaultRequestHeaders.Add("x-api-key", apiKey);
    }

    public async Task<JsonElement> ActivateAsync(string licenseKey, string fingerprint, string machineName, string os, string appVersion) {
        var body = new {
            licenseKey, fingerprint, machineName, os, appVersion
        };
        var content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json");
        var resp = await _http.PostAsync($"{_baseUrl}/api${endpoints[0]}", content);
        var json = await resp.Content.ReadAsStringAsync();
        return JsonSerializer.Deserialize<JsonElement>(json);
    }
}
`;

    default:
      return `// Unsupported language: ${language}`;
  }
}
