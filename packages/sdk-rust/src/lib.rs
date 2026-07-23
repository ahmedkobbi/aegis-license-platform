// Aegis License SDK for Rust
// Per master spec §9.3: "ed25519-dalek crate for signature verification"
use ed25519_dalek::{VerifyingKey, Signature, Verifier};
use reqwest::Client as HttpClient;
use serde::{Deserialize, Serialize};
use sha2::{Sha256, Digest};
use uuid::Uuid;

pub struct AegisClient {
    api_base_url: String,
    public_key: VerifyingKey,
    http: HttpClient,
    access_token: Option<String>,
}

#[derive(Deserialize)]
pub struct ActivationResult {
    pub activation_id: String,
    pub certificate: String,
    pub expires_at: String,
    pub entitlements: serde_json::Value,
    pub next_heartbeat_by: String,
    pub signing_public_key: String,
}

impl AegisClient {
    pub fn new(api_base_url: String, public_key_bytes: &[u8; 32]) -> Self {
        let public_key = VerifyingKey::from_bytes(public_key_bytes).unwrap();
        Self {
            api_base_url,
            public_key,
            http: HttpClient::new(),
            access_token: None,
        }
    }

    pub fn set_access_token(&mut self, token: String) {
        self.access_token = Some(token);
    }

    /// Compute SHA-256 hardware fingerprint. Raw identifiers never leave the machine.
    pub fn compute_fingerprint(machine_guid: &str, disk_serial: &str, nic_mac: &str) -> String {
        let payload = format!(
            r#"aegis.fp.v1:{{"diskSerial":"{}","machineGuid":"{}","primaryNicMac":"{}"}}"#,
            disk_serial.to_lowercase(), machine_guid.to_lowercase(), nic_mac.to_lowercase()
        );
        let mut hasher = Sha256::new();
        hasher.update(payload.as_bytes());
        let hash = hasher.finalize();
        format!("sha256:{}", hex::encode(hash))
    }

    /// Activate a license on this machine.
    pub async fn activate(&self, license_key: &str, fingerprint: &str, machine_name: &str, os: &str, app_version: &str) -> Result<ActivationResult, Box<dyn std::error::Error>> {
        let mut req = self.http.post(format!("{}/v1/licenses/activate", self.api_base_url))
            .header("Content-Type", "application/json")
            .header("Idempotency-Key", Uuid::new_v4().to_string())
            .json(&serde_json::json!({
                "licenseKey": license_key,
                "fingerprint": fingerprint,
                "machineName": machine_name,
                "os": os,
                "appVersion": app_version,
            }));

        if let Some(ref token) = self.access_token {
            req = req.header("Authorization", format!("Bearer {}", token));
        }

        let res = req.send().await?;
        if !res.status().is_success() {
            return Err(format!("Activation failed: {}", res.status()).into());
        }

        let body: serde_json::Value = res.json().await?;
        let data = body.get("data").ok_or("Missing data field")?;
        Ok(serde_json::from_value(data.clone())?)
    }

    /// Verify a certificate's Ed25519 signature locally — no network call required.
    pub fn verify_certificate(&self, certificate: &str, expected_fingerprint: Option<&str>) -> Result<bool, Box<dyn std::error::Error>> {
        let parts: Vec<&str> = certificate.split('.').collect();
        if parts.len() != 3 { return Ok(false); }

        let signing_input = format!("{}.{}", parts[0], parts[1]);
        let signature_bytes = base64url_decode(parts[2])?;
        let sig = Signature::from_slice(&signature_bytes)?;

        Ok(self.public_key.verify(signing_input.as_bytes(), &sig).is_ok())
    }
}

fn base64url_decode(s: &str) -> Result<Vec<u8>, Box<dyn std::error::Error>> {
    let s = s.replace('-', "+").replace('_', "/");
    let padded = match s.len() % 4 {
        2 => format!("{}==", s),
        3 => format!("{}=", s),
        _ => s,
    };
    use base64::Engine;
    Ok(base64::engine::general_purpose::STANDARD.decode(padded)?)
}
