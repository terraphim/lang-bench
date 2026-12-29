//! Byte-class Aho-Corasick DFA with failure links and overlapping matches.

pub const AC_NONE: usize = usize::MAX;
const AC_MAX_U32: u64 = 0xffff_ffff;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AcHit {
    pub pat: usize,
    pub start: usize,
    pub stop: usize,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum MatchKind {
    Standard,
    LeftmostFirst,
    LeftmostLongest,
    Overlapping,
}

/// Transition entries pack a destination row and an output descriptor.
pub struct Ac {
    classes: Vec<usize>,
    trans: Vec<u64>,
    root_descriptor: usize,
    span_start: Vec<usize>,
    span_end: Vec<usize>,
    out_pat: Vec<usize>,
    out_len: Vec<usize>,
}

/// Builds an automaton from `pats[off[i]..off[i + 1]]`.
pub fn new_ac(pats: &[u8], off: &[usize]) -> Ac {
    let npat = off.len() - 1;
    let mut alphabet = vec![0usize; 256];
    let mut class_count = 1usize;
    for &byte in pats {
        let value = byte as usize;
        if alphabet[value] == 0 {
            alphabet[value] = class_count;
            class_count += 1;
        }
    }
    let classes = alphabet;
    let mut trans = vec![u64::MAX; class_count];
    let mut own_head = vec![AC_NONE];
    let mut own_tail = vec![AC_NONE];
    let mut own_next = vec![AC_NONE; npat];

    for id in 0..npat {
        let mut row = 0usize;
        for j in off[id]..off[id + 1] {
            let index = row + classes[pats[j] as usize];
            if trans[index] == u64::MAX {
                trans[index] = trans.len() as u64;
                for _ in 0..class_count {
                    trans.push(u64::MAX);
                }
                own_head.push(AC_NONE);
                own_tail.push(AC_NONE);
            }
            row = trans[index] as usize;
        }
        let state = row / class_count;
        if own_head[state] == AC_NONE {
            own_head[state] = id;
        } else {
            own_next[own_tail[state]] = id;
        }
        own_tail[state] = id;
    }

    let nstates = own_head.len();
    let mut failure = vec![0usize; nstates];
    let mut out_start = vec![0usize; nstates];
    let mut out_count = vec![0usize; nstates];
    let mut out_buf = Vec::new();
    let mut queue = Vec::with_capacity(nstates);

    // The root's own outputs are empty patterns. Every other state inherits them.
    let mut p = own_head[0];
    while p != AC_NONE {
        out_buf.push(p);
        p = own_next[p];
    }
    out_count[0] = out_buf.len();

    for c in 0..class_count {
        if trans[c] == u64::MAX {
            trans[c] = 0;
        } else {
            queue.push(trans[c] as usize);
        }
    }
    let mut head = 0usize;
    while head < queue.len() {
        let row = queue[head];
        head += 1;
        let state = row / class_count;
        let fallback_row = failure[state];
        let fstate = fallback_row / class_count;
        out_start[state] = out_buf.len();
        let mut p = own_head[state];
        while p != AC_NONE {
            out_buf.push(p);
            p = own_next[p];
        }
        let fs = out_start[fstate];
        for k in 0..out_count[fstate] {
            out_buf.push(out_buf[fs + k]);
        }
        out_count[state] = out_buf.len() - out_start[state];
        for c in 0..class_count {
            let child = trans[row + c];
            let fallback = trans[fallback_row + c];
            if child == u64::MAX {
                trans[row + c] = fallback;
            } else {
                failure[(child as usize) / class_count] = fallback as usize;
                queue.push(child as usize);
            }
        }
    }

    let mut span_start = vec![0usize];
    let mut span_end = vec![0usize];
    let mut descriptors = vec![0usize; nstates];
    let mut out_pat = Vec::new();
    let mut out_len = Vec::new();
    for state in 0..nstates {
        if out_count[state] != 0 {
            let start = out_pat.len();
            for k in 0..out_count[state] {
                let pat = out_buf[out_start[state] + k];
                out_pat.push(pat);
                out_len.push(off[pat + 1] - off[pat]);
            }
            descriptors[state] = span_start.len();
            span_start.push(start);
            span_end.push(out_pat.len());
        }
    }
    let root_descriptor = descriptors[0];
    for entry in &mut trans {
        let destination = *entry;
        *entry = destination | ((descriptors[(destination as usize) / class_count] as u64) << 32);
    }
    Ac {
        classes,
        trans,
        root_descriptor,
        span_start,
        span_end,
        out_pat,
        out_len,
    }
}

impl Ac {
    fn emit(&self, descriptor: usize, end: usize, hits: &mut Vec<AcHit>) {
        if descriptor == 0 {
            return;
        }
        for index in self.span_start[descriptor]..self.span_end[descriptor] {
            hits.push(AcHit {
                pat: self.out_pat[index],
                start: end - self.out_len[index],
                stop: end,
            });
        }
    }

    /// Appends every overlapping match in increasing end position.
    pub fn scan_overlap(&self, text: &[u8], hits: &mut Vec<AcHit>) {
        self.emit(self.root_descriptor, 0, hits);
        let mut row = 0usize;
        for (i, &byte) in text.iter().enumerate() {
            let destination = self.trans[row + self.classes[byte as usize]];
            row = (destination & AC_MAX_U32) as usize;
            self.emit((destination >> 32) as usize, i + 1, hits);
        }
    }

    /// Replays the crate's standard, leftmost and overlapping iteration modes.
    pub fn find_matches(
        &self,
        text: &[u8],
        kind: MatchKind,
        anchored: bool,
        output: &mut Vec<AcHit>,
    ) {
        let mut all = Vec::new();
        self.scan_overlap(text, &mut all);
        if kind == MatchKind::Overlapping {
            output.extend(all);
            return;
        }

        let mut cursor = 0usize;
        let mut skip_empty_at_cursor = false;
        while cursor <= text.len() {
            let mut best: Option<AcHit> = None;
            for &candidate in &all {
                if candidate.start < cursor
                    || (anchored && candidate.start != cursor)
                    || (skip_empty_at_cursor && candidate.start == cursor && candidate.stop == cursor)
                {
                    continue;
                }
                best = match best {
                    None => Some(candidate),
                    Some(current) => Some(match kind {
                        MatchKind::Standard => {
                            if candidate.stop < current.stop {
                                candidate
                            } else {
                                current
                            }
                        }
                        MatchKind::LeftmostFirst => {
                            if candidate.start < current.start
                                || (candidate.start == current.start && candidate.pat < current.pat)
                            {
                                candidate
                            } else {
                                current
                            }
                        }
                        MatchKind::LeftmostLongest => {
                            let candidate_len = candidate.stop - candidate.start;
                            let current_len = current.stop - current.start;
                            if candidate.start < current.start
                                || (candidate.start == current.start
                                    && (candidate_len > current_len
                                        || (candidate_len == current_len && candidate.pat < current.pat)))
                            {
                                candidate
                            } else {
                                current
                            }
                        }
                        MatchKind::Overlapping => unreachable!(),
                    }),
                };
            }
            let Some(hit) = best else {
                break;
            };
            output.push(hit);
            if hit.start == hit.stop {
                cursor = hit.stop + 1;
                skip_empty_at_cursor = false;
            } else {
                cursor = hit.stop;
                skip_empty_at_cursor = true;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn automaton(patterns: &[&[u8]]) -> (Vec<u8>, Vec<usize>, Ac) {
        let mut bytes = Vec::new();
        let mut offsets = vec![0];
        for pattern in patterns {
            bytes.extend_from_slice(pattern);
            offsets.push(bytes.len());
        }
        let ac = new_ac(&bytes, &offsets);
        (bytes, offsets, ac)
    }

    #[test]
    fn overlapping_scan_finds_suffix_overlaps() {
        let (_bytes, _offsets, ac) = automaton(&[b"aab", b"ab", b"b"]);
        let mut hits = Vec::new();
        ac.scan_overlap(b"aab", &mut hits);
        assert_eq!(hits, vec![
            AcHit { pat: 0, start: 0, stop: 3 },
            AcHit { pat: 1, start: 1, stop: 3 },
            AcHit { pat: 2, start: 2, stop: 3 },
        ]);
    }

    #[test]
    fn empty_patterns_match_at_every_position() {
        let (_bytes, _offsets, ac) = automaton(&[b""]);
        let mut hits = Vec::new();
        ac.scan_overlap(b"a", &mut hits);
        assert_eq!(hits, vec![
            AcHit { pat: 0, start: 0, stop: 0 },
            AcHit { pat: 0, start: 1, stop: 1 },
        ]);
    }

    #[test]
    fn leftmost_skips_empty_match_at_previous_end() {
        let (_bytes, _offsets, ac) = automaton(&[b"a", b""]);
        let mut hits = Vec::new();
        ac.find_matches(b"ab", MatchKind::LeftmostFirst, false, &mut hits);
        assert_eq!(hits, vec![
            AcHit { pat: 0, start: 0, stop: 1 },
            AcHit { pat: 1, start: 2, stop: 2 },
        ]);
    }

    #[test]
    fn leftmost_longest_and_standard_differ() {
        let (_bytes, _offsets, ac) = automaton(&[b"abcd", b"bc"]);
        let mut standard = Vec::new();
        let mut longest = Vec::new();
        ac.find_matches(b"abcd", MatchKind::Standard, false, &mut standard);
        ac.find_matches(b"abcd", MatchKind::LeftmostLongest, false, &mut longest);
        assert_eq!(standard[0].pat, 1);
        assert_eq!(longest[0].pat, 0);
    }
}
