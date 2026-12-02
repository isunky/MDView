# Windows MSIX packaging

MDView keeps its existing MSI and portable ZIP builds. The MSIX is an additional package for Microsoft Store submission; the unsigned Store-submission file is not published as a direct-download GitHub Release asset.

## Partner Center identity

In Microsoft Partner Center, open the MSIX app and go to **Product management → Product identity**. Use the exact values shown there ([Microsoft instructions](https://learn.microsoft.com/en-us/windows/apps/publish/view-app-identity-details)):

- `Package/Identity/Name` → `MSIX_PACKAGE_IDENTITY_NAME`
- `Package/Identity/Publisher` → `MSIX_PACKAGE_PUBLISHER` (include the `CN=` prefix)

The Product ID GUID is not either of these values. Do not substitute it for the package identity. Confirm the product also lists `Sunky` as `Package/Properties/PublisherDisplayName`, which is the display name in the manifest.

## GitHub Actions

Add both values as repository **Actions variables**. They are package metadata, not secrets. Release and manually triggered installer workflows create the `mdview-windows-msix-store-submission` artifact when both variables are present. If either is missing, CI skips MSIX and continues building the MSI and portable ZIP.

## Local build

On Windows, install the [Windows SDK](https://developer.microsoft.com/windows/downloads/windows-sdk/) (which includes MakeAppx) and set the two variables in PowerShell:

```powershell
$env:MSIX_PACKAGE_IDENTITY_NAME = "<Identity Name from Partner Center>"
$env:MSIX_PACKAGE_PUBLISHER = "<Publisher from Partner Center>"
npm run package:msix:windows
```

The output is `src-tauri/target/release/bundle/msix/MDView_<version>_x64.msix`. The package uses the app version as `major.minor.patch.0`, declares `.md` and `.markdown` associations, and is deliberately unsigned for Microsoft Store submission. Microsoft Store signs the package during publication. Store updates are managed by Microsoft Store, so the MSIX build does not show the MSI in-app updater.

The existing `npm run package:windows` command remains unchanged and continues to create the MSI, portable ZIP, and SHA-256 file. Windows builds still require the WebView2 Runtime; MDView does not bundle it.
