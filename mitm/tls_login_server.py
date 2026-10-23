#!/usr/bin/env python3
"""
Lab-only self-signed TLS login server — the HTTPS half of the
plaintext-vs-TLS Wireshark demo (docs/dns-spoofing-decision.md section 5).

Serves the SAME /login response as the real server.py, but over TLS on
127.0.0.1:8443, so the encrypted login is visible on the loopback adapter
right next to the plaintext one on :8080. This is NOT the graded server and
holds no rider data — it exists only so Wireshark can show the same
credential going from readable (HTTP) to ciphertext (HTTPS).

The cert is a throwaway self-signed cert regenerated on every start and
written to the OS temp dir — never committed, never trusted anywhere.

Run:  python3 mitm/tls_login_server.py
Then: curl -k -X POST https://127.0.0.1:8443/login \
        -H "Content-Type: application/json" \
        -d '{"username":"official","password":"rally2026"}'
"""
import datetime
import http.server
import json
import os
import ssl
import tempfile

HOST, PORT = "127.0.0.1", 8443
_cert = os.path.join(tempfile.gettempdir(), "rally_lab_cert.pem")
_key = os.path.join(tempfile.gettempdir(), "rally_lab_key.pem")


def _make_self_signed():
    """Write a 1-day self-signed cert/key to the temp dir. Uses `cryptography`
    (ships with most Python envs); raises a clear error if it is missing."""
    from cryptography import x509
    from cryptography.x509.oid import NameOID
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "rally-lab.local")])
    now = datetime.datetime.now(datetime.timezone.utc)
    cert = (x509.CertificateBuilder()
            .subject_name(name).issuer_name(name)
            .public_key(key.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(now)
            .not_valid_after(now + datetime.timedelta(days=1))
            .sign(key, hashes.SHA256()))
    with open(_key, "wb") as f:
        f.write(key.private_bytes(serialization.Encoding.PEM,
                                  serialization.PrivateFormat.TraditionalOpenSSL,
                                  serialization.NoEncryption()))
    with open(_cert, "wb") as f:
        f.write(cert.public_bytes(serialization.Encoding.PEM))


class _Handler(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0))
        self.rfile.read(n)  # body is discarded; this server stores nothing
        body = json.dumps({"token": "token-official", "role": "admin"}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        print(f"[tls-login] {self.address_string()} {fmt % args}")


if __name__ == "__main__":
    try:
        _make_self_signed()
    except ImportError:
        raise SystemExit(
            "need the 'cryptography' package: python -m pip install cryptography")
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(_cert, _key)
    srv = http.server.HTTPServer((HOST, PORT), _Handler)
    srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
    print(f"Lab TLS login server on https://{HOST}:{PORT} (self-signed, lab-only)")
    print("Stop with Ctrl+C.")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\n[tls-login] stopped")
