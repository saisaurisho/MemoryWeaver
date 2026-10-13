# Stop MemoryWeaver development processes safely

$projectRoot = $PSScriptRoot

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "             MemoryWeaver Service Stopper                   " -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""

$killedPids = [System.Collections.Generic.HashSet[int]]::new()

# 1. Stop processes on known application ports (5000: Backend, 5173/5174: Frontend, 6001: Flask AI)
$ports = @(5000, 5173, 5174, 6001)
foreach ($port in $ports) {
    try {
        $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
        if ($conns) {
            foreach ($conn in $conns) {
                $pidToKill = $conn.OwningProcess
                if ($pidToKill -gt 4 -and -not $killedPids.Contains($pidToKill)) {
                    $proc = Get-Process -Id $pidToKill -ErrorAction SilentlyContinue
                    if ($proc) {
                        # Check parent process (e.g. nodemon, npm)
                        try {
                            $wmi = Get-CimInstance Win32_Process -Filter "ProcessId = $pidToKill" -ErrorAction SilentlyContinue
                            if ($wmi -and $wmi.ParentProcessId -gt 4 -and -not $killedPids.Contains($wmi.ParentProcessId)) {
                                $parentProc = Get-CimInstance Win32_Process -Filter "ProcessId = $($wmi.ParentProcessId)" -ErrorAction SilentlyContinue
                                if ($parentProc -and ($parentProc.ProcessName -match "node|npm|cmd|powershell") -and ($parentProc.CommandLine -match "MemoryWeaver|server\.js|vite")) {
                                    Write-Host "[STOPPING] Parent supervisor (PID: $($parentProc.ProcessId), Name: $($parentProc.ProcessName)) on port $port" -ForegroundColor Yellow
                                    Stop-Process -Id $parentProc.ProcessId -Force -ErrorAction SilentlyContinue
                                    $null = $killedPids.Add($parentProc.ProcessId)
                                }
                            }
                        } catch {}

                        Write-Host "[STOPPING] Service process on port $port (PID: $pidToKill, Name: $($proc.ProcessName))" -ForegroundColor Yellow
                        Stop-Process -Id $pidToKill -Force -ErrorAction SilentlyContinue
                        $null = $killedPids.Add($pidToKill)
                    }
                }
            }
        }
    } catch {}
}

# 2. Stop isolated Celery workers and Flask AI processes
try {
    $aiProcesses = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
        $_.CommandLine -match "metadata_worker@localhost|video_metadata_worker@localhost|video_journal_worker@localhost|trigger_service\.py"
    }
    if ($aiProcesses) {
        foreach ($proc in $aiProcesses) {
            if (-not $killedPids.Contains($proc.ProcessId)) {
                # Stop parent wrapper cmd process if applicable
                try {
                    if ($proc.ParentProcessId -gt 4 -and -not $killedPids.Contains($proc.ParentProcessId)) {
                        $parent = Get-CimInstance Win32_Process -Filter "ProcessId = $($proc.ParentProcessId)" -ErrorAction SilentlyContinue
                        if ($parent -and $parent.ProcessName -eq "cmd.exe") {
                            Stop-Process -Id $parent.ProcessId -Force -ErrorAction SilentlyContinue
                            $null = $killedPids.Add($parent.ProcessId)
                        }
                    }
                } catch {}

                Write-Host "[STOPPING] Celery / AI worker (PID: $($proc.ProcessId), Name: $($proc.ProcessName))" -ForegroundColor Yellow
                Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
                $null = $killedPids.Add($proc.ProcessId)
            }
        }
    }
} catch {}

# 3. Stop MemoryWeaver Vite / Node processes if any remain in workspace
try {
    $mwNodeProcesses = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
        $_.ProcessName -match "^node" -and $_.CommandLine -match "MemoryWeaver.*vite"
    }
    if ($mwNodeProcesses) {
        foreach ($proc in $mwNodeProcesses) {
            if (-not $killedPids.Contains($proc.ProcessId)) {
                Write-Host "[STOPPING] Vite Frontend dev server (PID: $($proc.ProcessId))" -ForegroundColor Yellow
                Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
                $null = $killedPids.Add($proc.ProcessId)
            }
        }
    }
} catch {}

Write-Host ""
if ($killedPids.Count -gt 0) {
    Write-Host "[SUCCESS] Stopped $($killedPids.Count) MemoryWeaver process(es)." -ForegroundColor Green
} else {
    Write-Host "[INFO] No active MemoryWeaver service processes were running." -ForegroundColor Gray
}
Write-Host ""
