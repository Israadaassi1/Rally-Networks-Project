<#
  start-local.ps1 -- one-command local demo launcher for Rally Networks.

  Starts the race-control backend (server.py, :8080) and the dashboard
  (dashboard/server.py, :9090) on THIS machine, pointed at the local backend,
  then waits until both answer before printing the URLs.

  Local is the default. For a multi-machine lab, set the backend address before
  launching the dashboard instead of using this script -- see docs/multi-machine-guide.md:
      $env:RALLY_RACE_CONTROL = "192.168.100.10:8080"

  Safety:
    - If a port is already in use, this does NOT start a second server on it;
      it reuses whatever is there (and warns).
    - It only ever stops the two processes IT started (tracked by PID), never
      unrelated python.exe processes.
    - Ctrl+C cleans up only those two.
#>

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$py = (Get-Command python -ErrorAction SilentlyContinue)
if (-not $py) { $py = (Get-Command py -ErrorAction SilentlyContinue) }
if (-not $py) { Write-Error "Python not found on PATH. Install Python 3 and retry."; exit 1 }
$py = $py.Source

function Test-Port([int]$Port) {
    # $true if something is already listening on 127.0.0.1:$Port
    try { (Test-NetConnection -ComputerName 127.0.0.1 -Port $Port -WarningAction SilentlyContinue).TcpTestSucceeded }
    catch { $false }
}

function Wait-Url([string]$Url, [int]$TimeoutSec = 10) {
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    while ((Get-Date) -lt $deadline) {
        try { Invoke-RestMethod -Uri $Url -TimeoutSec 2 | Out-Null; return $true } catch { Start-Sleep -Milliseconds 400 }
    }
    return $false
}

$started = @()   # PIDs this script owns, for cleanup

function Start-Service([string]$Name, [int]$Port, [string]$ScriptRelPath, [hashtable]$Env) {
    if (Test-Port $Port) {
        Write-Host "[$Name] port $Port already in use -- reusing the existing server (not starting a second)." -ForegroundColor Yellow
        return
    }
    Write-Host "[$Name] starting on port $Port ..."
    # Per-service env (e.g. the public site runs the same server with a
    # different port, static root, and PUBLIC_MODE). Set before launch, cleared
    # after, so each child inherits only its own overrides.
    if ($Env) { foreach ($k in $Env.Keys) { Set-Item "env:$k" $Env[$k] } }
    try {
        Start-Process -FilePath $py -ArgumentList (Join-Path $root $ScriptRelPath) `
                      -WorkingDirectory $root -NoNewWindow | Out-Null
    } finally {
        if ($Env) { foreach ($k in $Env.Keys) { Remove-Item "env:$k" -ErrorAction SilentlyContinue } }
    }
    # Track the PORT, not the launched PID: on Windows `python`/`py` is often a
    # stub that re-execs the real interpreter and then exits immediately, so the
    # PID we get back is dead within milliseconds and killing its "tree" finds
    # nothing -- orphaning the real listener. The listener on the port is the
    # thing to stop, and it's unambiguous because we only reach here when WE
    # started this port (an already-busy port returns above, untouched).
    $script:started += $Port
}

function Stop-Port([int]$Port) {
    $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $conn) { return }
    # Belt-and-suspenders: we only ever track a port we started ourselves, but
    # still confirm the current listener is a python process before killing it,
    # so a rebind by something unrelated in the gap can't be caught in error.
    $proc = Get-Process -Id $conn.OwningProcess -ErrorAction SilentlyContinue
    if ($proc -and $proc.ProcessName -notmatch 'python|py') {
        Write-Host "Port $Port now owned by '$($proc.ProcessName)' (not ours) -- leaving it." -ForegroundColor Yellow
        return
    }
    Write-Host "Stopping server on port $Port (PID $($conn.OwningProcess)) ..."
    try { Stop-Process -Id $conn.OwningProcess -Force -ErrorAction SilentlyContinue } catch {}
}

try {
    Start-Service -Name "backend"   -Port 8080 -ScriptRelPath "server.py"
    Start-Service -Name "showcase"  -Port 9090 -ScriptRelPath "dashboard/server.py"
    Start-Service -Name "public"    -Port 8090 -ScriptRelPath "dashboard/server.py" -Env @{
        RALLY_PORT        = "8090"
        RALLY_STATIC_DIR  = (Join-Path $root "public-site")
        RALLY_PUBLIC_MODE = "1"
    }

    $backendOk  = Wait-Url "http://127.0.0.1:8080/health"
    $showcaseOk = Wait-Url "http://127.0.0.1:9090/api/config"
    $publicOk   = Wait-Url "http://127.0.0.1:8090/api/leaderboard"

    Write-Host ""
    if ($backendOk)  { Write-Host "  backend   OK   http://127.0.0.1:8080/health" -ForegroundColor Green }
    else             { Write-Host "  backend   FAIL -- did not answer on :8080" -ForegroundColor Red }
    if ($showcaseOk) { Write-Host "  showcase  OK   http://127.0.0.1:9090  (GUI 1 - race control)" -ForegroundColor Green }
    else             { Write-Host "  showcase  FAIL -- did not answer on :9090" -ForegroundColor Red }
    if ($publicOk)   { Write-Host "  public    OK   http://127.0.0.1:8090  (GUI 2 - client site)" -ForegroundColor Green }
    else             { Write-Host "  public    FAIL -- did not answer on :8090" -ForegroundColor Red }
    Write-Host ""

    if (-not ($backendOk -and $showcaseOk -and $publicOk)) {
        Write-Host "One or more services failed to start. Check the console output above." -ForegroundColor Red
    } else {
        Write-Host "GUI 1 (Showcase, race control):  http://127.0.0.1:9090" -ForegroundColor Cyan
        Write-Host "GUI 2 (Client-facing site):      http://127.0.0.1:8090" -ForegroundColor Cyan
        Write-Host "Press Ctrl+C to stop the servers this script started."
    }

    # Idle until interrupted, so the servers (started -NoNewWindow in this
    # console) keep running and Ctrl+C reaches the finally block.
    while ($true) { Start-Sleep -Seconds 1 }
}
finally {
    # Stop only the ports THIS script started (never one it found already in
    # use and reused). Port-based so it reliably catches the real listener
    # regardless of the launcher-stub/real-interpreter PID split.
    foreach ($port in $started) { Stop-Port $port }
}
