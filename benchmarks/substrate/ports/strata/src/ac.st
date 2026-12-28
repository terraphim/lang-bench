// Aho-Corasick with overlapping matches over a byte-class DFA, ported
// from bench/v/ac.v (case-sensitive build and the overlapping scan, the
// only paths workload.v reaches).

/// One match: pattern id, start and end byte offsets.
type AcHit = { pat: Int, start: Int, end: Int }

/// The DFA. Each transition holds the destination row offset in its low
/// 32 bits and the destination's output descriptor in the high 32 bits.
/// Descriptor d covers outputs span_start[d] .. span_end[d].
type Ac = {
  classes: List[Int],
  transitions: List[U64],
  span_start: List[Int],
  span_end: List[Int],
  out_pat: List[Int],
  out_len: List[Int],
  empty: List[Int],
  max_length: Int,
}

fn ac_none() -> U64 { u64_of(4294967295, 4294967295) }

fn new_ac(patterns: List[List[U8]]) -> Ac {
  // Every byte used by a trie edge has a distinct transition column.
  // Bytes absent from the trie all transition to the root.
  mut alphabet: List[Int] = [0 for _ in 0..256]
  mut class_count := 1
  for pattern in patterns {
    for value in pattern {
      v := value.to_int()
      if alphabet[v] == 0 {
        alphabet[v] = class_count
        class_count += 1
      }
    }
  }
  classes := alphabet

  none := ac_none()
  mut transitions: List[U64] = []
  mut c0 := 0
  while c0 < class_count {
    mut transitions.push(none)
    c0 += 1
  }
  mut outputs: List[List[Int]] = [[]]
  mut lengths: List[Int] = []
  mut empty: List[Int] = []
  mut max_length := 0
  mut id := 0
  for pattern in patterns {
    mut lengths.push(len(pattern))
    if len(pattern) == 0 {
      mut empty.push(id)
    } else {
      if len(pattern) > max_length {
        max_length = len(pattern)
      }
      mut row := 0
      for value in pattern {
        index := row + classes[value.to_int()]
        if transitions[index] == none {
          transitions[index] = len(transitions).wrap_u64()
          mut c := 0
          while c < class_count {
            mut transitions.push(none)
            c += 1
          }
          mut outputs.push([])
        }
        row = transitions[index].to_int()
      }
      state := row / class_count
      outputs[state] = outputs[state] + [id]
    }
    id += 1
  }

  // Breadth-first completion makes each fallback row ready before any
  // state that uses it. A transition stores the destination row offset.
  mut failure: List[Int] = [0 for _ in 0..len(outputs)]
  mut queue: List[Int] = []
  mut c1 := 0
  while c1 < class_count {
    if transitions[c1] == none {
      transitions[c1] = u64_of(0, 0)
    } else {
      mut queue.push(transitions[c1].to_int())
    }
    c1 += 1
  }
  mut head := 0
  while head < len(queue) {
    row := queue[head]
    state := row / class_count
    fallback_row := failure[state]
    inherited := outputs[fallback_row / class_count]
    outputs[state] = outputs[state] + inherited
    mut c := 0
    while c < class_count {
      child := transitions[row + c]
      fallback := transitions[fallback_row + c]
      if child == none {
        transitions[row + c] = fallback
      } else {
        failure[child.to_int() / class_count] = fallback.to_int()
        mut queue.push(child.to_int())
      }
      c += 1
    }
    head += 1
  }

  // Encode both the next row offset and its output descriptor in each
  // transition. Non-matching destinations use descriptor zero.
  mut span_start: List[Int] = [0]
  mut span_end: List[Int] = [0]
  mut descriptors: List[Int] = [0 for _ in 0..len(outputs)]
  mut out_pat: List[Int] = []
  mut out_len: List[Int] = []
  mut st := 0
  for own in outputs {
    if len(own) > 0 {
      start := len(out_pat)
      for pat in own {
        mut out_pat.push(pat)
        mut out_len.push(lengths[pat])
      }
      descriptors[st] = len(span_start)
      mut span_start.push(start)
      mut span_end.push(len(out_pat))
    }
    st += 1
  }
  if len(transitions) - 1 > 4294967295 || len(span_start) - 1 > 4294967295 {
    panic("Aho-Corasick machine exceeds the packed transition range")
  }
  mut i := 0
  while i < len(transitions) {
    destination := transitions[i]
    descriptor := descriptors[destination.to_int() / class_count]
    transitions[i] = destination | (descriptor.wrap_u64() << 32)
    i += 1
  }
  Ac { classes, transitions, span_start, span_end, out_pat, out_len, empty, max_length }
}

/// Overlapping scan: appends every match to hits.
fn ac_scan_overlap(ac: Ac, text: Packed[U8], mut hits: List[AcHit]) {
  let low: U64 = 4294967295
  mut row := 0
  if len(ac.empty) == 0 {
    mut i := 0
    while i < len(text) {
      destination := ac.transitions[row + ac.classes[text[i].to_int()]]
      row = (destination & low).to_int()
      descriptor := (destination >> 32).to_int()
      if descriptor != 0 {
        end := i + 1
        mut index := ac.span_start[descriptor]
        e := ac.span_end[descriptor]
        while index < e {
          mut hits.push(AcHit { pat: ac.out_pat[index], start: end - ac.out_len[index], end })
          index += 1
        }
      }
      i += 1
    }
    return
  }
  for pat in ac.empty {
    mut hits.push(AcHit { pat, start: 0, end: 0 })
  }
  mut i := 0
  while i < len(text)
    invariant row >= 0 {
    destination := ac.transitions[row + ac.classes[text[i].to_int()]]
    row = (destination & low).to_int()
    descriptor := (destination >> 32).to_int()
    end := i + 1
    mut index := ac.span_start[descriptor]
    e := ac.span_end[descriptor]
    while index < e {
      mut hits.push(AcHit { pat: ac.out_pat[index], start: end - ac.out_len[index], end })
      index += 1
    }
    for pat in ac.empty {
      mut hits.push(AcHit { pat, start: end, end })
    }
    i += 1
  }
}
