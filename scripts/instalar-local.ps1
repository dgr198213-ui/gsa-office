# Instalación local (Windows). Uso, desde la carpeta del repo:
#   powershell -ExecutionPolicy Bypass -File scripts\instalar-local.ps1
# NOTA: este script no se ha podido probar en el entorno donde se escribió; lee lo que hace antes de ejecutarlo.
$ErrorActionPreference = "Stop"
function Falta($n) { throw "Falta instalar: $n" }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Falta "Node.js 20 o superior (https://nodejs.org)" }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { Falta "npm (viene con Node.js)" }
$py = @("python", "py") | Where-Object { Get-Command $_ -ErrorAction SilentlyContinue } | Select-Object -First 1
if (-not $py) { Write-Host "AVISO: no se encontró Python; no funcionarán el plano ni el cartel." -ForegroundColor Yellow }

Write-Host "1/4 Instalando dependencias de Node..." -ForegroundColor Cyan
npm install
if ($py) { Write-Host "2/4 Instalando dependencias de Python..." -ForegroundColor Cyan; & $py -m pip install -r planos/requirements.txt }

Write-Host "3/4 Configuración..." -ForegroundColor Cyan
if (-not (Test-Path .env)) {
  Copy-Item .env.example .env
  Write-Host "Se creó .env. Ábrelo con el Bloc de notas y pega tu clave en ANTHROPIC_API_KEY (no la compartas ni la subas a ningún sitio)." -ForegroundColor Yellow
}

Write-Host "4/4 Comprobando..." -ForegroundColor Cyan
npm test
npm run doctor
Write-Host "Listo. Cuando tengas la clave en .env: npm run doctor -- --probar" -ForegroundColor Green
