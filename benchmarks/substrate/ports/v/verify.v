module main

import encoding.binary
import encoding.hex
import os
import strconv

fn verify() ! {
	for file in ['hash_vectors.tsv', 'fuzz_hash.tsv', 'fuzz_hash_regex.tsv'] {
		verify_hash_file(file)!
	}
	verify_hash_batch_lengths()!
	for file in ['ac_cases.tsv', 'fuzz_ac.tsv', 'fuzz_ac_regex.tsv'] {
		verify_ac_file(file)!
	}
	for file in ['btree_ops.tsv', 'fuzz_btree.tsv', 'fuzz_btree_nodel.tsv', 'fuzz_btree_py.tsv'] {
		verify_tree_file(file)!
	}
	verify_tree_depth()!
}

fn load_fixture(file string) ![]string {
	lines := os.read_lines('testdata/${file}')!
	if lines.len == 0 {
		return error('${file}: empty fixture')
	}
	return lines
}

fn fixture_fields(line string, file string, index int, n int) ![]string {
	fields := line.split('\t')
	if fields.len != n {
		return error('${file}:${index + 1}: expected ${n} tab-separated fields, got ${fields.len}')
	}
	return fields
}

fn verify_hash_file(file string) ! {
	lines := load_fixture(file)!
	mut batch_data := [][]u8{len: 2}
	mut batch_lengths := [][]int{len: 2}
	mut batch_expected := []u64{len: 2}
	for i, line in lines {
		fields := fixture_fields(line, file, i, 4)!
		data := hex.decode(fields[2])!
		if fields[1] == 'u64' && data.len != 8 {
			return error('${file}:${i + 1}: u64 fixture requires eight little-endian bytes')
		}
		got := match '${fields[0]} ${fields[1]}' {
			'ahash u64' { ahash_u64(binary.little_endian_u64(data)) }
			'fxhash u64' { fxhash_u64(binary.little_endian_u64(data)) }
			'ahash bytes' { ahash_bytes(data) }
			'fxhash bytes' { fxhash_bytes(data) }
			'ahash str' { ahash_str(data) }
			'fxhash str' { fxhash_str(data) }
			else { return error('${file}:${i + 1}: unknown hash or input type') }
		}
		actual := '${got:016x}'
		if actual != fields[3] {
			return error('${file}:${i + 1}: want ${fields[3]}, got ${actual}')
		}
		if fields[1] == 'bytes' {
			batch := if fields[0] == 'ahash' { 0 } else { 1 }
			batch_data[batch] << data
			batch_lengths[batch] << data.len
			batch_expected[batch] ^= got
		}
	}
	ahash := ahash_batch(batch_data[0], batch_lengths[0])!
	fxhash := fxhash_batch(batch_data[1], batch_lengths[1])!
	if ahash != batch_expected[0] || fxhash != batch_expected[1] {
		return error('${file}: batch mismatch (aHash ${ahash}, FxHash ${fxhash})')
	}
	println('${file}: ${lines.len} passed, ${batch_lengths[0].len + batch_lengths[1].len} replayed in batches')
}

fn verify_hash_batch_lengths() ! {
	data := [u8(17), 18]
	for lengths in [[-1], [1], [3]] {
		if _ := ahash_batch(data, lengths) {
			return error('aHash batch accepted invalid lengths ${lengths} for 2 bytes')
		}
		if _ := fxhash_batch(data, lengths) {
			return error('FxHash batch accepted invalid lengths ${lengths} for 2 bytes')
		}
	}
}

fn verify_ac_file(file string) ! {
	lines := load_fixture(file)!
	mut skipped := 0
	mut matches := []AcHit{}
	for i, line in lines {
		fields := fixture_fields(line, file, i, 5)!
		kind := fields[1]
		if kind in ['anch_std', 'anch_lmf', 'anch_lml'] {
			skipped++
			continue
		}
		if kind !in ['std', 'overlap', 'lmf', 'lml', 'ci', 'ci_ov', 'ci_no'] {
			return error('${file}:${i + 1}: unknown match kind ${kind}')
		}
		mut patterns := [][]u8{}
		if fields[2] != '-' {
			for pattern in fields[2].split(',') {
				patterns << hex.decode(pattern)!
			}
		}
		ac := new_ac(patterns, kind.starts_with('ci'))
		text := hex.decode(fields[3])!
		matches.clear()
		ac.scan_into(text, kind, mut matches)
		actual := matches.map('${it.pat},${it.start},${it.end}').join(';')
		if actual != fields[4] {
			return error('${file}:${i + 1} (${fields[0]}): want ${fields[4]}, got ${actual}')
		}
	}
	println('${file}: ${lines.len - skipped} passed, ${skipped} anchored skipped')
}

