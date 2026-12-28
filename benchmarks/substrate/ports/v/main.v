module main

import os

fn main() {
	if os.args.len != 2 {
		eprintln('usage: bench_v verify|bench')
		exit(2)
	}
	match os.args[1] {
		'verify' {
			verify() or {
				eprintln(err)
				exit(1)
			}
		}
		'bench' {
			bench_ac()
			bench_hash()
			bench_btree()
		}
		else {
			eprintln('usage: bench_v verify|bench')
			exit(2)
		}
	}
}
