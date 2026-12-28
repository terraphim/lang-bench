//! Replays the shared rows in `rows/` against the real `ignore` and `fff-search`
//! crates. The row format is defined in `rows/FORMAT.md`.
//!
//! ```text
//! search-rows [--dir DIR] [--file NAME]             check every file, or one of them
//! search-rows [--dir DIR] [--file NAME] --observe   print the crate's result for rows
//!                                                   whose expected column is "?"
//! ```
//!
//! The exit code is non-zero when a row fails, is malformed, or still carries "?".

use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime};

use fff_search::file_picker::{FFFMode, FilePicker};
use fff_search::grep::{Casing, GrepMode, GrepResult, GrepSearchOptions, parse_grep_query};
use fff_search::{
    AiGrepConfig, Constraint, ContentCacheBudget, FilePickerOptions, FuzzySearchOptions,
    PaginationArgs, QueryParser, SharedFilePicker, SharedFrecency,
};
use ignore::gitignore::{GitignoreBuilder, gitconfig_excludes_path};
use ignore::overrides::OverrideBuilder;
use ignore::types::TypesBuilder;
use ignore::{Match, WalkBuilder, WalkState};
use serde_json::{Map, Value, json};

const CORPORA: [&str; 6] = [
    "ignore_gitignore_twin.tsv",
    "ignore_override_twin.tsv",
    "ignore_walk_twin.tsv",
    "fff_grep_twin.tsv",
    "fff_score_twin.tsv",
    "fff_path_twin.tsv",
];

/// Every fixture file and directory gets this mtime, so ordering by
/// modification time does not depend on the clock.
const FIXED_MTIME: u64 = 1_600_000_000;

fn main() {
    let mut observe = false;
    let mut dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../rows");
    let mut only: Option<String> = None;
    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--observe" => observe = true,
            "--file" => {
                let name = args.next().expect("--file needs a name");
                assert!(CORPORA.contains(&name.as_str()), "unknown file {name}");
                only = Some(name);
            }
            "--dir" => dir = PathBuf::from(args.next().expect("--dir needs a path")),
            other => panic!("unknown argument {other}"),
        }
    }

    let home = tempfile::tempdir().expect("temporary HOME");
    let home_path = home.path().canonicalize().expect("canonical HOME");
    // SAFETY: no other thread exists yet.
    unsafe {
        std::env::set_var("HOME", &home_path);
        std::env::set_var("USERPROFILE", &home_path);
        std::env::set_var("XDG_CONFIG_HOME", home_path.join("xdg"));
        std::env::set_var("GIT_CONFIG_GLOBAL", "/dev/null");
        std::env::set_var("GIT_CONFIG_NOSYSTEM", "1");
    }

    let (mut rows, mut passed, mut failed, mut skipped) = (0usize, 0usize, 0usize, 0usize);
    let mut ids = BTreeSet::new();
    for name in CORPORA {
        if only.as_deref().is_some_and(|wanted| wanted != name) {
            continue;
        }
        let text = fs::read_to_string(dir.join(name)).unwrap_or_else(|e| panic!("{name}: {e}"));
        let (mut r, mut p, mut f, mut s) = (0usize, 0usize, 0usize, 0usize);
        for line in text.lines() {
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            r += 1;
            let cols: Vec<&str> = line.split('\t').collect();
            assert!(cols.len() == 5, "{name}: row needs 5 columns: {line}");
            let (id, provenance) = (cols[0], cols[2]);
            assert!(ids.insert(id.to_string()), "duplicate case id {id}");
            assert!(
                matches!(provenance, "assert" | "adapted" | "observed"),
                "{id}: bad provenance {provenance}"
            );
            let input: Value =
                serde_json::from_str(cols[3]).unwrap_or_else(|e| panic!("{id} input: {e}"));
            // Parse and validate every expected value before any skip, so a
            // malformed row cannot pass because the host cannot run it.
            let expected: Option<Value> = if observe && cols[4] == "?" {
                None
            } else {
                let v: Value =
                    serde_json::from_str(cols[4]).unwrap_or_else(|e| panic!("{id} expected: {e}"));
                assert!(
                    matches!(&v, Value::Object(map) if !map.is_empty()),
                    "{id}: expected must be a non-empty JSON object: {}",
                    cols[4]
                );
                Some(v)
            };

            if let Some(reason) = unmet_requirement(&input) {
                s += 1;
                if !observe {
                    println!("SKIP {id}: {reason}");
                }
                continue;
            }
            if observe && cols[4] != "?" {
                continue;
            }

            // Silent only while the row runs; other panics keep their message.
            std::panic::set_hook(Box::new(|_| {}));
            let actual = std::panic::catch_unwind(|| run(&input, &dir, &home_path)).unwrap_or_else(
                |payload| {
                    let message = payload
                        .downcast_ref::<String>()
                        .cloned()
                        .or_else(|| payload.downcast_ref::<&str>().map(|m| m.to_string()))
                        .unwrap_or_default();
                    json!({ "panic": message })
                },
            );
            drop(std::panic::take_hook());
            if observe {
                println!("{id}\t{actual}");
                continue;
            }
            match expected {
                Some(Value::Object(map)) if matches_all(&map, &actual) => p += 1,
                _ => {
                    f += 1;
                    println!("FAIL {id}\n  expected {}\n  actual   {actual}", cols[4]);
                }
            }
        }
        if !observe {
            println!("{name}: rows={r} pass={p} fail={f} skipped={s}");
        }
        rows += r;
        passed += p;
        failed += f;
        skipped += s;
    }
    if !observe {
        println!("TOTAL: rows={rows} pass={passed} fail={failed} skipped={skipped}");
        drop(home);
        std::process::exit(i32::from(failed > 0 || rows == 0));
    }
}

