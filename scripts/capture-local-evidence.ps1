<#
  capture-local-evidence.ps1 — one-command helper to (re)generate the exact
  loopback traffic for the ARP-evidence screenshots, on a single Windows laptop.

  It does NOT drive Wireshark (you take the screenshots). It:
    1. checks the graded server is up on :8080 (starts it if you pass -StartServer),
    2. starts the lab TLS login server on :8443 (mitm/tls_login_server.py),
    3. fires the plaintext POST /login (HTTP) and the encrypted POST /login (HTTPS),
    4. prints the exact Wireshark display filters + save paths,
    5. stops only the TLS server it started.

  Capture these while it runs (Win+Shift+S), save as:
    dashboard/assets/evidence/12-wireshark-filter.png   (filter: http and tcp.port == 8080)
    dashboard/assets/evidence/13-follow-http-stream.png (Follow > HTTP Stream on POST /login)
    dashboard/assets/evidence/15-https-ciphertext.png   (filter: tls and tcp.port == 8443)

  Usage:
    powershell -ExecutionPolicy Bypass -File scripts/capture-local-evidence.ps1
    powershell -ExecutionPolicy Bypass -File scripts/capture-local-evidence.ps1 -StartServer
#>
param([switch]$StartServer)

$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$py = (Get-Command python -ErrorAction SilentlyContinue)
if (-not $py) { $py = (Get-Command py -ErrorAction SilentlyContinue) }
if (-not $py) { Write-Error "Python not found on PATH."; exit 1 }
$py = $py.Source

function Test-Up([string]$Url) {
  try { Invoke-WebRequest -Uri $Url -TimeoutSec 2 -UseBasicParsing | Out-Null; return $true }
  catch { return $false }
}

# 1. graded server on :8080
if (-not (Test-Up "http://127.0.0.1:8080/health")) {
  if ($StartServer) {
    Write-Host "[*] Starting graded server on :8080 ..."
    $srv = Start-Process -FilePath $py -ArgumentList "`"$root\server.py`"" -PassThru -WindowStyle Hidden
    Start-Sleep -Seconds 2
  } else {
    Write-Error "Server not up on :8080. Start it (python server.py) or pass -StartServer."
    exit 1
  }
}
Write-Host "[+] Graded server reachable on http://127.0.0.1:8080"

# 2. lab TLS server on :8443
Write-Host "[*] Starting lab TLS login server on :8443 ..."
$tls = Start-Process -FilePath $py -ArgumentList "`"$root\mitm\tls_login_server.py`"" -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 2

try {
  $demo = '{\"username\":\"official\",\"password\":\"rally2026\"}'
  Write-Host ""
  Write-Host "=== START WIRESHARK NOW on the loopback adapter, then this fires the traffic ==="
  Write-Host "    (press Enter once Wireshark is capturing)"
  [void](Read-Host)

  Write-Host "[*] Firing PLAINTEXT login over HTTP :8080"
  & curl.exe -s -X POST http://127.0.0.1:8080/login -H "Content-Type: application/json" -d $demo
  Write-Host ""
  Write-Host "[*] Firing ENCRYPTED login over HTTPS :8443 (self-signed, -k)"
  & curl.exe -sk -X POST https://127.0.0.1:8443/login -H "Content-Type: application/json" -d $demo
  Write-Host ""
  Write-Host ""
  Write-Host "=== Now take the three screenshots in Wireshark ==="
  Write-Host "  12-wireshark-filter.png    filter:  http and tcp.port == 8080   (click the POST /login row)"
  Write-Host "  13-follow-http-stream.png  right-click that row > Follow > HTTP Stream"
  Write-Host "  15-https-ciphertext.png    filter:  tls and tcp.port == 8443    (click an Application Data row)"
  Write-Host "  Save all three into: $root\dashboard\assets\evidence\"
  Write-Host ""
  Write-Host "Press Enter when done to shut down the TLS server ..."
  [void](Read-Host)
}
finally {
  if ($tls -and -not $tls.HasExited) { Stop-Process -Id $tls.Id -Force; Write-Host "[*] Stopped lab TLS server." }
  # we deliberately do NOT stop the graded server unless we started it
  if ($StartServer -and $srv -and -not $srv.HasExited) { Stop-Process -Id $srv.Id -Force; Write-Host "[*] Stopped server we started." }
}
