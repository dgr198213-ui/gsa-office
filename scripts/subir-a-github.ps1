# Sube el repo a GitHub como repositorio PRIVADO. Uso (PowerShell, desde la carpeta del repo):
#   powershell -ExecutionPolicy Bypass -File scripts\subir-a-github.ps1 [-Nombre gsa-oficina-tecnica]
# Requisitos: git y GitHub CLI (gh). No guarda claves: gh te pide iniciar sesión en el navegador.
# NOTA: este script no se ha podido probar en el entorno donde se escribió.
param([string]$Nombre = "gsa-oficina-tecnica")
$ErrorActionPreference = "Stop"
foreach ($c in "git", "gh") { if (-not (Get-Command $c -ErrorAction SilentlyContinue)) { throw "Falta instalar: $c" } }

# 1. Seguridad: nada de PDFs, planos, comprimidos, Word ni claves
$prohibidos = Get-ChildItem -Recurse -File -Include *.pdf, *.dwg, *.dxf, *.rar, *.docx, .env |
  Where-Object { $_.FullName -notmatch "node_modules|\\.git\\" }
if ($prohibidos) {
  $prohibidos | ForEach-Object { Write-Host "NO SUBIR: $($_.FullName)" -ForegroundColor Red }
  throw "Hay archivos que no deben ir al repositorio. Quítalos o muévelos fuera de la carpeta."
}

# 2. Identidad de git
if (-not (git config user.name)) { git config user.name (Read-Host "Tu nombre para los commits") }
if (-not (git config user.email)) { git config user.email (Read-Host "Tu email para los commits") }

# 3. Commit
if (-not (Test-Path .git)) { git init -b main }
git add .
git status --short
if ((Read-Host "¿Es esto lo que quieres subir? (s/n)") -ne "s") { throw "Cancelado" }
git commit -m "Primera versión: núcleo determinista, catálogo de reglas y prototipos"

# 4. Crear el repo privado y subir
gh auth status 2>$null
if ($LASTEXITCODE -ne 0) { gh auth login }
gh repo create $Nombre --private --source . --push
Write-Host "Listo: repositorio privado '$Nombre' creado." -ForegroundColor Green
