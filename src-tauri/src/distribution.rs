#[tauri::command]
pub(crate) fn get_app_distribution() -> &'static str {
    #[cfg(target_os = "windows")]
    {
        classify_windows_distribution(is_packaged_app(), is_portable_distribution())
    }
    #[cfg(not(target_os = "windows"))]
    {
        "unsupported"
    }
}

#[cfg(target_os = "windows")]
fn is_packaged_app() -> bool {
    const ERROR_INSUFFICIENT_BUFFER: u32 = 122;

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetCurrentPackageFullName(
            package_full_name_length: *mut u32,
            package_full_name: *mut u16,
        ) -> u32;
    }

    let mut length = 0;
    unsafe {
        GetCurrentPackageFullName(&mut length, std::ptr::null_mut()) == ERROR_INSUFFICIENT_BUFFER
    }
}

#[cfg(any(target_os = "windows", test))]
fn classify_windows_distribution(is_packaged: bool, is_portable: bool) -> &'static str {
    if is_packaged {
        "windows-packaged"
    } else if is_portable {
        "windows-portable"
    } else {
        "windows-installed"
    }
}

#[cfg(target_os = "windows")]
fn is_portable_distribution() -> bool {
    std::env::current_exe()
        .ok()
        .and_then(|path| path.parent().map(std::path::Path::to_path_buf))
        .is_some_and(|directory| directory.join("MDView.portable").is_file())
}

#[cfg(test)]
mod tests {
    use super::classify_windows_distribution;

    #[test]
    fn packaged_distribution_takes_precedence_over_portable_marker() {
        assert_eq!(
            classify_windows_distribution(true, true),
            "windows-packaged"
        );
    }

    #[test]
    fn portable_distribution_is_detected_without_package_identity() {
        assert_eq!(
            classify_windows_distribution(false, true),
            "windows-portable"
        );
    }

    #[test]
    fn installed_distribution_is_the_default_for_unmarked_executables() {
        assert_eq!(
            classify_windows_distribution(false, false),
            "windows-installed"
        );
    }
}