fn unmet_requirement(input: &Value) -> Option<&'static str> {
    match input.get("requires").and_then(Value::as_str) {
        None => None,
        Some("unix") => (!cfg!(unix)).then_some("needs unix"),
        Some("macos") => (!cfg!(target_os = "macos")).then_some("needs macOS"),
        Some("windows") => (!cfg!(windows)).then_some("needs Windows"),
        Some("non_utf8_names") => {
            (!accepts_non_utf8_names()).then_some("filesystem rejects invalid UTF-8 names")
        }
        Some(other) => panic!("unknown requirement {other}"),
    }
}

#[cfg(unix)]
fn accepts_non_utf8_names() -> bool {
    use std::os::unix::ffi::OsStrExt;
    let dir = tempfile::tempdir().expect("tempdir");
    fs::write(
        dir.path().join(std::ffi::OsStr::from_bytes(b"\xff\xfe")),
        b"",
    )
    .is_ok()
}

#[cfg(not(unix))]
fn accepts_non_utf8_names() -> bool {
    false
}

/// Each expected key must be satisfied by the same key of the actual result.
/// An object whose keys all start with `$` is a set of matchers that must all
/// hold, anything else is equality.
fn matches_all(expected: &Map<String, Value>, actual: &Value) -> bool {
    expected.iter().all(|(key, want)| {
        let Some(got) = actual.get(key) else {
            return false;
        };
        matches_one(want, got)
    })
}

fn matches_one(want: &Value, got: &Value) -> bool {
    match want.as_object() {
        Some(map) if !map.is_empty() && map.keys().all(|k| k.starts_with('$')) => {
            map.iter().all(|(op, arg)| apply(op, arg, got))
        }
        _ => want == got,
    }
}

fn apply(op: &str, arg: &Value, got: &Value) -> bool {
    let number = |v: &Value| v.as_i64().expect("numeric matcher");
    let items = got.as_array();
    let text = |v: &Value| v.as_str().unwrap_or_default().to_string();
    let contains = |needle: &Value| match items {
        Some(list) => list.contains(needle),
        None => text(got).contains(&text(needle)),
    };
    match op {
        "$ge" => got.as_i64().is_some_and(|g| g >= number(arg)),
        "$le" => got.as_i64().is_some_and(|g| g <= number(arg)),
        "$ne" => got != arg,
        "$has" => arg.as_array().expect("list").iter().all(contains),
        "$lacks" => !arg.as_array().expect("list").iter().any(contains),
        "$each_contains" => items.is_some_and(|l| l.iter().all(|i| text(i).contains(&text(arg)))),
        "$some_contains" => items.is_some_and(|l| l.iter().any(|i| text(i).contains(&text(arg)))),
        "$none_contains" => items.is_some_and(|l| !l.iter().any(|i| text(i).contains(&text(arg)))),
        other => panic!("unknown matcher {other}"),
    }
}

