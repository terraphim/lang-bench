module main

struct AcHit {
	pat   int
	start int
	end   int
}

struct AcOutput {
	pat    int
	length int
}

struct AcSpan {
	start int
	end   int
}

struct Ac {
	classes     []int
	transitions []u64
	spans       []AcSpan
	outputs     []AcOutput
	empty       []int
	max_length  int
}

fn ac_fold(value u8, insensitive bool) int {
	if insensitive && value >= `A` && value <= `Z` {
		return int(value) + 32
	}
	return int(value)
}

fn new_ac(patterns [][]u8, insensitive bool) Ac {
	// Every byte used by a trie edge has a distinct transition column.
	// Bytes absent from the trie all transition to the root.
	mut alphabet := []int{len: 256}
	mut class_count := 1
	for pattern in patterns {
		for value in pattern {
			folded := ac_fold(value, insensitive)
			if alphabet[folded] == 0 {
				alphabet[folded] = class_count
				class_count++
			}
		}
	}
	mut classes := []int{len: 256}
	for i in 0 .. 256 {
		classes[i] = alphabet[ac_fold(u8(i), insensitive)]
	}

	empty_row := []u64{len: class_count, init: u64(-1)}
	mut transitions := empty_row.clone()
	mut outputs := [][]int{len: 1}
	mut lengths := []int{len: patterns.len}
	mut empty := []int{}
	mut max_length := 0
	for id, pattern in patterns {
		lengths[id] = pattern.len
		if pattern.len == 0 {
			empty << id
			continue
		}
		if pattern.len > max_length {
			max_length = pattern.len
		}
		mut row := 0
		for value in pattern {
			index := row + classes[value]
			if transitions[index] == u64(-1) {
				transitions[index] = u64(transitions.len)
				transitions << empty_row
				outputs << []int{}
			}
			row = int(transitions[index])
		}
		outputs[row / class_count] << id
	}

	// Breadth-first completion makes each fallback row ready before any
	// state that uses it. A transition stores the destination row offset.
	mut failure := []int{len: outputs.len}
	mut queue := []int{cap: outputs.len}
	for c in 0 .. class_count {
		if transitions[c] == u64(-1) {
			transitions[c] = 0
		} else {
			queue << int(transitions[c])
		}
	}
	for head := 0; head < queue.len; head++ {
		row := queue[head]
		state := row / class_count
		fallback_row := failure[state]
		inherited := outputs[fallback_row / class_count].clone()
		outputs[state] << inherited
		for c in 0 .. class_count {
			child := transitions[row + c]
			fallback := transitions[fallback_row + c]
			if child == u64(-1) {
				transitions[row + c] = fallback
			} else {
				failure[int(child) / class_count] = int(fallback)
				queue << int(child)
			}
		}
	}
	// Encode both the next row offset and its output descriptor in each
	// transition. Non-matching destinations use descriptor zero.
	mut spans := []AcSpan{len: 1}
	mut descriptors := []int{len: outputs.len}
	mut flattened := []AcOutput{}
	for state, own_outputs in outputs {
		if own_outputs.len == 0 {
			continue
		}
		start := flattened.len
		for pat in own_outputs {
			flattened << AcOutput{pat, lengths[pat]}
		}
		descriptors[state] = spans.len
		spans << AcSpan{start, flattened.len}
	}
	if u64(transitions.len - 1) > u64(max_u32) || u64(spans.len - 1) > u64(max_u32) {
		panic('Aho-Corasick machine exceeds the packed transition range')
	}
	for i, destination in transitions {
		descriptor := descriptors[int(destination) / class_count]
		transitions[i] = destination | (u64(descriptor) << 32)
	}
	return Ac{classes, transitions, spans, flattened, empty, max_length}
}

fn (ac &Ac) scan(text []u8, kind string) []AcHit {
	mut hits := []AcHit{}
	ac.scan_into(text, kind, mut hits)
	return hits
}

fn (ac &Ac) scan_into(text []u8, kind string, mut hits []AcHit) {
	match kind {
		'overlap', 'ci', 'ci_ov' { ac.scan_overlap(text, mut hits) }
		'std', 'ci_no' { ac.scan_standard(text, mut hits) }
		'lmf', 'lml' { ac.scan_leftmost(text, kind == 'lmf', mut hits) }
		else { panic('unsupported Aho-Corasick scan kind: ${kind}') }
	}
}

