module main

import time

struct Lcg {
mut:
	state u64
}

@[inline]
fn (mut rng Lcg) next() u64 {
	rng.state = rng.state * u64(6364136223846793005) + u64(1442695040888963407)
	return rng.state >> 11
}

fn append_word(seed int, n int, mut bytes []u8) {
	mut rng := Lcg{u64(seed) * u64(2654435761)}
	for _ in 0 .. n {
		bytes << `a` + u8(rng.next() % 26)
	}
}

fn bench_ac() {
	mut patterns := [][]u8{cap: 500}
	for i in 0 .. 500 {
		len := 4 + i % 12
		mut pattern := []u8{cap: len}
		append_word(i, len, mut pattern)
		patterns << pattern
	}

	start_build := time.new_stopwatch()
	ac := new_ac(patterns, false)
	build_ns := start_build.elapsed().nanoseconds()

	mut haystack := []u8{cap: (1 << 20) + 15}
	mut rng := Lcg{7}
	for haystack.len < 1 << 20 {
		if rng.next() % 4 == 0 {
			haystack << patterns[rng.next() % 500]
		} else {
			haystack << `x`
		}
	}
	mut matches := []AcHit{}
	ac.scan_into(haystack, 'overlap', mut matches)
	mut hits := 0
	start_scan := time.new_stopwatch()
	for _ in 0 .. 10 {
		matches.clear()
		ac.scan_into(haystack, 'overlap', mut matches)
		hits += matches.len
	}
	scan_ns := start_scan.elapsed().nanoseconds()
	println('ac_build_ns,${build_ns}')
	println('ac_scan_ns,${scan_ns}')
	println('ac_hits,${hits}')
}

fn bench_hash() {
	mut data := []u8{cap: 31_000_000}
	mut lengths := []int{cap: 1_000_000}
	for i in 0 .. 1_000_000 {
		len := 8 + i % 24
		append_word(i, len, mut data)
		lengths << len
	}

	start_ah := time.new_stopwatch()
	ah_sink := ahash_batch(data, lengths) or { panic(err) }
	ah_ns := start_ah.elapsed().nanoseconds()
	start_fx := time.new_stopwatch()
	fx_sink := fxhash_batch(data, lengths) or { panic(err) }
	fx_ns := start_fx.elapsed().nanoseconds()
	println('ahash_ns,${ah_ns}')
	println('fxhash_ns,${fx_ns}')
	println('hash_sink,${ah_sink}:${fx_sink}')
}

fn bench_btree() {
	n := 200_000
	mut tree := new_tree[i64, u64]()
	mut rng := Lcg{u64(0x9e3779b97f4a7c15)}
	start_insert := time.new_stopwatch()
	for _ in 0 .. n {
		key := i64(rng.next() % u64(n * 4))
		tree.insert(key, rng.next())
	}
	insert_ns := start_insert.elapsed().nanoseconds()

	mut hits := 0
	start_get := time.new_stopwatch()
	for _ in 0 .. n {
		if _ := tree.get(i64(rng.next() % u64(n * 4))) {
			hits++
		}
	}
	get_ns := start_get.elapsed().nanoseconds()

	mut removed := 0
	start_remove := time.new_stopwatch()
	for _ in 0 .. n / 2 {
		if tree.remove(i64(rng.next() % u64(n * 4))) {
			removed++
		}
	}
	remove_ns := start_remove.elapsed().nanoseconds()

	mut sum := u64(0)
	start_iter := time.new_stopwatch()
	mut leaf := tree.leftmost()
	for leaf >= 0 {
		node := &tree.nodes[leaf]
		for i in 0 .. node.cnt {
			sum += u64(node.keys[i]) ^ node.vals[i]
		}
		leaf = node.next
	}
	iter_ns := start_iter.elapsed().nanoseconds()
	println('bt_insert_ns,${insert_ns}')
	println('bt_get_ns,${get_ns}')
	println('bt_remove_ns,${remove_ns}')
	println('bt_iter_ns,${iter_ns}')
	println('bt_sink,${hits}:${removed}:${sum}')
}