fn run(input: &Value, corpus_dir: &Path, home: &Path) -> Value {
    match str_of(input, "op") {
        "gitignore" => op_gitignore(input, corpus_dir),
        "excludes_path" => op_excludes_path(input, home),
        "override" => op_override(input),
        "types" => op_types(input),
        "walk" => op_walk(input),
        "grep" => op_grep(input),
        "casing" => op_casing(input),
        "search" => op_search(input),
        "files" => op_files(input),
        "distance_penalty" => json!({
            "penalty": fff_search::path_utils::calculate_distance_penalty(
                input["current_file"].as_str(),
                str_of(input, "candidate_dir"),
            )
        }),
        "swap_case" => json!({
            "byte": fff_search::simd_string_utils::case::ascii_swap_case(
                u8::try_from(input["byte"].as_u64().expect("byte")).expect("u8"),
            )
        }),
        "memmem" => op_memmem(input),
        "memmem_random" => op_memmem_random(input),
        "cache_budget" => op_cache_budget(input),
        other => panic!("unknown op {other}"),
    }
}

fn str_of<'a>(value: &'a Value, key: &str) -> &'a str {
    value[key]
        .as_str()
        .unwrap_or_else(|| panic!("missing string {key}"))
}

fn strings(value: &Value) -> Vec<&str> {
    value
        .as_array()
        .map(|a| a.iter().map(|v| v.as_str().expect("string")).collect())
        .unwrap_or_default()
}

fn flag(value: &Value, key: &str, default: bool) -> bool {
    value.get(key).and_then(Value::as_bool).unwrap_or(default)
}

fn size(value: &Value, key: &str) -> Option<usize> {
    value
        .get(key)
        .and_then(Value::as_u64)
        .map(|v| usize::try_from(v).expect("usize"))
}

fn match_name<T>(m: &Match<T>) -> Value {
    let name = match m {
        Match::None => "none",
        Match::Ignore(_) => "ignore",
        Match::Whitelist(_) => "whitelist",
    };
    json!({ "match": name, "ignored": m.is_ignore() })
}

fn op_gitignore(input: &Value, corpus_dir: &Path) -> Value {
    let mut builder = GitignoreBuilder::new(str_of(input, "root"));
    builder
        .case_insensitive(flag(input, "case_insensitive", false))
        .expect("case_insensitive");
    let mut add_error = false;
    if let Some(file) = input["file"].as_str() {
        add_error |= builder.add(corpus_dir.join(file)).is_some();
    }
    if let Some(text) = input["text"].as_str() {
        // `add_str` is test-only upstream; this is its loop over the public `add_line`.
        for line in text.lines() {
            if builder.add_line(None, line).is_err() {
                add_error = true;
                break;
            }
        }
    }
    let gitignore = builder.build().expect("build gitignore");
    let Some(path) = input["path"].as_str() else {
        return json!({ "built": true, "add_error": add_error });
    };
    let is_dir = flag(input, "is_dir", false);
    let mut out = if flag(input, "parents", false) {
        match_name(&gitignore.matched_path_or_any_parents(path, is_dir))
    } else {
        match_name(&gitignore.matched(path, is_dir))
    };
    out["add_error"] = json!(add_error);
    out
}

fn op_excludes_path(input: &Value, home: &Path) -> Value {
    let xdg = home.join("xdg");
    let targets = [
        ("home_gitconfig", home.join(".gitconfig")),
        ("xdg_gitconfig", xdg.join("git/config")),
    ];
    for (key, path) in &targets {
        let _ = fs::remove_file(path);
        if let Some(content) = input[*key].as_str() {
            fs::create_dir_all(path.parent().expect("parent")).expect("mkdir");
            fs::write(path, content).expect("write gitconfig");
        }
    }
    let found = gitconfig_excludes_path().map(|p| {
        p.to_string_lossy()
            .replace(&xdg.to_string_lossy().into_owned(), "$XDG_CONFIG_HOME")
            .replace(&home.to_string_lossy().into_owned(), "$HOME")
    });
    for (_, path) in &targets {
        let _ = fs::remove_file(path);
    }
    json!({ "path": found })
}

fn op_override(input: &Value) -> Value {
    let mut builder = OverrideBuilder::new(str_of(input, "root"));
    builder
        .case_insensitive(flag(input, "case_insensitive", false))
        .expect("case_insensitive");
    for glob in strings(&input["globs"]) {
        builder.add(glob).expect("override glob");
    }
    let matcher = builder.build().expect("build override");
    match_name(&matcher.matched(str_of(input, "path"), flag(input, "is_dir", false)))
}

