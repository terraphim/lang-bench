//! Writes the test vectors for the Goose packages, with the real Rust crates.
//!
//! `cargo run` writes the three fixed files in `../testdata`. The matcher
//! tables also go through the aho-corasick crate again, and a difference stops
//! the run. `cargo run -- fuzz` writes the random vectors too.

include!("ac_tests.rs"); // SearchTest + t! + verbatim const tables

use std::collections::BTreeMap;
use std::fmt::Write as _;
use std::hash::{BuildHasher, Hasher};

use aho_corasick::{Anchored, AhoCorasick, Input, MatchKind};

fn hex(b: &[u8]) -> String {
    let mut s = String::with_capacity(b.len() * 2);
    for x in b { let _ = write!(s, "{:02x}", x); }
    s
}

fn collections() -> Vec<(&'static str, TestCollection)> {
    vec![
        ("std", AC_STANDARD_NON_OVERLAPPING),
        ("overlap", AC_STANDARD_OVERLAPPING),
        ("lmf", AC_LEFTMOST_FIRST),
        ("lml", AC_LEFTMOST_LONGEST),
        ("anch_std", AC_STANDARD_ANCHORED_NON_OVERLAPPING),
        ("anch_lmf", AC_LEFTMOST_FIRST_ANCHORED),
        ("anch_lml", AC_LEFTMOST_LONGEST_ANCHORED),
        ("ci", &[ASCII_CASE_INSENSITIVE]),
        ("ci_no", &[ASCII_CASE_INSENSITIVE_NON_OVERLAPPING]),
        ("ci_ov", &[ASCII_CASE_INSENSITIVE_OVERLAPPING]),
    ]
}

fn run(kind: &str, test: &SearchTest) -> Vec<(usize, usize, usize)> {
    let ci = kind.starts_with("ci");
    let anchored = kind.starts_with("anch_");
    let mk = if kind.ends_with("lmf") {
        MatchKind::LeftmostFirst
    } else if kind.ends_with("lml") {
        MatchKind::LeftmostLongest
    } else {
        MatchKind::Standard
    };
    let ac = AhoCorasick::builder()
        .match_kind(mk)
        .ascii_case_insensitive(ci)
        .start_kind(aho_corasick::StartKind::Both)
        .build(test.patterns)
        .unwrap();
    let it: Box<dyn Iterator<Item = aho_corasick::Match>> = if kind == "overlap" || kind == "ci_ov" {
        Box::new(ac.find_overlapping_iter(test.haystack))
    } else if anchored {
        Box::new(ac.try_find_iter(Input::new(test.haystack).anchored(Anchored::Yes)).unwrap())
    } else {
        Box::new(ac.find_iter(test.haystack))
    };
    it.map(|m| (m.pattern().as_usize(), m.start(), m.end())).collect()
}

fn dump_ac(out: &mut String) -> (usize, usize) {
    let (mut n, mut bad) = (0usize, 0usize);
    for (kind, coll) in collections() {
        for group in coll {
            for t in *group {
                let got = run(kind, t);
                let exp: Vec<(usize, usize, usize)> =
                    t.matches.iter().map(|&(p, s, e)| (p, s, e)).collect();
                if got != exp { bad += 1; eprintln!("CRATE-MISMATCH {} {}", kind, t.name); }
                let pats = if t.patterns.is_empty() { "-".to_string() } else {
                    t.patterns.iter().map(|p| hex(p.as_bytes())).collect::<Vec<_>>().join(",")
                };
                let mats = exp.iter().map(|&(p, s, e)| format!("{},{},{}", p, s, e)).collect::<Vec<_>>().join(";");
                let _ = writeln!(out, "{}\t{}\t{}\t{}\t{}", t.name, kind, pats, hex(t.haystack.as_bytes()), mats);
                n += 1;
            }
        }
    }
    (n, bad)
}

