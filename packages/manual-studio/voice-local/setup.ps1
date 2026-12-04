# Creates voice-local/.venv and installs the local TTS stack, then checks the GPU.
#   pnpm --filter @gina-haya/manual-studio voice:setup
#   (or: powershell -ExecutionPolicy Bypass -File setup.ps1 [-Python <path to python.exe>] [-Tools])
#   -Tools also installs yt-dlp, demucs and faster-whisper for extract_reference.py (voice:ref).
param([string]$Python = "", [switch]$Tools)
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$venv = Join-Path $here ".venv"
$venvPy = Join-Path $venv "Scripts\python.exe"

function Find-Python {
  foreach ($v in @("3.12", "3.11", "3.10")) {
    try {
      $exe = (& py "-$v" -c "import sys; print(sys.executable)" 2>$null)
      if ($LASTEXITCODE -eq 0 -and $exe -and (Test-Path $exe)) { return $exe.Trim() }
    } catch {}
  }
  return $null
}

if (-not (Test-Path $venvPy)) {
  if (-not $Python) { $Python = Find-Python }
  if (-not $Python) {
    Write-Host "No Python 3.10-3.12 found. Install one: winget install Python.Python.3.12" -ForegroundColor Red
    exit 1
  }
  Write-Host "Creating venv with $Python"
  & $Python -m venv $venv
  if ($LASTEXITCODE -ne 0) { exit 1 }
}

& $venvPy -m pip install --upgrade pip
& $venvPy -m pip install -r (Join-Path $here "requirements.txt")
if ($LASTEXITCODE -ne 0) { Write-Host "pip install failed" -ForegroundColor Red; exit 1 }

if ($Tools) {
  & $venvPy -m pip install --extra-index-url https://download.pytorch.org/whl/cu124 `
    -r (Join-Path $here "requirements-tools.txt") -c (Join-Path $here "constraints-torch.txt")
  if ($LASTEXITCODE -ne 0) { Write-Host "tools install failed" -ForegroundColor Red; exit 1 }
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "yt-dlp needs Node.js (or deno) for YouTube" -ForegroundColor Yellow
  }
}

if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
  Write-Host "ffmpeg not on PATH - finalize needs it: winget install Gyan.FFmpeg" -ForegroundColor Yellow
}

& $venvPy -c @"
import torch, sys
print('python', sys.version.split()[0], '| torch', torch.__version__, '| CUDA build', torch.version.cuda)
if torch.cuda.is_available():
    p = torch.cuda.get_device_properties(0)
    print('GPU OK:', p.name, f'{p.total_memory/2**30:.1f} GB')
else:
    print('WARNING: CUDA not available - generation will run on CPU (very slow).')
"@
Write-Host "Model weights download to the Hugging Face cache on the first voice:gen run."