fn op_types(input: &Value) -> Value {
    let mut builder = TypesBuilder::new();
    for def in strings(&input["defs"]) {
        builder.add_def(def).expect("type definition");
    }
    if let Some(bad) = input["bad_def"].as_str() {
        let listing = |b: &TypesBuilder| format!("{:?}", b.definitions());
        let before = listing(&builder);
        let error = builder.add_def(bad).is_err();
        return json!({ "error": error, "unchanged": before == listing(&builder) });
    }
    for name in strings(&input["select"]) {
        builder.select(name);
    }
    for name in strings(&input["negate"]) {
        builder.negate(name);
    }
    let types = builder.build().expect("build types");
    let ignored = types.matched(str_of(input, "path"), false).is_ignore();
    json!({ "ignored": ignored })
}

// ---------------------------------------------------------------- fixtures

fn set_mtime(path: &Path, secs: u64) {
    let time = SystemTime::UNIX_EPOCH + Duration::from_secs(secs);
    // Directories and unreadable names are left alone when this fails.
    if let Ok(file) = fs::File::options().write(true).open(path) {
        let _ = file.set_modified(time);
    }
}

fn file_bytes(entry: &Value, root: &Path) -> Vec<u8> {
    if let Some(parts) = entry["gen"].as_array() {
        let mut out = Vec::new();
        for part in parts {
            let text = part["text"].as_str().unwrap_or_default();
            let times = size(part, "times").unwrap_or(1);
            if part["numbered"].as_bool() == Some(true) {
                for i in 0..times {
                    out.extend_from_slice(text.replace("{i}", &i.to_string()).as_bytes());
                }
            } else {
                out.extend_from_slice(text.repeat(times).as_bytes());
            }
        }
        return out;
    }
    entry["content"]
        .as_str()
        .unwrap_or_default()
        .replace("$ROOT", &root.to_string_lossy())
        .into_bytes()
}

#[cfg(unix)]
fn path_from_hex(hex: &str) -> PathBuf {
    use std::os::unix::ffi::OsStringExt;
    let mut path = PathBuf::new();
    for part in hex.split('/') {
        let bytes: Vec<u8> = (0..part.len())
            .step_by(2)
            .map(|i| u8::from_str_radix(&part[i..i + 2], 16).expect("hex"))
            .collect();
        path.push(std::ffi::OsString::from_vec(bytes));
    }
    path
}

#[cfg(not(unix))]
fn path_from_hex(_: &str) -> PathBuf {
    panic!("hex paths need unix")
}

/// Creates the `tree` of a row under `root`.
fn materialise(input: &Value, root: &Path) {
    let empty = Vec::new();
    for entry in input["tree"].as_array().unwrap_or(&empty) {
        // `many` expands one entry into numbered files.
        if let Some(count) = size(entry, "many") {
            for i in 0..count {
                let rel = str_of(entry, "p").replace("{i}", &i.to_string());
                let path = root.join(rel);
                fs::create_dir_all(path.parent().expect("parent")).expect("mkdir");
                let mut bytes = file_bytes(entry, root);
                if size(entry, "tail_at") == Some(i) {
                    bytes.extend_from_slice(str_of(entry, "tail").as_bytes());
                }
                fs::write(&path, bytes).expect("write");
                set_mtime(&path, FIXED_MTIME);
            }
            continue;
        }
        let path = match entry["hex"].as_str() {
            Some(hex) => root.join(path_from_hex(hex)),
            None => root.join(str_of(entry, "p")),
        };
        fs::create_dir_all(path.parent().expect("parent")).expect("mkdir");
        match entry["kind"].as_str().unwrap_or("file") {
            "dir" => fs::create_dir_all(&path).expect("mkdir"),
            "symlink" => {
                #[cfg(unix)]
                std::os::unix::fs::symlink(root.join(str_of(entry, "target")), &path)
                    .expect("symlink");
            }
            "file" => {
                fs::write(&path, file_bytes(entry, root)).expect("write");
                let mtime = entry["mtime"].as_u64().unwrap_or(FIXED_MTIME);
                set_mtime(&path, mtime);
            }
            other => panic!("unknown entry kind {other}"),
        }
    }
    // A minimal repository with an unborn HEAD, written without running git.
    if flag(input, "git_repo", false) {
        for dir in [".git/objects", ".git/refs/heads"] {
            fs::create_dir_all(root.join(dir)).expect("mkdir .git");
        }
        fs::write(root.join(".git/HEAD"), "ref: refs/heads/main\n").expect("write HEAD");
    }
}