// The builder emits only valid row offsets, descriptors and output spans.
// Each byte indexes the full 256-entry class table.
@[direct_array_access]
fn (ac &Ac) scan_overlap(text []u8, mut hits []AcHit) {
	classes := ac.classes
	transitions := ac.transitions
	spans := ac.spans
	outputs := ac.outputs
	empty := ac.empty
	mut row := 0
	if empty.len == 0 {
		for i, value in text {
			destination := transitions[row + classes[value]]
			row = int(u32(destination))
			descriptor := int(destination >> 32)
			if descriptor != 0 {
				span := spans[descriptor]
				end := i + 1
				for index in span.start .. span.end {
					output := outputs[index]
					hits << AcHit{output.pat, end - output.length, end}
				}
			}
		}
		return
	}
	for pat in empty {
		hits << AcHit{pat, 0, 0}
	}
	for i, value in text {
		destination := transitions[row + classes[value]]
		row = int(u32(destination))
		span := spans[destination >> 32]
		end := i + 1
		for index in span.start .. span.end {
			output := outputs[index]
			hits << AcHit{output.pat, end - output.length, end}
		}
		for pat in empty {
			hits << AcHit{pat, end, end}
		}
	}
}

fn (ac &Ac) scan_standard(text []u8, mut hits []AcHit) {
	if ac.empty.len > 0 {
		for end in 0 .. text.len + 1 {
			hits << AcHit{ac.empty[0], end, end}
		}
		return
	}
	mut row := 0
	mut floor := 0
	for i, value in text {
		destination := ac.transitions[row + ac.classes[value]]
		row = int(u32(destination))
		span := ac.spans[destination >> 32]
		end := i + 1
		for index in span.start .. span.end {
			output := ac.outputs[index]
			start := end - output.length
			if start >= floor {
				hits << AcHit{output.pat, start, end}
				floor = end
				break
			}
		}
	}
}

fn (ac &Ac) scan_leftmost(text []u8, first bool, mut hits []AcHit) {
	// A candidate only commits when the longest pattern can no longer
	// displace it. Keep pending candidates ordered and non-overlapping.
	mut candidates := []AcHit{}
	if ac.empty.len > 0 {
		candidates << AcHit{ac.empty[0], 0, 0}
	}
	mut head := 0
	mut row := 0
	mut floor := 0
	mut previous_empty := false
	for i, value in text {
		destination := ac.transitions[row + ac.classes[value]]
		row = int(u32(destination))
		end := i + 1
		if end > floor && ac.empty.len > 0 {
			add_ac_candidate(mut candidates, head, AcHit{ac.empty[0], end, end}, first)
		}
		span := ac.spans[destination >> 32]
		for index in span.start .. span.end {
			output := ac.outputs[index]
			start := end - output.length
			if start > floor || (start == floor && !previous_empty) {
				add_ac_candidate(mut candidates, head, AcHit{output.pat, start, end}, first)
			}
		}
		for head < candidates.len && end + 1 - ac.max_length > candidates[head].start {
			hit := candidates[head]
			hits << hit
			floor = hit.end
			previous_empty = hit.start == hit.end
			head++
			for head < candidates.len && candidates[head].start <= floor {
				pending := candidates[head]
				if pending.start == floor && pending.end > pending.start && !previous_empty {
					break
				}
				head++
			}
		}
		if head >= 64 {
			candidates.delete_many(0, head)
			head = 0
		}
	}
	hits << candidates[head..]
}

fn add_ac_candidate(mut candidates []AcHit, head int, hit AcHit, first bool) {
	mut candidate := hit
	for index := head; index < candidates.len; index++ {
		pending := candidates[index]
		if candidate.start < pending.start && candidate.end <= pending.start {
			candidates[index] = candidate
			candidate = pending
			continue
		}
		better := if first { candidate.pat < pending.pat } else { candidate.end > pending.end }
		if candidate.start < pending.start || (candidate.start == pending.start && better) {
			candidates[index] = candidate
			mut next := index + 1
			for next < candidates.len && candidates[next].start < candidate.end {
				next++
			}
			candidates.delete_many(index + 1, next - index - 1)
			return
		}
		if candidate.start < pending.end
			|| (candidate.start == pending.start && candidate.end == pending.end) {
			return
		}
	}
	candidates << candidate
}
