//! Substrate benchmark and replay of the reference vector files.

use ac::{Ac, AcHit, MatchKind};
use btree::{Tree, BT_NIL};
use hash::{ahash_batch, ahash_bytes, ahash_str, ahash_u64, fxhash_batch, fxhash_bytes, fxhash_str, fxhash_u64};
use lcg::{append_word, Lcg};
use std::time::Instant;

fn env_u64(name: &str, default: u64) -> Result<u64, String> {
    match std::env::var(name) {
        Ok(text) => text.parse::<u64>().map_err(|_| format!("{name}: expected a decimal u64")),
        Err(_) => Ok(default),
    }
}

fn bench_ac(word_seed_mul: u64, hay_seed: u64) {
    let mut patterns = Vec::with_capacity(5000);
    let mut offsets = Vec::with_capacity(501);
    offsets.push(0);
    for i in 0..500u64 {
        append_word(i, 4 + (i % 12) as usize, word_seed_mul, &mut patterns);
        offsets.push(patterns.len());
    }

    let started = Instant::now();
    let automaton = ac::new_ac(&patterns, &offsets);
    let build_ns = started.elapsed().as_nanos() as u64;

    let mut haystack = Vec::with_capacity((1 << 20) + 15);
    let mut rng = Lcg(hay_seed);
    while haystack.len() < (1 << 20) {
        if rng.next() % 4 == 0 {
            let pattern = (rng.next() % 500) as usize;
            haystack.extend_from_slice(&patterns[offsets[pattern]..offsets[pattern + 1]]);
        } else {
            haystack.push(b'x');
        }
    }

    let mut hits = 0u64;
    let mut matches = Vec::new();
    let started = Instant::now();
    for _ in 0..10 {
        matches.clear();
        automaton.scan_overlap(&haystack, &mut matches);
        hits += matches.len() as u64;
    }
    let scan_ns = started.elapsed().as_nanos() as u64;
    println!("ac_build_ns,{build_ns}");
    println!("ac_scan_ns,{scan_ns}");
    println!("ac_hits,{hits}");
}

fn bench_hash(word_seed_mul: u64) {
    let mut keys = Vec::with_capacity(31_000_000);
    let mut lengths = Vec::with_capacity(1_000_000);
    for i in 0..1_000_000u64 {
        let len = 8 + (i % 24) as usize;
        append_word(i, len, word_seed_mul, &mut keys);
        lengths.push(len);
    }

    let started = Instant::now();
    let ahash_sink = ahash_batch(&keys, &lengths);
    let ahash_ns = started.elapsed().as_nanos() as u64;
    let started = Instant::now();
    let fxhash_sink = fxhash_batch(&keys, &lengths);
    let fxhash_ns = started.elapsed().as_nanos() as u64;
    println!("ahash_ns,{ahash_ns}");
    println!("fxhash_ns,{fxhash_ns}");
    println!("hash_sink,{ahash_sink}:{fxhash_sink}");
}

fn bench_btree(seed: u64, remove_iterations: u64) {
    const N: u64 = 200_000;
    const RANGE: u64 = N * 4;
    let mut tree = Tree::new();
    let mut rng = Lcg(seed);

    let started = Instant::now();
    for _ in 0..N {
        let key = (rng.next() % RANGE) as i64;
        let value = rng.next();
        tree.insert(key, value);
    }
    let insert_ns = started.elapsed().as_nanos() as u64;

    let mut hits = 0u64;
    let started = Instant::now();
    for _ in 0..N {
        if tree.get((rng.next() % RANGE) as i64).is_some() {
            hits += 1;
        }
    }
    let get_ns = started.elapsed().as_nanos() as u64;

    let mut removed = 0u64;
    let started = Instant::now();
    for _ in 0..remove_iterations {
        if tree.remove((rng.next() % RANGE) as i64) {
            removed += 1;
        }
    }
    let remove_ns = started.elapsed().as_nanos() as u64;

    let mut sum = 0u64;
    let started = Instant::now();
    let mut leaf = tree.leftmost();
    while leaf != BT_NIL {
        for i in 0..tree.leaf_count(leaf) {
            sum = sum.wrapping_add((tree.leaf_key(leaf, i) as u64) ^ tree.leaf_value(leaf, i));
        }
        leaf = tree.leaf_next(leaf);
    }
    let iter_ns = started.elapsed().as_nanos() as u64;
    println!("bt_insert_ns,{insert_ns}");
    println!("bt_get_ns,{get_ns}");
    println!("bt_remove_ns,{remove_ns}");
    println!("bt_iter_ns,{iter_ns}");
    println!("bt_sink,{hits}:{removed}:{sum}");
}

