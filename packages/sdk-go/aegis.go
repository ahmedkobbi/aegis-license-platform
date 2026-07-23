// Package aegis_license_sdk provides license activation, validation,
// and heartbeat for Go applications.
// Per master spec §9.3: Multi-language SDK support.
//
// Install: go get github.com/aegis/license-sdk-go
// Usage:
//   client := aegis.NewClient("https://api.aegis-demo.io", publicKey)
//   result, err := client.Activate("AEGIS-XXXX-XXXX-XXXX-XXXX", fingerprint, machineInfo)
package aegis

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"

	"github.com/google/uuid"
)

// Client is the Aegis license SDK client.
type Client struct {
	APIBaseURL  string
	PublicKey   []byte
	HTTPClient  *http.Client
	AccessToken string
}

// NewClient creates a new Aegis SDK client.
func NewClient(apiBaseURL string, publicKey []byte) *Client {
	return &Client{
		APIBaseURL: apiBaseURL,
		PublicKey:  publicKey,
		HTTPClient: &http.Client{Timeout: 10 * time.Second},
	}
}

// ActivationResult is returned from Activate.
type ActivationResult struct {
	ActivationID     string                 `json:"activationId"`
	Certificate      string                 `json:"certificate"`
	ExpiresAt        string                 `json:"expiresAt"`
	Entitlements     map[string]interface{} `json:"entitlements"`
	NextHeartbeatBy  string                 `json:"nextHeartbeatBy"`
	SigningPublicKey string                 `json:"signingPublicKey"`
}

// ComputeFingerprint generates a SHA-256 hardware fingerprint.
func ComputeFingerprint(machineGUID, diskSerial, nicMAC string) string {
	payload := fmt.Sprintf(`aegis.fp.v1:{"diskSerial":"%s","machineGuid":"%s","primaryNicMac":"%s"}`,
		strings.ToLower(diskSerial), strings.ToLower(machineGUID), strings.ToLower(nicMAC))
	hash := sha256.Sum256([]byte(payload))
	return "sha256:" + hex.EncodeToString(hash[:])
}

// Activate activates a license on this machine.
func (c *Client) Activate(licenseKey, fingerprint, machineName, os, appVersion string) (*ActivationResult, error) {
	body, _ := json.Marshal(map[string]string{
		"licenseKey":   licenseKey,
		"fingerprint":  fingerprint,
		"machineName":  machineName,
		"os":           os,
		"appVersion":   appVersion,
	})

	req, _ := http.NewRequest("POST", c.APIBaseURL+"/v1/licenses/activate", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Idempotency-Key", uuid.New().String())
	if c.AccessToken != "" {
		req.Header.Set("Authorization", "Bearer "+c.AccessToken)
	}

	res, err := c.HTTPClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()

	if res.StatusCode != 200 {
		respBody, _ := io.ReadAll(res.Body)
		return nil, fmt.Errorf("activation failed: %d %s", res.StatusCode, string(respBody))
	}

	var result struct {
		Data ActivationResult `json:"data"`
	}
	json.NewDecoder(res.Body).Decode(&result)
	return &result.Data, nil
}

// Validate performs a lightweight validation check.
func (c *Client) Validate(licenseKey, fingerprint string) (bool, error) {
	body, _ := json.Marshal(map[string]string{"licenseKey": licenseKey, "fingerprint": fingerprint})
	req, _ := http.NewRequest("POST", c.APIBaseURL+"/v1/validate", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")

	res, err := c.HTTPClient.Do(req)
	if err != nil {
		return false, err
	}
	defer res.Body.Close()

	var result struct {
		Data struct {
			Valid bool `json:"valid"`
		} `json:"data"`
	}
	json.NewDecoder(res.Body).Decode(&result)
	return result.Data.Valid, nil
}