fn fixture() -> (tempfile::TempDir, PathBuf) {
    let dir = tempfile::tempdir().expect("tempdir");
    let root = dir.path().canonicalize().expect("canonical tempdir");
    (dir, root)
}

// ---------------------------------------------------------------- walker

fn walker(input: &Value, root: &Path, base: &Path) -> (WalkBuilder, Vec<bool>) {
    let mut builder = WalkBuilder::new(base);
    let opts = &input["opts"];
    let mut ignore_errors = Vec::new();
    if let Some(v) = opts["standard_filters"].as_bool() {
        builder.standard_filters(v);
    }
    type Toggle = fn(&mut WalkBuilder, bool) -> &mut WalkBuilder;
    let toggles: [(&str, Toggle); 8] = [
        ("hidden", WalkBuilder::hidden),
        ("parents", WalkBuilder::parents),
        ("ignore", WalkBuilder::ignore),
        ("git_ignore", WalkBuilder::git_ignore),
        ("git_global", WalkBuilder::git_global),
        ("git_exclude", WalkBuilder::git_exclude),
        ("require_git", WalkBuilder::require_git),
        ("follow_links", WalkBuilder::follow_links),
    ];
    for (key, apply) in toggles {
        if let Some(v) = opts[key].as_bool() {
            apply(&mut builder, v);
        }
    }
    for name in strings(&opts["custom_ignore"]) {
        builder.add_custom_ignore_filename(name);
    }
    for name in strings(&opts["add_ignore"]) {
        ignore_errors.push(builder.add_ignore(root.join(name)).is_some());
    }
    if let Some(depth) = size(opts, "min_depth") {
        builder.min_depth(Some(depth));
    }
    if let Some(depth) = size(opts, "max_depth") {
        builder.max_depth(Some(depth));
    }
    if let Some(limit) = opts["max_filesize"].as_u64() {
        builder.max_filesize(Some(limit));
    }
    if let Some(name) = opts["filter_out_name"].as_str() {
        let name = name.to_string();
        builder.filter_entry(move |e| e.file_name().to_string_lossy() != name);
    }
    if !strings(&opts["override_globs"]).is_empty() {
        let mut overrides = OverrideBuilder::new(base);
        for glob in strings(&opts["override_globs"]) {
            overrides.add(glob).expect("override glob");
        }
        builder.overrides(overrides.build().expect("overrides"));
    }
    (builder, ignore_errors)
}

fn error_count(error: &ignore::Error) -> usize {
    match error {
        ignore::Error::Partial(errors) => errors.iter().map(error_count).sum(),
        ignore::Error::WithPath { err, .. }
        | ignore::Error::WithDepth { err, .. }
        | ignore::Error::WithLineNumber { err, .. } => error_count(err),
        _ => 1,
    }
}

fn op_walk(input: &Value) -> Value {
    let (_guard, root) = fixture();
    materialise(input, &root);
    let base = match input["root"].as_str() {
        Some(sub) => root.join(sub),
        None => root.clone(),
    };
    let relative = |path: &Path| {
        let rel = path.strip_prefix(&base).expect("under root");
        rel.to_string_lossy().replace('\\', "/")
    };

    let (builder, add_ignore_errors) = walker(input, &root, &base);
    let mut serial = Vec::new();
    let mut errors = 0;
    let mut root_is_symlink = false;
    for result in builder.build() {
        match result {
            Err(e) => errors += error_count(&e),
            Ok(entry) => {
                errors += entry.error().map_or(0, error_count);
                if entry.depth() == 0 {
                    root_is_symlink = entry.path_is_symlink();
                }
                let rel = relative(entry.path());
                if !rel.is_empty() {
                    serial.push(rel);
                }
            }
        }
    }
    serial.sort();

    let (builder, _) = walker(input, &root, &base);
    let (sender, receiver) = std::sync::mpsc::channel();
    builder.build_parallel().run(|| {
        let sender = sender.clone();
        Box::new(move |result| {
            if let Ok(entry) = result {
                sender.send(entry.into_path()).expect("send");
            }
            WalkState::Continue
        })
    });
    drop(sender);
    let mut parallel: Vec<String> = receiver
        .iter()
        .map(|p| relative(&p))
        .filter(|p| !p.is_empty())
        .collect();
    parallel.sort();

    json!({
        "paths": serial,
        "parallel_agrees": serial == parallel,
        "errors": errors,
        "add_ignore_errors": add_ignore_errors.iter().filter(|e| **e).count(),
        "root_is_symlink": root_is_symlink,
    })
}