fn hex_digit(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

fn decode_hex(text: &str) -> Option<Vec<u8>> {
    let bytes = text.as_bytes();
    if bytes.len() % 2 != 0 {
        return None;
    }
    let mut result = Vec::with_capacity(bytes.len() / 2);
    for i in 0..(bytes.len() / 2) {
        result.push((hex_digit(bytes[i * 2])? << 4) | hex_digit(bytes[i * 2 + 1])?);
    }
    Some(result)
}

fn parse_hex_u64(text: &str) -> Option<u64> {
    if text.is_empty() || text.len() > 16 {
        return None;
    }
    let mut value = 0u64;
    for &byte in text.as_bytes() {
        value = (value << 4) | (hex_digit(byte)? as u64);
    }
    Some(value)
}

fn hex_u64(value: u64) -> String {
    let digits = b"0123456789abcdef";
    let mut text = String::with_capacity(16);
    for shift in (0..16).rev() {
        text.push(digits[((value >> (shift * 4)) & 15) as usize] as char);
    }
    text
}

fn ascii_lower(bytes: &mut [u8]) {
    for byte in bytes {
        if byte.is_ascii_uppercase() {
            *byte += 32;
        }
    }
}

fn expected_hits(text: &str) -> Option<Vec<AcHit>> {
    let mut result = Vec::new();
    if text.is_empty() {
        return Some(result);
    }
    for item in text.split(';') {
        let fields: Vec<&str> = item.split(',').collect();
        if fields.len() != 3 {
            return None;
        }
        result.push(AcHit {
            pat: fields[0].parse().ok()?,
            start: fields[1].parse().ok()?,
            stop: fields[2].parse().ok()?,
        });
    }
    Some(result)
}

fn verify_ac_row(fields: &[&str]) -> bool {
    if fields.len() != 5 {
        return false;
    }
    let mode = fields[1];
    let insensitive = matches!(mode, "ci" | "ci_no" | "ci_ov");
    let anchored = mode.starts_with("anch_");
    let kind = match mode {
        "std" | "ci" | "ci_no" | "anch_std" => MatchKind::Standard,
        "lmf" | "anch_lmf" => MatchKind::LeftmostFirst,
        "lml" | "anch_lml" => MatchKind::LeftmostLongest,
        "overlap" | "ci_ov" => MatchKind::Overlapping,
        _ => return false,
    };
    let mut pattern_bytes = Vec::new();
    let mut offsets = vec![0];
    if fields[2] != "-" {
        for pattern in fields[2].split(',') {
            let Some(mut decoded) = decode_hex(pattern) else { return false; };
            if insensitive {
                ascii_lower(&mut decoded);
            }
            pattern_bytes.extend_from_slice(&decoded);
            offsets.push(pattern_bytes.len());
        }
    }
    let Some(mut text) = decode_hex(fields[3]) else { return false; };
    if insensitive {
        ascii_lower(&mut text);
    }
    let Some(expected) = expected_hits(fields[4]) else { return false; };
    let automaton = ac::new_ac(&pattern_bytes, &offsets);
    let mut actual = Vec::new();
    automaton.find_matches(&text, kind, anchored, &mut actual);
    actual == expected
}

fn verify_hash_row(fields: &[&str]) -> bool {
    if fields.len() != 4 {
        return false;
    }
    let Some(input) = decode_hex(fields[2]) else { return false; };
    let Some(expected) = parse_hex_u64(fields[3]) else { return false; };
    let actual = match (fields[0], fields[1]) {
        ("ahash", "bytes") => ahash_bytes(&input),
        ("ahash", "str") => ahash_str(&input),
        ("ahash", "u64") if input.len() == 8 => {
            let mut value = 0u64;
            for (i, &byte) in input.iter().enumerate() {
                value |= (byte as u64) << (i * 8);
            }
            ahash_u64(value)
        }
        ("fxhash", "bytes") => fxhash_bytes(&input),
        ("fxhash", "str") => fxhash_str(&input),
        ("fxhash", "u64") if input.len() == 8 => {
            let mut value = 0u64;
            for (i, &byte) in input.iter().enumerate() {
                value |= (byte as u64) << (i * 8);
            }
            fxhash_u64(value)
        }
        _ => return false,
    };
    actual == expected
}

fn tree_entries(tree: &Tree) -> Vec<(i64, u64)> {
    let mut result = Vec::with_capacity(tree.len());
    let mut leaf = tree.leftmost();
    while leaf != BT_NIL {
        for i in 0..tree.leaf_count(leaf) {
            result.push((tree.leaf_key(leaf, i), tree.leaf_value(leaf, i)));
        }
        leaf = tree.leaf_next(leaf);
    }
    result
}

fn numeric_entry(entry: (i64, u64)) -> String {
    format!("{}={}", hex_u64(entry.0 as u64), hex_u64(entry.1))
}

fn numeric_list(entries: &[(i64, u64)]) -> String {
    entries.iter().map(|&entry| numeric_entry(entry)).collect::<Vec<_>>().join(";")
}

fn verify_numeric_btree_row(tree: &mut Tree, fields: &[&str]) -> bool {
    if fields.len() != 5 {
        return false;
    }
    match fields[1] {
        "i" => {
            let Some(key) = parse_hex_u64(fields[2]) else { return false; };
            let Some(value) = parse_hex_u64(fields[3]) else { return false; };
            tree.insert(key as i64, value) == (fields[4] == "1")
        }
        "g" => {
            let Some(key) = parse_hex_u64(fields[2]) else { return false; };
            match (tree.get(key as i64), fields[4]) {
                (None, "-") => true,
                (Some(value), expected) => parse_hex_u64(expected) == Some(value),
                _ => false,
            }
        }
        "r" => {
            let Some(key) = parse_hex_u64(fields[2]) else { return false; };
            tree.remove(key as i64) == (fields[4] == "1")
        }
        "c" => tree.len().to_string() == fields[4],
        "f" | "l" => {
            let entries = tree_entries(tree);
            let selected = if fields[1] == "f" { entries.first() } else { entries.last() };
            match selected {
                Some(&entry) => numeric_entry(entry) == fields[4],
                None => fields[4].is_empty(),
            }
        }
        "R" => {
            let Some(start) = parse_hex_u64(fields[2]) else { return false; };
            let Some(stop) = parse_hex_u64(fields[3]) else { return false; };
            let entries: Vec<(i64, u64)> = tree_entries(tree).into_iter()
                .filter(|(key, _)| *key >= (start as i64) && *key < (stop as i64))
                .collect();
            numeric_list(&entries) == fields[4]
        }
        "d" => numeric_list(&tree_entries(tree)) == fields[4],
        _ => false,
    }
}

fn string_index(entries: &[(Vec<u8>, u64)], key: &[u8]) -> Result<usize, usize> {
    let mut i = 0;
    while i < entries.len() && entries[i].0.as_slice() < key {
        i += 1;
    }
    if i < entries.len() && entries[i].0 == key {
        Ok(i)
    } else {
        Err(i)
    }
}

fn verify_string_btree_row(entries: &mut Vec<(Vec<u8>, u64)>, fields: &[&str]) -> bool {
    if fields.len() != 5 {
        return false;
    }
    match fields[1] {
        "i" | "g" | "r" => {
            let Some(key) = decode_hex(fields[2]) else { return false; };
            match fields[1] {
                "i" => match string_index(entries, &key) {
                    Ok(index) => {
                        entries[index].1 = key.len() as u64;
                        fields[4] == "0"
                    }
                    Err(index) => {
                        entries.insert(index, (key.clone(), key.len() as u64));
                        fields[4] == "1"
                    }
                },
                "g" => match string_index(entries, &key) {
                    Ok(index) => entries[index].1.to_string() == fields[4],
                    Err(_) => fields[4] == "-",
                },
                "r" => match string_index(entries, &key) {
                    Ok(index) => {
                        entries.remove(index);
                        fields[4] == "1"
                    }
                    Err(_) => fields[4] == "0",
                },
                _ => false,
            }
        }
        "d" => {
            let encoded = entries.iter().map(|(key, value)| {
                let key_hex = key.iter().map(|&byte| {
                    let digits = b"0123456789abcdef";
                    let mut text = String::new();
                    text.push(digits[(byte >> 4) as usize] as char);
                    text.push(digits[(byte & 15) as usize] as char);
                    text
                }).collect::<String>();
                format!("{key_hex}={value}")
            }).collect::<Vec<_>>().join(";");
            encoded == fields[4]
        }
        _ => false,
    }
}

fn verify_file(mode: &str, path: &str) -> Result<(usize, usize), String> {
    let text = std::fs::read_to_string(path).map_err(|error| format!("{path}: {error}"))?;
    let mut rows = 0;
    let mut failed = 0;
    let mut group = String::new();
    let mut tree = Tree::new();
    let mut strings: Vec<(Vec<u8>, u64)> = Vec::new();
    for raw_line in text.split_terminator('\n') {
        let line = raw_line.strip_suffix('\r').unwrap_or(raw_line);
        if line.is_empty() {
            continue;
        }
        rows += 1;
        let fields: Vec<&str> = line.split('\t').collect();
        let good = match mode {
            "ac" => verify_ac_row(&fields),
            "hash" => verify_hash_row(&fields),
            "btree" => {
                if fields.is_empty() {
                    false
                } else {
                    if fields[0] != group {
                        group = fields[0].to_string();
                        tree = Tree::new();
                        strings.clear();
                    }
                    if group == "str" {
                        verify_string_btree_row(&mut strings, &fields)
                    } else {
                        verify_numeric_btree_row(&mut tree, &fields)
                    }
                }
            }
            _ => false,
        };
        if !good {
            failed += 1;
        }
    }
    Ok((rows, failed))
}

fn run() -> Result<u8, String> {
    let arguments: Vec<String> = std::env::args().collect();
    if arguments.len() == 1 {
        let word_seed_mul = env_u64("WORD_SEED_MUL", 2_654_435_761)?;
        let hay_seed = env_u64("AC_HAY_SEED", 7)?;
        let tree_seed = env_u64("BT_SEED", 11_400_714_819_323_198_485)?;
        let remove_iterations = env_u64("RM_ITERS", 100_000)?;
        bench_ac(word_seed_mul, hay_seed);
        bench_hash(word_seed_mul);
        bench_btree(tree_seed, remove_iterations);
        return Ok(0);
    }
    if arguments.len() == 4 && arguments[1] == "verify" {
        let mode = arguments[2].as_str();
        if !matches!(mode, "ac" | "hash" | "btree") {
            return Err(format!("unknown verification mode: {mode}"));
        }
        let (rows, failed) = verify_file(mode, &arguments[3])?;
        println!("{mode} rows={rows} failed={failed}");
        return Ok(if rows == 0 || failed != 0 { 1 } else { 0 });
    }
    Err("usage: bench [verify ac|hash|btree FILE]".to_string())
}

fn main() -> u8 {
    match run() {
        Ok(status) => status,
        Err(message) => {
            eprintln!("{message}");
            2
        }
    }
}
