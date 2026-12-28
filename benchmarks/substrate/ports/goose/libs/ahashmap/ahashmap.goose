// ahashmap: the unordered-map half of the package — a thin AHashMap-style
// API over stdlib dictionary<K,V>. The bit-exact hashers live in
// ahash.goose / fxhash.goose; the table's internal hash function is the
// key type's own hash() (dictionary contract: type namespace, then
// global). For most callers std's hash_mix suffices; where a Rust-side
// hash value must be reproduced (e.g. shared index formats), hash with
// ahash::ahash_* / fxhash::fxhash_* explicitly and key the map on u64.

namespace ahashmap;

import std;
import dictionary;

struct ahashmap<K, V> { d: dictionary<K, V> }

fn am_new<K, V>() -> ahashmap<K, V> { ahashmap<K, V> { dictionary<K, V> {} } }
fn am_insert<K, V>(m: ahashmap<K, V>&, key: K, val: V) -> bool { m.d.insert(key, val) }
fn am_get<K, V>(m: ahashmap<K, V>&, key: K) -> V? { m.d.get(key) }
fn am_get_or_insert<K, V>(m: ahashmap<K, V>&, key: K, v0: V) -> V& {
    m.d.get_or_insert(key, v0)
}
fn am_update<K, V, F>(m: ahashmap<K, V>&, key: K, v0: V) { m.d.update(key, v0) { F(it); } }
fn am_remove<K, V>(m: ahashmap<K, V>&, key: K) -> bool { m.d.remove(key) }
fn am_contains<K, V>(m: ahashmap<K, V>&, key: K) -> bool { m.d.contains(key) }
fn am_len<K, V>(m: ahashmap<K, V>&) -> i64 { m.d.count }
fn am_clear<K, V>(m: ahashmap<K, V>&) { m.d.clear() }
fn am_reserve<K, V>(m: ahashmap<K, V>&, n: i64) { m.d.reserve(n) }
// F(key, val&) for every entry, unordered.
fn am_each<K, V, F>(m: ahashmap<K, V>&) { m.d.each() { k, v => F(k, v); } }
