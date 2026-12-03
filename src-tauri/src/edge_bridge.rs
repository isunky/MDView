use std::io::{self, Read, Seek, Write};
use std::process::{Command, Stdio};

const ORIGIN: &str = "chrome-extension://ageogglpdkmagllaflcojopkbchcfckl/";
const LIMIT: usize = 8 * 1024 * 1024;
const DRAFT_ARG: &str = "--mdview-edge-draft";

#[derive(serde::Deserialize)]
#[serde(deny_unknown_fields)]
struct Request {
    content: String,
}

fn read_frame(mut input: impl Read) -> io::Result<Vec<u8>> {
    let mut header = [0; 4];
    input.read_exact(&mut header)?;
    let length = u32::from_le_bytes(header) as usize;
    if length == 0 || length > LIMIT {
        return Err(io::ErrorKind::InvalidData.into());
    }
    let mut bytes = vec![0; length];
    input.read_exact(&mut bytes)?;
    Ok(bytes)
}

fn launch_draft() -> io::Result<()> {
    let bytes = read_frame(io::stdin().lock())?;
    let request: Request = serde_json::from_slice(&bytes)?;
    let mut draft = tempfile::tempfile()?;
    draft.write_all(request.content.as_bytes())?;
    draft.rewind()?;
    Command::new(std::env::current_exe()?)
        .arg(DRAFT_ARG)
        .stdin(Stdio::from(draft))
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()?;
    Ok(())
}

pub(crate) fn handle_native_host() -> bool {
    let Some(origin) = std::env::args().nth(1) else {
        return false;
    };
    if !origin.starts_with("chrome-extension://") {
        return false;
    }
    let reply: &[u8] = if origin == ORIGIN && launch_draft().is_ok() {
        br#"{"ok":true}"#
    } else {
        br#"{"ok":false}"#
    };
    let mut output = io::stdout().lock();
    let _ = output
        .write_all(&(reply.len() as u32).to_le_bytes())
        .and_then(|_| output.write_all(reply))
        .and_then(|_| output.flush());
    true
}

pub(crate) fn read_startup_draft() -> Option<String> {
    if std::env::args().nth(1).as_deref() != Some(DRAFT_ARG) {
        return None;
    }
    let mut bytes = Vec::new();
    io::stdin()
        .take(LIMIT as u64 + 1)
        .read_to_end(&mut bytes)
        .ok()?;
    if bytes.len() > LIMIT {
        return None;
    }
    String::from_utf8(bytes).ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_a_framed_message() {
        assert_eq!(read_frame(&b"\x03\0\0\0abc"[..]).unwrap(), b"abc");
    }

    #[test]
    fn rejects_oversized_and_truncated_frames() {
        assert!(read_frame(&((LIMIT + 1) as u32).to_le_bytes()[..]).is_err());
        assert!(read_frame(&b"\x03\0\0\0ab"[..]).is_err());
    }
}
