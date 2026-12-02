param(
  [string]$IdentityName = $env:MSIX_PACKAGE_IDENTITY_NAME,
  [string]$Publisher = $env:MSIX_PACKAGE_PUBLISHER,
  [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"

function Assert-CommandAvailable {
  param([string]$Name)

  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    throw "Required command was not found: $Name"
  }
}

$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path
Set-Location $repoRoot

if ($IdentityName -notmatch '^[A-Za-z0-9.-]{3,50}$' -or $IdentityName -match '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$') {
  throw "Set MSIX_PACKAGE_IDENTITY_NAME to the Identity Name shown in Partner Center. The Product ID GUID is not this value."
}
if ([string]::IsNullOrWhiteSpace($Publisher) -or -not $Publisher.StartsWith("CN=", [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "Set MSIX_PACKAGE_PUBLISHER to the exact Publisher distinguished name shown in Partner Center (for example, CN=...)."
}

$makeAppx = (Get-Command MakeAppx.exe -ErrorAction SilentlyContinue).Source
if (-not $makeAppx) {
  $sdkBin = Join-Path ([Environment]::GetEnvironmentVariable("ProgramFiles(x86)")) "Windows Kits/10/bin"
  $makeAppx = Get-ChildItem -Path "$sdkBin/*/x64/MakeAppx.exe" -File -ErrorAction SilentlyContinue |
    Sort-Object { [version]$_.Directory.Parent.Name } -Descending |
    Select-Object -First 1 -ExpandProperty FullName
}
if (-not $makeAppx) {
  throw "MakeAppx.exe was not found. Install the Windows SDK or add MakeAppx.exe to PATH."
}

$packageJson = Get-Content -LiteralPath "package.json" -Raw | ConvertFrom-Json
$tauriConfig = Get-Content -LiteralPath "src-tauri/tauri.conf.json" -Raw | ConvertFrom-Json
if ($packageJson.version -ne $tauriConfig.version) {
  throw "Version mismatch: package.json=$($packageJson.version), tauri.conf.json=$($tauriConfig.version)."
}
if ($packageJson.version -notmatch '^(?<major>0|[1-9]\d*)\.(?<minor>0|[1-9]\d*)\.(?<patch>0|[1-9]\d*)$') {
  throw "MSIX requires a stable major.minor.patch version. Received: $($packageJson.version)"
}

$versionParts = @([int]$Matches.major, [int]$Matches.minor, [int]$Matches.patch, 0)
if ($versionParts | Where-Object { $_ -gt 65535 }) {
  throw "MSIX version components must not exceed 65535. Received: $($packageJson.version)"
}
$msixVersion = $versionParts -join "."

$releaseRoot = [System.IO.Path]::GetFullPath((Join-Path $repoRoot "src-tauri/target/release"))
$executablePath = Join-Path $releaseRoot "mdview.exe"
if (-not $SkipBuild) {
  Assert-CommandAvailable -Name "npm.cmd"
  Write-Host "Building the Windows executable for MSIX..." -ForegroundColor Cyan
  & npm.cmd run tauri -- build --no-bundle --ci
  if ($LASTEXITCODE -ne 0) {
    throw "Tauri executable build failed with exit code $LASTEXITCODE."
  }
}
if (-not (Test-Path -LiteralPath $executablePath)) {
  throw "Windows executable was not found: $executablePath"
}

$bundleRoot = [System.IO.Path]::GetFullPath((Join-Path $releaseRoot "bundle"))
$bundlePrefix = $bundleRoot.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar
$stagingPath = [System.IO.Path]::GetFullPath((Join-Path $bundleRoot ("msix-staging-" + [guid]::NewGuid())))
$outputPath = [System.IO.Path]::GetFullPath((Join-Path $bundleRoot "msix"))
foreach ($path in @($stagingPath, $outputPath)) {
  if (-not $path.StartsWith($bundlePrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Refusing to modify a path outside the Windows bundle output directory: $path"
  }
}

New-Item -ItemType Directory -Path $stagingPath | Out-Null
New-Item -ItemType Directory -Path $outputPath -Force | Out-Null

Copy-Item -LiteralPath $executablePath -Destination (Join-Path $stagingPath "MDView.exe")
Copy-Item -LiteralPath "LICENSE" -Destination $stagingPath
$assetNames = @("StoreLogo.png", "Square150x150Logo.png", "Square44x44Logo.png")
$assetsPath = Join-Path $stagingPath "Assets"
New-Item -ItemType Directory -Path $assetsPath -Force | Out-Null
foreach ($assetName in $assetNames) {
  $sourceAsset = Join-Path $repoRoot "src-tauri/icons/$assetName"
  if (-not (Test-Path -LiteralPath $sourceAsset)) {
    throw "Required MSIX logo asset was not found: $sourceAsset"
  }
  Copy-Item -LiteralPath $sourceAsset -Destination (Join-Path $assetsPath $assetName)
}

$templatePath = Join-Path $repoRoot "src-tauri/windows/Package.appxmanifest.template.xml"
[xml]$manifest = Get-Content -LiteralPath $templatePath -Raw
$namespaceManager = [System.Xml.XmlNamespaceManager]::new($manifest.NameTable)
$namespaceManager.AddNamespace("f", "http://schemas.microsoft.com/appx/manifest/foundation/windows10")
$identityNode = $manifest.SelectSingleNode("/f:Package/f:Identity", $namespaceManager)
if (-not $identityNode) {
  throw "The MSIX manifest template is missing its Identity element."
}
$identityNode.SetAttribute("Name", $IdentityName)
$identityNode.SetAttribute("Publisher", $Publisher)
$identityNode.SetAttribute("Version", $msixVersion)
$manifest.Save((Join-Path $stagingPath "AppxManifest.xml"))

$artifactName = "MDView_${msixVersion}_x64.msix"
Push-Location $outputPath
try {
  Remove-Item -LiteralPath (Join-Path $outputPath $artifactName) -Force -ErrorAction SilentlyContinue
  & $makeAppx pack /d $stagingPath /p $artifactName /o
  if ($LASTEXITCODE -ne 0) {
    throw "MakeAppx packaging failed with exit code $LASTEXITCODE."
  }
} finally {
  Pop-Location
  Remove-Item -LiteralPath $stagingPath -Recurse -Force -ErrorAction SilentlyContinue
}

$artifactPath = Join-Path $outputPath $artifactName
if (-not (Test-Path -LiteralPath $artifactPath)) {
  throw "MSIX package was not created: $artifactPath"
}

$sizeMb = [math]::Round((Get-Item -LiteralPath $artifactPath).Length / 1MB, 2)
Write-Host "Created Store-submission MSIX: $artifactPath ($sizeMb MB)" -ForegroundColor Green
