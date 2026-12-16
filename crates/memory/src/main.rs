//! One Firefox-wide private working set sample per native message. No tab data.
use std::io::{self, Read, Write};
use windows_sys::Win32::{
    Foundation::{CloseHandle, INVALID_HANDLE_VALUE},
    System::{Diagnostics::ToolHelp::*, ProcessStatus::*, Threading::*},
};
fn sample() -> Option<usize> {
    // SAFETY: buffers match the Win32 layouts, all handles are local and closed here.
    unsafe {
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snap == INVALID_HANDLE_VALUE {
            return None;
        }
        let mut e = PROCESSENTRY32W::default();
        e.dwSize = size_of_val(&e) as u32;
        let mut ok = Process32FirstW(snap, &mut e);
        let mut sum = 0;
        let mut complete = true;
        while ok != 0 {
            let len = e
                .szExeFile
                .iter()
                .position(|v| *v == 0)
                .unwrap_or(e.szExeFile.len());
            if String::from_utf16_lossy(&e.szExeFile[..len]).eq_ignore_ascii_case("firefox.exe") {
                let h = OpenProcess(
                    PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_VM_READ,
                    0,
                    e.th32ProcessID,
                );
                if h.is_null() {
                    complete = false;
                    break;
                }
                let mut info = PROCESS_MEMORY_COUNTERS_EX2::default();
                info.cb = size_of_val(&info) as u32;
                let read = K32GetProcessMemoryInfo(h, (&raw mut info).cast(), info.cb);
                CloseHandle(h);
                if read == 0 {
                    complete = false;
                    break;
                }
                sum += info.PrivateWorkingSetSize;
            }
            ok = Process32NextW(snap, &mut e);
        }
        CloseHandle(snap);
        (complete && sum > 0).then_some(sum)
    }
}
fn main() -> io::Result<()> {
    let mut input = io::stdin().lock();
    let mut request = [0u8; 12];
    input.read_exact(&mut request)?;
    if &request != b"\x08\x00\x00\x00\"sample\"" {
        return Ok(());
    }
    let value = sample().map(|v| v.to_string()).unwrap_or("null".into());
    let mut out = io::stdout().lock();
    out.write_all(&(value.len() as u32).to_le_bytes())?;
    out.write_all(value.as_bytes())
}