// ---------------------------------------------------------------- fff

/// Scans a fixture. `scan: "shared"` uses the background scan with content
/// indexing, which also classifies binary files by content.
fn with_picker<T>(input: &Value, root: &Path, body: impl FnOnce(&FilePicker) -> T) -> T {
    let shared = input["scan"].as_str() == Some("shared");
    let options = FilePickerOptions {
        base_path: root.to_string_lossy().into_owned(),
        enable_mmap_cache: false,
        enable_content_indexing: shared,
        mode: if shared {
            FFFMode::Neovim
        } else {
            FFFMode::default()
        },
        watch: false,
        ..Default::default()
    };
    if !shared {
        let mut picker = FilePicker::new(options).expect("FilePicker");
        picker.collect_files().expect("collect_files");
        return body(&picker);
    }
    let picker = SharedFilePicker::default();
    FilePicker::new_with_shared_state(picker.clone(), SharedFrecency::default(), options)
        .expect("FilePicker");
    let deadline = Instant::now() + Duration::from_secs(60);
    loop {
        // Binary classification of large files runs in the post-scan content
        // indexing pass, so wait for that too before reading file flags.
        let ready = picker.read().ok().is_some_and(|g| {
            g.as_ref().is_some_and(|p| {
                !p.is_scan_active() && !p.is_post_scan_active() && p.bigram_index().is_some()
            })
        });
        if ready {
            break;
        }
        assert!(Instant::now() < deadline, "scan did not finish");
        std::thread::sleep(Duration::from_millis(10));
    }
    let guard = picker.read().expect("read picker");
    body(guard.as_ref().expect("picker"))
}

fn casing(name: Option<&str>) -> Option<Casing> {
    name.map(|n| match n {
        "smart" => Casing::Smart,
        "sensitive" => Casing::Sensitive,
        "insensitive" => Casing::Insensitive,
        other => panic!("unknown casing {other}"),
    })
}

fn grep_options(input: &Value) -> GrepSearchOptions {
    let o = &input["opts"];
    GrepSearchOptions {
        max_file_size: o["max_file_size"].as_u64().unwrap_or(10 * 1024 * 1024),
        max_matches_per_file: size(o, "max_matches_per_file").unwrap_or(200),
        smart_case: flag(o, "smart_case", true),
        casing: casing(o["casing"].as_str()),
        file_offset: 0,
        page_limit: size(o, "page_limit").unwrap_or(200),
        mode: match input["mode"].as_str().unwrap_or("plain") {
            "plain" => GrepMode::PlainText,
            "regex" => GrepMode::Regex,
            "fuzzy" => GrepMode::Fuzzy,
            other => panic!("unknown mode {other}"),
        },
        time_budget_ms: o["time_budget_ms"].as_u64().unwrap_or(0),
        enforce_time_budget: flag(o, "enforce_time_budget", false),
        before_context: size(o, "before_context").unwrap_or(0),
        after_context: size(o, "after_context").unwrap_or(0),
        classify_definitions: false,
        trim_whitespace: flag(o, "trim_whitespace", false),
        abort_signal: None,
    }
}

/// Matches sorted by path then line, so file order cannot change the result.
fn grep_json(picker: &FilePicker, result: &GrepResult<'_>) -> Value {
    let mut matches: Vec<(String, u64, Value)> = result
        .matches
        .iter()
        .map(|m| {
            let path = result.files[m.file_index].relative_path(picker);
            let detail = json!({
                "path": path,
                "line": m.line_number,
                "col": m.col,
                "content": m.line_content,
                "offsets": m.match_byte_offsets.iter().map(|&(a, b)| json!([a, b])).collect::<Vec<_>>(),
                "before": m.context_before,
                "after": m.context_after,
                "fuzzy_score": m.fuzzy_score,
            });
            (path, m.line_number, detail)
        })
        .collect();
    matches.sort_by(|a, b| (&a.0, a.1).cmp(&(&b.0, b.1)));
    let mut files: Vec<String> = result
        .files
        .iter()
        .map(|f| f.relative_path(picker))
        .collect();
    files.sort();
    let column = |key: &str| matches.iter().map(|m| m.2[key].clone()).collect::<Vec<_>>();
    let mut lengths: Vec<usize> = result
        .matches
        .iter()
        .map(|m| m.line_content.len())
        .collect();
    lengths.sort_unstable();
    json!({
        "count": matches.len(),
        "files": files,
        "file_count": result.files.len(),
        "lines": column("line"),
        "contents": column("content"),
        "offsets": column("offsets"),
        "cols": column("col"),
        "before": column("before"),
        "after": column("after"),
        "fuzzy_scores": column("fuzzy_score"),
        "scores_present": matches.iter().all(|m| !m.2["fuzzy_score"].is_null()),
        "scores_absent": matches.iter().all(|m| m.2["fuzzy_score"].is_null()),
        "max_content_len": lengths.last().copied().unwrap_or(0),
        "literal_fallback": result.literal_fallback,
        "regex_error": result.regex_fallback_error.is_some(),
        "next_file_offset": result.next_file_offset,
        "filtered_file_count": result.filtered_file_count,
        "searched_all": result.total_files_searched == result.filtered_file_count,
    })
}

