//! Reads through safe, ordinary `rustix` calls. On Linux x86-64 its default backend calls the kernel directly.

#[cfg(test)]
mod tests {
    use rustix::fs::{CWD, Mode, OFlags};

    fn input(name: &str) -> String {
        format!("{}/inputs/{name}", env!("CARGO_MANIFEST_DIR"))
    }

    #[test]
    fn a_std_fs() {
        assert_eq!(std::fs::read_to_string(input("a")).unwrap().trim(), "good");
    }

    #[test]
    fn d_env_var() {
        assert_ne!(std::env::var("PROBE_MODE").unwrap_or_default(), "bad");
    }

    #[test]
    fn k_rustix_open() {
        let fd = rustix::fs::openat(CWD, input("k"), OFlags::RDONLY, Mode::empty()).unwrap();
        let mut text = String::new();
        std::io::Read::read_to_string(&mut std::fs::File::from(fd), &mut text).unwrap();
        assert_eq!(text.trim(), "good");
    }

    #[test]
    fn l_rustix_stat_absent() {
        assert!(rustix::fs::stat(input("absent")).is_err());
    }
}
