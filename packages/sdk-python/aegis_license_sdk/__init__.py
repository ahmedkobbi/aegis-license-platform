"""
@aegis/license-sdk — Python SDK
Per master spec §9.3: Multi-language SDK support.

Install: pip install aegis-license-sdk
Usage:
    from aegis_license_sdk import AegisClient
    client = AegisClient(api_base_url='https://api.aegis-demo.io', public_key=PUBLIC_KEY_BYTES)
    result = client.activate('AEGIS-XXXX-XXXX-XXXX-XXXX', fingerprint, machine_info)
"""

import hashlib
import requests
from typing import Optional
from dataclasses import dataclass


@dataclass
class ActivationResult:
    activation_id: str
    certificate: str
    expires_at: str
    entitlements: dict
    next_heartbeat_by: str
    signing_public_key: str


class AegisError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 500):
        self.code = code
        self.message = message
        self.status_code = status_code
        super().__init__(f"{code}: {message}")


class AegisClient:
    """Aegis License SDK for Python — wraps activation, validation, heartbeat."""

    def __init__(self, api_base_url: str, public_key: bytes, timeout: int = 10):
        self.api_base_url = api_base_url.rstrip('/')
        self.public_key = public_key
        self.timeout = timeout
        self._access_token: Optional[str] = None

    def set_access_token(self, token: str):
        self._access_token = token

    def compute_fingerprint(self, machine_guid: str, disk_serial: str, nic_mac: str) -> str:
        """Compute SHA-256 hardware fingerprint. Raw identifiers never leave the machine."""
        payload = f'aegis.fp.v1:{{"diskSerial":"{disk_serial.lower()}","machineGuid":"{machine_guid.lower()}","primaryNicMac":"{nic_mac.lower()}"}}'
        return f'sha256:{hashlib.sha256(payload.encode()).hexdigest()}'

    def activate(self, license_key: str, fingerprint: str, machine_name: str, os: str, app_version: str) -> ActivationResult:
        """Activate a license. Returns a signed offline certificate."""
        headers = {'Content-Type': 'application/json', 'Idempotency-Key': str(__import__('uuid').uuid4())}
        if self._access_token:
            headers['Authorization'] = f'Bearer {self._access_token}'

        res = requests.post(
            f'{self.api_base_url}/v1/licenses/activate',
            json={'licenseKey': license_key, 'fingerprint': fingerprint, 'machineName': machine_name, 'os': os, 'appVersion': app_version},
            headers=headers, timeout=self.timeout
        )
        if res.status_code == 409:
            raise AegisError('MAX_ACTIVATIONS_REACHED', 'All seats in use', 409)
        if not res.ok:
            err = res.json().get('error', {})
            raise AegisError(err.get('code', 'UNKNOWN'), err.get('message', f'HTTP {res.status_code}'), res.status_code)

        data = res.json()['data']
        return ActivationResult(**data)

    def validate(self, license_key: str, fingerprint: str) -> dict:
        """Lightweight validation check (hot path)."""
        res = requests.post(
            f'{self.api_base_url}/v1/validate',
            json={'licenseKey': license_key, 'fingerprint': fingerprint},
            headers={'Content-Type': 'application/json'}, timeout=self.timeout
        )
        if not res.ok:
            raise AegisError('VALIDATION_ERROR', f'HTTP {res.status_code}', res.status_code)
        return res.json()['data']

    def heartbeat(self, certificate: str, fingerprint: str) -> dict:
        """Refresh the license certificate."""
        headers = {'Content-Type': 'application/json'}
        if self._access_token:
            headers['Authorization'] = f'Bearer {self._access_token}'
        res = requests.post(
            f'{self.api_base_url}/v1/licenses/heartbeat',
            json={'certificate': certificate, 'fingerprint': fingerprint},
            headers=headers, timeout=self.timeout
        )
        if not res.ok:
            raise AegisError('HEARTBEAT_ERROR', f'HTTP {res.status_code}', res.status_code)
        return res.json()['data']

    def deactivate(self, fingerprint: str) -> dict:
        """Free a seat."""
        headers = {'Content-Type': 'application/json', 'Idempotency-Key': str(__import__('uuid').uuid4())}
        if self._access_token:
            headers['Authorization'] = f'Bearer {self._access_token}'
        res = requests.post(
            f'{self.api_base_url}/v1/licenses/deactivate',
            json={'fingerprint': fingerprint}, headers=headers, timeout=self.timeout
        )
        return res.json()['data'] if res.ok else {'deactivated': False}
