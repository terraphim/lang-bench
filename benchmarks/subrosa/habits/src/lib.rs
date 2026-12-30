//! Common habits in Rust tests. Which of them let a tool reuse a pass?

#[cfg(test)]
mod tests {
    use std::{
        collections::HashMap,
        env, fs,
        io::{Read, Write},
        net::{TcpListener, TcpStream},
        path::PathBuf,
        process::Command,
        sync::atomic::{AtomicU32, Ordering},
        thread,
        time::{Duration, Instant, SystemTime, UNIX_EPOCH},
    };

    fn round_trip(dir: PathBuf) {
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("x"), "x").unwrap();
        assert_eq!(fs::read_to_string(dir.join("x")).unwrap(), "x");
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn pure_function() {
        assert_eq!("rust".len(), 4);
    }

    #[test]
    fn hash_map() {
        let map: HashMap<_, _> = (0..100).map(|n| (n, n * n)).collect();
        assert_eq!(map.values().sum::<i32>(), 328_350);
    }

    #[test]
    fn temp_dir_named_by_clock() {
        let nanos = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
        round_trip(env::temp_dir().join(format!("habits-{nanos}")));
    }

    #[test]
    fn temp_dir_named_by_pid_and_counter() {
        static NEXT: AtomicU32 = AtomicU32::new(0);
        let n = NEXT.fetch_add(1, Ordering::Relaxed);
        round_trip(env::temp_dir().join(format!("habits-{}-{n}", std::process::id())));
    }

    #[test]
    fn temp_dir_from_tempfile() {
        let dir = tempfile::tempdir().unwrap();
        round_trip(dir.path().join("inner"));
    }

    #[test]
    fn instant_elapsed() {
        let start = Instant::now();
        assert!(start.elapsed() < Duration::from_secs(60));
    }

    #[test]
    fn sleep() {
        thread::sleep(Duration::from_millis(5));
    }

    #[test]
    fn localhost_socket() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let client = thread::spawn(move || TcpStream::connect(addr).unwrap().write_all(b"hi").unwrap());
        let mut text = String::new();
        listener.accept().unwrap().0.read_to_string(&mut text).unwrap();
        client.join().unwrap();
        assert_eq!(text, "hi");
    }

    #[test]
    fn child_process() {
        assert!(Command::new("true").status().unwrap().success());
    }

    #[test]
    fn current_dir() {
        assert!(env::current_dir().unwrap().join("Cargo.toml").exists());
    }

    #[test]
    fn manifest_dir() {
        assert!(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("Cargo.toml").exists());
    }
}