fn dump_hashes(out: &mut String) {
    let rs = ahash::RandomState::with_seeds(0, 0, 0, 0);
    let mut w = |name: &str, kind: &str, input: &[u8]| {
        let (a, f) = match kind {
            "u64" => {
                let v = u64::from_le_bytes(input.try_into().unwrap());
                let mut h = rs.build_hasher(); h.write_u64(v);
                let mut g = rustc_hash::FxHasher::default(); g.write_u64(v);
                (h.finish(), g.finish())
            }
            "bytes" => {
                let mut h = rs.build_hasher(); h.write(input);
                let mut g = rustc_hash::FxHasher::default(); g.write(input);
                (h.finish(), g.finish())
            }
            // str::hash == write(bytes) + write_u8(0xff)
            "str" => {
                let mut h = rs.build_hasher(); h.write(input); h.write_u8(0xff);
                let mut g = rustc_hash::FxHasher::default(); g.write(input); g.write_u8(0xff);
                (h.finish(), g.finish())
            }
            _ => unreachable!(),
        };
        let _ = writeln!(out, "ahash\t{}\t{}\t{:016x}", kind, hex(input), a);
        let _ = writeln!(out, "fxhash\t{}\t{}\t{:016x}", kind, hex(input), f);
    };
    for v in [0u64, 1, 2, 0xff, 0xffff, 0xffff_ffff, 0x1_0000_0000,
              0xdead_beef_cafe_babe, u64::MAX, 6364136223846793005] {
        w("x", "u64", &v.to_le_bytes());
    }
    let cases: Vec<Vec<u8>> = vec![
        b"".to_vec(), b"a".to_vec(), b"ab".to_vec(), b"abc".to_vec(),
        b"abcd".to_vec(), b"abcde".to_vec(), b"abcdefg".to_vec(),
        b"abcdefgh".to_vec(), b"abcdefghi".to_vec(),
        b"the quick brown fox".to_vec(),
        b"the quick brown fox jumps over the lazy dog".to_vec(),
        b"terraphim".to_vec(), b"llm backend".to_vec(), b"speculative decoding".to_vec(),
        vec![0, 0, 0], vec![0, 0, 1], vec![0xff, 0xfe, 0xfd, 0xfc],
        (0..15u8).collect(), (0..16u8).collect(), (0..17u8).collect(),
        (0..31u8).collect(), (0..32u8).collect(), (0..33u8).collect(),
        (0..64u8).collect(), (0..127u8).collect(),
        (0u8..=254).cycle().take(4096).collect(),
    ];
    for c in &cases { w("x", "bytes", c); w("x", "str", c); }
}

// Deterministic LCG (same constants as ahash's MULTIPLE family, Knuth 64).
struct Lcg(u64);
impl Lcg {
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        self.0 >> 11
    }
}

fn emit_op(out: &mut String, seq: &str, op: &str, a: &str, b: &str, res: &str) {
    let _ = writeln!(out, "{}\t{}\t{}\t{}\t{}", seq, op, a, b, res);
}

fn btree_series_i64(out: &mut String, seq: &str, ops: &mut dyn FnMut(&mut dyn FnMut(&str, u64, u64)),
                    b: &mut BTreeMap<u64, u64>) {
    ops(&mut |op, x, y| {
        match op {
            "i" => {
                let r1 = b.insert(x, y).is_none();
                emit_op(out, seq, "i", &format!("{:016x}", x), &format!("{:016x}", y), if r1 { "1" } else { "0" });
            }
            "r" => {
                let r1 = b.remove(&x).is_some();
                emit_op(out, seq, "r", &format!("{:016x}", x), "", if r1 { "1" } else { "0" });
            }
            "g" => {
                let r1 = b.get(&x).copied();
                emit_op(out, seq, "g", &format!("{:016x}", x), "",
                        &r1.map(|v| format!("{:016x}", v)).unwrap_or_else(|| "-".into()));
            }
            "f" | "l" => {
                let r1 = if op == "f" { b.iter().next() } else { b.iter().next_back() };
                let m = |(k, v): (&u64, &u64)| format!("{:016x}={:016x}", k, v);
                emit_op(out, seq, op, "", "", &r1.map(m).unwrap_or_else(|| "-".into()));
            }
            "R" => {
                let collect = |it: Vec<(&u64, &u64)>| it.iter().map(|(k, v)| format!("{:016x}={:016x}", k, v)).collect::<Vec<_>>().join(";");
                let r1: Vec<_> = b.range(x..y).collect();
                emit_op(out, seq, "R", &format!("{:016x}", x), &format!("{:016x}", y), &collect(r1));
            }
            "c" => {
                emit_op(out, seq, "c", "", "", &b.len().to_string());
            }
            _ => unreachable!(),
        }
    });
}