fn op_grep(input: &Value) -> Value {
    let (_guard, root) = fixture();
    materialise(input, &root);
    with_picker(input, &root, |picker| {
        let mut options = grep_options(input);
        if let Some(patterns) = input.get("patterns") {
            let empty = Vec::new();
            let constraints: Vec<Constraint<'_>> = input["constraints"]
                .as_array()
                .unwrap_or(&empty)
                .iter()
                .map(|c| match str_of(c, "kind") {
                    "path_segment" => Constraint::PathSegment(str_of(c, "value")),
                    "file_path" => Constraint::FilePath(str_of(c, "value")),
                    other => panic!("unknown constraint {other}"),
                })
                .collect();
            return grep_json(
                picker,
                &picker.multi_grep(&strings(patterns), &constraints, &options),
            );
        }
        let raw = str_of(input, "query");
        let query = match input["parser"].as_str() {
            Some("ai") => QueryParser::new(AiGrepConfig).parse(raw),
            _ => parse_grep_query(raw),
        };
        if !flag(input, "paginate", false) {
            return grep_json(picker, &picker.grep(&query, &options));
        }
        let mut seen = Vec::new();
        let (mut pages, mut advanced) = (0usize, true);
        loop {
            let result = picker.grep(&query, &options);
            seen.extend(
                result
                    .matches
                    .iter()
                    .map(|m| m.line_content.trim().to_string()),
            );
            pages += 1;
            assert!(pages <= 20_000, "pagination did not terminate");
            if result.next_file_offset == 0 {
                break;
            }
            if result.next_file_offset <= options.file_offset {
                advanced = false;
                break;
            }
            options.file_offset = result.next_file_offset;
        }
        let unique: BTreeSet<&String> = seen.iter().collect();
        json!({
            "count": seen.len(),
            "unique": unique.len(),
            "multiple_pages": pages > 1,
            "cursor_advanced": advanced,
        })
    })
}

fn op_casing(input: &Value) -> Value {
    let options = GrepSearchOptions {
        smart_case: flag(input, "smart_case", true),
        casing: casing(input["casing"].as_str()),
        ..Default::default()
    };
    let name = match options.effective_casing() {
        Casing::Smart => "smart",
        Casing::Sensitive => "sensitive",
        Casing::Insensitive => "insensitive",
    };
    json!({ "effective": name })
}

fn op_search(input: &Value) -> Value {
    let (_guard, root) = fixture();
    materialise(input, &root);
    with_picker(input, &root, |picker| {
        let parsed = QueryParser::default().parse(str_of(input, "query"));
        let result = picker.fuzzy_search(
            &parsed,
            None,
            FuzzySearchOptions {
                max_threads: 1,
                current_file: input["current_file"].as_str(),
                pagination: PaginationArgs {
                    offset: size(input, "offset").unwrap_or(0),
                    limit: size(input, "limit").unwrap_or(200),
                },
                ..Default::default()
            },
        );
        let paths: Vec<String> = result
            .items
            .iter()
            .map(|f| f.relative_path(picker))
            .collect();
        let rows: Vec<Value> = paths
            .iter()
            .zip(&result.scores)
            .map(|(p, s)| {
                json!({
                    "path": p,
                    "total": s.total,
                    "base": s.base_score,
                    "filename": s.filename_bonus,
                    "special": s.special_filename_bonus,
                    "frecency": s.frecency_boost,
                    "git_status": s.git_status_boost,
                    "git_recency": s.git_recency_boost,
                    "combo": s.combo_match_boost,
                    "distance": s.distance_penalty,
                    "current_file": s.current_file_penalty,
                    "alignment": s.path_alignment_bonus,
                    "exact": s.exact_match,
                    "type": s.match_type,
                })
            })
            .collect();
        let pick = |key: &str| rows.iter().map(|r| r[key].clone()).collect::<Vec<_>>();
        let mut sorted = paths.clone();
        sorted.sort();
        let totals_descending = result.scores.windows(2).all(|w| w[0].total >= w[1].total);
        json!({
            "totals_descending": totals_descending,
            "paths": paths,
            "sorted_paths": sorted,
            "first": paths.first(),
            "count": paths.len(),
            "total_matched": result.total_matched,
            "types": pick("type"),
            "filename_bonuses": pick("filename"),
            "first_type": rows.first().map(|r| r["type"].clone()),
            "first_filename_bonus": rows.first().map(|r| r["filename"].clone()),
            "second_filename_bonus": rows.get(1).map(|r| r["filename"].clone()),
            "second_type": rows.get(1).map(|r| r["type"].clone()),
            "scores": rows,
        })
    })
}