fn hex_integer(field string) !u64 {
	if field == '' {
		return 0
	}
	return strconv.parse_uint(field, 16, 64)
}

fn flag(value bool) string {
	return if value { '1' } else { '0' }
}

fn verify_tree_file(file string) ! {
	lines := load_fixture(file)!
	mut ints := new_tree[i64, u64]()
	mut strings := new_tree[string, int]()
	mut sequence := ''
	for i, line in lines {
		fields := fixture_fields(line, file, i, 5)!
		if sequence != fields[0] {
			ints = new_tree[i64, u64]()
			strings = new_tree[string, int]()
			sequence = fields[0]
		}
		op, arg1, arg2 := fields[1], fields[2], fields[3]
		actual := if sequence == 'str' {
			key := hex.decode(arg1)!.bytestr()
			match op {
				'i' { flag(strings.insert(key, key.len)) }
				'g' {
					if value := strings.get(key) { value.str() } else { '-' }
				}
				'r' { flag(strings.remove(key)) }
				'd' { dump_strings(&strings) }
				else { return error('${file}:${i + 1}: unknown string-tree operation ${op}') }
			}
		} else {
			key := i64(hex_integer(arg1)!)
			match op {
				'i' { flag(ints.insert(key, hex_integer(arg2)!)) }
				'g' {
					if value := ints.get(key) { '${value:016x}' } else { '-' }
				}
				'r' { flag(ints.remove(key)) }
				'c' { ints.len.str() }
				'f' { format_entry(ints.first()) }
				'l' { format_entry(ints.last()) }
				'R' {
					ints.entries_in_range(key, i64(hex_integer(arg2)!)).map('${u64(it.key):016x}=${it.value:016x}').join(';')
				}
				else { return error('${file}:${i + 1}: unknown integer-tree operation ${op}') }
			}
		}
		if actual != fields[4] {
			return error('${file}:${i + 1} (${sequence} ${op}): want ${fields[4]}, got ${actual}')
		}
	}
	println('${file}: ${lines.len} passed')
}

fn format_entry(entry ?Entry[i64, u64]) string {
	if item := entry {
		return '${u64(item.key):016x}=${item.value:016x}'
	}
	return '-'
}

fn dump_strings(tree &BPlusTree[string, int]) string {
	mut entries := []string{cap: tree.len}
	mut leaf := tree.leftmost()
	for leaf >= 0 {
		for i in 0 .. tree.nodes[leaf].cnt {
			entries << '${tree.nodes[leaf].keys[i].bytes().hex()}=${tree.nodes[leaf].vals[i]}'
		}
		leaf = tree.nodes[leaf].next
	}
	return entries.join(';')
}

// The fixture sequences may remain shallow. Force an internal split and
// verify that deleting both ends repairs every child link and collapses the root.
fn verify_tree_depth() ! {
	mut tree := new_tree[i64, u64]()
	n := 5_000
	for i in 0 .. n {
		if !tree.insert(i64(i), u64(i)) {
			return error('deep B+ tree: duplicate insert at ${i}')
		}
	}
	for i in 0 .. n / 2 {
		for key in [i, n - i - 1] {
			if actual := tree.get(i64(key)) {
				if actual != u64(key) {
					return error('deep B+ tree: wrong value at ${key}')
				}
			} else {
				return error('deep B+ tree: missing key ${key}')
			}
			if !tree.remove(i64(key)) {
				return error('deep B+ tree: failed removal at ${key}')
			}
		}
	}
	if tree.len != 0 || !tree.nodes[tree.root].leaf {
		return error('deep B+ tree: root did not collapse after removing all entries')
	}
	println('deep B+ tree: 5000 removals passed')
}