fn dump_btree(out: &mut String) {
    // seq asc: ascending inserts + tail removes + probes
    {
        let mut b = BTreeMap::new();
        btree_series_i64(out, "asc", &mut |emit| {
            for i in 0..600u64 { emit("i", i, i * 7); }
            emit("c", 0, 0); emit("f", 0, 0); emit("l", 0, 0);
            for i in (0..600u64).step_by(3) { emit("r", i, 0); }
            emit("c", 0, 0); emit("f", 0, 0); emit("l", 0, 0);
            emit("R", 100, 200); emit("R", 0, 600); emit("R", 590, 700);
            for i in (1..600u64).step_by(17) { emit("g", i, 0); emit("g", i + 10_000, 0); }
        }, &mut b);
    }
    // seq rnd: LCG-mixed inserts/removes/gets over a wide space
    {
        let mut b = BTreeMap::new();
        btree_series_i64(out, "rnd", &mut |emit| {
            let mut g = Lcg(0x9e3779b97f4a7c15);
            for _ in 0..1500 { emit("i", g.next() % 5000, g.next()); }
            emit("c", 0, 0);
            for _ in 0..700 { emit("r", g.next() % 5000, 0); }
            emit("c", 0, 0); emit("f", 0, 0); emit("l", 0, 0);
            for _ in 0..400 { emit("g", g.next() % 5000, 0); }
            for _ in 0..40 { let a = g.next() % 5000; emit("R", a, a + g.next() % 300); }
        }, &mut b);
    }
    // seq dense: few distinct keys, heavy overwrite/remove churn
    {
        let mut b = BTreeMap::new();
        btree_series_i64(out, "dense", &mut |emit| {
            let mut g = Lcg(42);
            for _ in 0..2000 {
                let k = g.next() % 40;
                if g.next() % 4 == 0 { emit("r", k, 0) } else { emit("i", k, g.next()) }
                if g.next() % 7 == 0 { emit("g", g.next() % 40, 0); }
            }
            emit("c", 0, 0); emit("f", 0, 0); emit("l", 0, 0); emit("R", 0, 40);
        }, &mut b);
    }
    // seq str: string keys, lexicographic order check
    {
        let mut b = BTreeMap::new();
        let words = ["terraphim","rust","wasm","agent","haystack","thesaurus","automata",
                     "bbtree","ahash","fxhash","goose","flashmap","knowledge","graph",
                     "search","memory","learn","session","context","kernel"];
        let mut emit = |out: &mut String, op: &str, k: &str| {
            match op {
                "i" => {
                    let v = k.len() as u64;
                    let r1 = b.insert(k.to_string(), v).is_none();
                    emit_op(out, "str", "i", &hex(k.as_bytes()), "", if r1 { "1" } else { "0" });
                }
                "g" => {
                    let r1 = b.get(k).copied();
                    emit_op(out, "str", "g", &hex(k.as_bytes()), "",
                            &r1.map(|v| v.to_string()).unwrap_or_else(|| "-".into()));
                }
                "r" => {
                    let r1 = b.remove(k).is_some();
                    emit_op(out, "str", "r", &hex(k.as_bytes()), "", if r1 { "1" } else { "0" });
                }
                _ => unreachable!(),
            }
        };
        let mut g = Lcg(7);
        for _ in 0..60 {
            let mut w = words[(g.next() as usize) % words.len()].to_string();
            w.push_str(&format!(".{}", g.next() % 100));
            emit(out, "i", &w);
        }
        for w in &words { emit(out, "g", w); }
        for w in &words[..8] { emit(out, "r", w); }
        // final ordered dump
        let dump = |m: &BTreeMap<String, u64>| m.iter().map(|(k, v)| format!("{}={}", hex(k.as_bytes()), v)).collect::<Vec<_>>().join(";");
        emit_op(out, "str", "d", "", "", &dump(&b));
    }
}