fn op_files(input: &Value) -> Value {
    let (_guard, root) = fixture();
    materialise(input, &root);
    with_picker(input, &root, |picker| {
        let mut files: Vec<Value> = picker
            .get_files()
            .iter()
            .map(|f| {
                json!([
                    f.relative_path(picker),
                    f.dir_str(picker),
                    f.file_name(picker),
                    f.filename_offset_in_relative_path(),
                    f.is_binary(),
                ])
            })
            .collect();
        files.sort_by_key(|f| f[0].as_str().expect("path").to_string());
        let paths: Vec<Value> = files.iter().map(|f| f[0].clone()).collect();
        let binary: Vec<Value> = files
            .iter()
            .filter(|f| f[4] == json!(true))
            .map(|f| f[0].clone())
            .collect();
        let mut dirs: Vec<String> = picker
            .get_dirs()
            .iter()
            .map(|d| d.relative_path(picker))
            .collect();
        dirs.sort();
        json!({ "paths": paths, "files": files, "binary": binary, "dirs": dirs })
    })
}

fn op_memmem(input: &Value) -> Value {
    let bytes = |key: &str| file_bytes(&input[key], Path::new(""));
    let found =
        fff_search::simd_string_utils::memmem::find(&bytes("haystack"), &bytes("needle_lower"));
    json!({ "index": found })
}

/// The xorshift generator of `memmem.rs` test `matches_reference_on_random_inputs`,
/// compared with a naive ASCII case-insensitive window search.
fn op_memmem_random(input: &Value) -> Value {
    let mut state = 0x9E37_79B9_7F4A_7C15_u64;
    let mut next = move || {
        state ^= state << 13;
        state ^= state >> 7;
        state ^= state << 17;
        state
    };
    let alphabet = str_of(input, "alphabet").as_bytes();
    let n = alphabet.len() as u64;
    let (mut mismatches, mut found) = (0, 0);
    for _ in 0..size(input, "cases").expect("cases") {
        let hlen = next() % 200;
        let nlen = next() % 8;
        let haystack: Vec<u8> = (0..hlen).map(|_| alphabet[(next() % n) as usize]).collect();
        let needle: Vec<u8> = (0..nlen)
            .map(|_| alphabet[(next() % n) as usize].to_ascii_lowercase())
            .collect();
        let reference = if needle.is_empty() {
            Some(0)
        } else {
            haystack
                .windows(needle.len())
                .position(|w| w.eq_ignore_ascii_case(&needle))
        };
        let got = fff_search::simd_string_utils::memmem::find(&haystack, &needle);
        mismatches += u32::from(got != reference);
        found += u32::from(got.is_some());
    }
    json!({ "mismatches": mismatches, "found": found })
}

fn op_cache_budget(input: &Value) -> Value {
    let budget = ContentCacheBudget::with_max_files(size(input, "max_files").expect("max_files"));
    let default = ContentCacheBudget::default();
    json!({
        "max_files": budget.max_files,
        "exhausted": budget.is_exhausted(),
        "file_size_is_max": budget.max_file_size == fff_search::MAX_FFFILE_SIZE,
        "bytes_positive": budget.max_bytes > 0,
        "bytes_default": budget.max_bytes == default.max_bytes,
        "file_size_default": budget.max_file_size == default.max_file_size,
    })
}
