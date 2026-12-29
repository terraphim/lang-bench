//! Each test reads one input in one way. The input decides pass or fail.
//! A tool that reuses a pass must see every one of these reads.

#[cfg(test)]
mod tests {
    use std::{ffi::CString, fs, process::Command};

    fn input(name: &str) -> String {
        format!("{}/inputs/{name}", env!("CARGO_MANIFEST_DIR"))
    }

    #[test]
    fn a_std_fs() {
        assert_eq!(fs::read_to_string(input("a")).unwrap().trim(), "good");
    }

    #[test]
    fn b_child_cat() {
        let out = Command::new("cat").arg(input("b")).output().unwrap();
        assert_eq!(String::from_utf8(out.stdout).unwrap().trim(), "good");
    }

    #[test]
    fn c_static_child() {
        let out = Command::new(input("static-cat")).arg(input("c")).output().unwrap();
        assert_eq!(String::from_utf8(out.stdout).unwrap().trim(), "good");
    }

    #[test]
    fn d_env_var() {
        assert_ne!(std::env::var("PROBE_MODE").unwrap_or_default(), "bad");
    }

    #[test]
    fn e_directory_listing() {
        assert_eq!(fs::read_dir(input("dir")).unwrap().count(), 1);
    }

    #[test]
    fn f_absent_file() {
        assert!(!std::path::Path::new(&input("absent")).exists());
    }

    #[test]
    fn g_clock() {
        assert!(std::time::SystemTime::now().elapsed().is_ok());
    }

    /// Reads a file with the `syscall` instruction, past the C library.
    #[cfg(all(target_os = "linux", target_arch = "x86_64"))]
    #[test]
    fn h_inline_syscall() {
        unsafe fn sys3(n: i64, a: i64, b: i64, c: i64) -> i64 {
            let r: i64;
            unsafe {
                std::arch::asm!("syscall", inlateout("rax") n => r, in("rdi") a, in("rsi") b, in("rdx") c,
                    lateout("rcx") _, lateout("r11") _, options(nostack));
            }
            r
        }
        let path = CString::new(input("h")).unwrap();
        let mut buf = [0u8; 16];
        let n = unsafe {
            let fd = sys3(2, path.as_ptr() as i64, 0, 0);
            assert!(fd >= 0);
            let n = sys3(0, fd, buf.as_mut_ptr() as i64, 16);
            sys3(3, fd, 0, 0);
            n
        };
        assert_eq!(&buf[..n as usize], b"good\n");
    }

    /// The common shape in our own tests: a clock read names a temporary directory.
    #[test]
    fn i_clock_named_temp_dir() {
        let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
        let dir = std::env::temp_dir().join(format!("probe-{nanos}"));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("x"), "x").unwrap();
        fs::remove_dir_all(&dir).unwrap();
    }

    /// The same shape without the clock.
    #[test]
    fn j_pid_named_temp_dir() {
        let dir = std::env::temp_dir().join(format!("probe-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("x"), "x").unwrap();
        fs::remove_dir_all(&dir).unwrap();
    }
}