// Randomized crate-derived vectors: same TSV shapes as the fixed
// corpora, expected values computed by the real crates.
fn dump_fuzz(dir: &str) {
    let rs = ahash::RandomState::with_seeds(0, 0, 0, 0);
    let mut g = Lcg(0x9e3779b97f4a7c15);

    // fuzz_hash.tsv — 2000 random byte inputs (incl. 0..40 edge lengths)
    let mut hv = String::new();
    for i in 0..2000usize {
        let n = if i < 80 { i / 2 } else { (g.next() % 200) as usize };
        let inp: Vec<u8> = (0..n).map(|_| (g.next() % 256) as u8).collect();
        for kind in ["bytes", "str"] {
            let (a, f) = if kind == "bytes" {
                let mut h = rs.build_hasher(); h.write(&inp);
                let mut x = rustc_hash::FxHasher::default(); x.write(&inp);
                (h.finish(), x.finish())
            } else {
                let mut h = rs.build_hasher(); h.write(&inp); h.write_u8(0xff);
                let mut x = rustc_hash::FxHasher::default(); x.write(&inp); x.write_u8(0xff);
                (h.finish(), x.finish())
            };
            let _ = writeln!(hv, "ahash\t{}\t{}\t{:016x}", kind, hex(&inp), a);
            let _ = writeln!(hv, "fxhash\t{}\t{}\t{:016x}", kind, hex(&inp), f);
        }
    }
    std::fs::write(format!("{}/fuzz_hash.tsv", dir), hv).unwrap();

    // fuzz_btree.tsv — 10 random op sequences through BTreeMap
    let mut bt = String::new();
    for e in 0..10 {
        let span = 1 + g.next() % 5000;
        let mut b = BTreeMap::new();
        btree_series_i64(&mut bt, &format!("fuzz{}", e), &mut |emit| {
            for i in 0..2000 {
                let k = g.next() % span;
                match g.next() % 10 {
                    0..=5 => emit("i", k, g.next()),
                    6 | 7 => emit("g", k, 0),
                    8 => emit("r", k, 0),
                    _ => emit("c", 0, 0),
                }
                let _ = i;
            }
        }, &mut b);
    }
    std::fs::write(format!("{}/fuzz_btree.tsv", dir), bt).unwrap();

    // fuzz_ac.tsv — 50 random pattern sets + haystacks, overlapping hits
    let mut ac = String::new();
    for e in 0..50 {
        let np = 1 + (g.next() % 30) as usize;
        let pats: Vec<Vec<u8>> = (0..np).map(|_| {
            let n = 1 + (g.next() % 10) as usize;
            (0..n).map(|_| b'a' + (g.next() % 26) as u8).collect()
        }).collect();
        let mut hay: Vec<u8> = Vec::new();
        let tl = 1 + (g.next() % 400) as usize;
        for _ in 0..tl {
            if g.next() % 3 == 0 {
                hay.extend_from_slice(&pats[(g.next() % np as u64) as usize]);
            } else { hay.push(b'a' + (g.next() % 26) as u8); }
        }
        let m = AhoCorasick::builder()
            .match_kind(MatchKind::Standard).build(&pats).unwrap();
        let mats: Vec<String> = m.find_overlapping_iter(&hay)
            .map(|h| format!("{},{},{}", h.pattern().as_usize(), h.start(), h.end()))
            .collect();
        let pats_hex = pats.iter().map(|p| hex(p)).collect::<Vec<_>>().join(",");
        let _ = writeln!(ac, "fuzz{}\toverlap\t{}\t{}\t{}", e, pats_hex, hex(&hay), mats.join(";"));
    }
    std::fs::write(format!("{}/fuzz_ac.tsv", dir), ac).unwrap();

    // regex crate corpus: real haystack/pattern strings mined from the
    // crate's own testdata (testdata/regex_corpus.txt). Hash inputs +
    // AC cases from real regex-corpus text.
    if let Ok(corpus) = std::fs::read_to_string(format!("{}/regex_corpus.txt", dir)) {
        let lines: Vec<&str> = corpus.lines().filter(|l| !l.is_empty()).collect();
        let mut ch = String::new();
        for l in &lines {
            let b = l.as_bytes();
            let mut h = rs.build_hasher(); h.write(b);
            let mut x = rustc_hash::FxHasher::default(); x.write(b);
            let _ = writeln!(ch, "ahash\tbytes\t{}\t{:016x}", hex(b), h.finish());
            let _ = writeln!(ch, "fxhash\tbytes\t{}\t{:016x}", hex(b), x.finish());
        }
        std::fs::write(format!("{}/fuzz_hash_regex.tsv", dir), ch).unwrap();

        // AC over the corpus strings: pattern set = corpus words,
        // haystack = concatenation + shuffled slices
        let mut ac2 = String::new();
        let pats: Vec<Vec<u8>> = lines.iter().filter(|l| l.len() >= 3)
            .map(|l| l.as_bytes().to_vec()).collect();
        if pats.len() >= 4 {
            let sel: Vec<&Vec<u8>> = pats.iter().take(40).collect();
            let mut hay: Vec<u8> = Vec::new();
            for _ in 0..200 { hay.extend_from_slice(&sel[(g.next() as usize) % sel.len()]); }
            let m = AhoCorasick::builder()
                .match_kind(MatchKind::Standard).build(&sel).unwrap();
            let mats: Vec<String> = m.find_overlapping_iter(&hay)
                .map(|h| format!("{},{},{}", h.pattern().as_usize(), h.start(), h.end()))
                .collect();
            let _ = writeln!(ac2, "regex0\toverlap\t{}\t{}\t{}",
                sel.iter().map(|p| hex(p)).collect::<Vec<_>>().join(","),
                hex(&hay), mats.join(";"));
        }
        std::fs::write(format!("{}/fuzz_ac_regex.tsv", dir), ac2).unwrap();
        eprintln!("regex corpus vectors written");
    }
    eprintln!("fuzz vectors written");
}

fn main() {
    let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../testdata");
    std::fs::create_dir_all(dir).unwrap();

    let mut ac = String::new();
    let (n, bad) = dump_ac(&mut ac);
    std::fs::write(format!("{}/ac_cases.tsv", dir), ac).unwrap();
    eprintln!("ac_cases.tsv: {} cases, {} crate-mismatches", n, bad);
    assert_eq!(bad, 0, "crate disagreed with its own test tables");

    let mut hv = String::new();
    dump_hashes(&mut hv);
    std::fs::write(format!("{}/hash_vectors.tsv", dir), hv).unwrap();
    eprintln!("hash_vectors.tsv written");

    let mut bt = String::new();
    dump_btree(&mut bt);
    std::fs::write(format!("{}/btree_ops.tsv", dir), bt).unwrap();
    eprintln!("btree_ops.tsv written");

    if std::env::args().nth(1).as_deref() == Some("fuzz") {
        dump_fuzz(dir);
    }
}
