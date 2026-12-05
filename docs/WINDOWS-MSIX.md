# Windows MSIX packaging

MDView keeps its existing MSI and portable ZIP builds. The MSIX is an additional package for Microsoft Store submission; the unsigned Store-submission file is not published as a direct-download GitHub Release asset.

## Partner Center identity

In Microsoft Partner Center, open the MSIX app and go to **Product management → Product identity**. Use the exact values shown there ([Microsoft instructions](https://learn.microsoft.com/en-us/windows/apps/publish/view-app-identity-details)):

- `Package/Identity/Name` → `MSIX_PACKAGE_IDENTITY_NAME`
- `Package/Identity/Publisher` → `MSIX_PACKAGE_PUBLISHER` (include the `CN=` prefix)

The Product ID GUID is not either of these values. Do not substitute it for the package identity. Confirm the product also lists `Sunky` as `Package/Properties/PublisherDisplayName`, which is the display name in the manifest.

## GitHub Actions

Set the two package identity values above as repository **Actions variables**. Run **Actions → Microsoft Store → Run workflow** on the branch or tag containing the desired app version. The workflow produces the unsigned `mdview-windows-msix-store-submission` artifact. Leave **Submit the MSIX to Microsoft Store for certification** unchecked to build the package for manual upload, including the first submission.

After the first publication is live, enable the submit option to send a newer package to Partner Center for certification. The update uses Store ID `9PGXH0KGHRP0`. Associate a Microsoft Entra application with the Partner Center account, assign it the **Manager** role, and add these repository **Actions secrets**. See [Microsoft's setup instructions](https://learn.microsoft.com/windows/apps/publish/msstore-dev-cli/github-actions).

| Secret | Value |
| --- | --- |
| `AZURE_AD_TENANT_ID` | Microsoft Entra directory (tenant) ID |
| `AZURE_AD_APPLICATION_CLIENT_ID` | Microsoft Entra application (client) ID |
| `AZURE_AD_APPLICATION_SECRET` | Client secret value |
| `SELLER_ID` | Partner Center seller ID |

The existing Release and installer workflows can also produce the MSIX artifact when both package identity values are configured as repository **Actions variables**. These runs build the package for download from Actions.

## Local build

On Windows, install the [Windows SDK](https://developer.microsoft.com/windows/downloads/windows-sdk/) (which includes MakeAppx) and set the two variables in PowerShell:

```powershell
$env:MSIX_PACKAGE_IDENTITY_NAME = "<Identity Name from Partner Center>"
$env:MSIX_PACKAGE_PUBLISHER = "<Publisher from Partner Center>"
npm run package:msix:windows
```

The output is `src-tauri/target/release/bundle/msix/MDView_<version>_x64.msix`. The package uses the app version as `major.minor.patch.0`, declares `.md` and `.markdown` associations, and is deliberately unsigned for Microsoft Store submission. Microsoft Store signs the package during publication. Store updates are managed by Microsoft Store, so the MSIX build does not show the MSI in-app updater.

The existing `npm run package:windows` command remains unchanged and continues to create the MSI, portable ZIP, and SHA-256 file. Windows builds still require the WebView2 Runtime; MDView does not bundle it.
