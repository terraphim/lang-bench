module main

import math.bits

// The 64-bit fallback of ahash 0.8.12, seeded with four zeroes. The
// buffer, pad and extra keys are the same PI2 words as in the Goose port.
const ah_multiplier = u64(6364136223846793005)
const ah_pad = u64(0x452821e638d01377)
const ah_buffer = u64(0xbe5466cf34e90c6c)
const ah_extra0 = u64(0xc0ac29b7c97c50dd)
const ah_extra1 = u64(0x3f84d5b5b5470917)
const fx_multiplier = u64(0xf1357aea2e62a9c5)
const fx_seed0 = u64(0x243f6a8885a308d3)
const fx_seed1 = u64(0x13198a2e03707344)
const fx_mix_key = u64(0xa4093822299f31d0)

@[inline]
fn folded_multiply(a u64, b u64) u64 {
	hi, lo := bits.mul_64(a, b)
	return hi ^ lo
}

@[inline]
fn ah_large_update(state u64, lo u64, hi u64) u64 {
	combined := folded_multiply(lo ^ ah_extra0, hi ^ ah_extra1)
	return bits.rotate_left_64((state + ah_pad) ^ combined, 23)
}

@[inline]
fn ah_finish(state u64) u64 {
	return bits.rotate_left_64(folded_multiply(state, ah_pad), int(state & 63))
}

// The callers establish that [offset, offset + width) lies inside the
// current key. memcpy lets the C backend emit an unaligned load without
// relying on pointer alignment or aliasing rules.

@[inline]
fn load_le16(data &u8, offset int) u16 {
	mut loaded := u16(0)
	unsafe { C.memcpy(&loaded, data + offset, 2) }
	$if big_endian {
		return bits.reverse_bytes_16(loaded)
	} $else {
		return loaded
	}
}

@[inline]
fn load_le32(data &u8, offset int) u32 {
	mut loaded := u32(0)
	unsafe { C.memcpy(&loaded, data + offset, 4) }
	$if big_endian {
		return bits.reverse_bytes_32(loaded)
	} $else {
		return loaded
	}
}

@[inline]
fn load_le64(data &u8, offset int) u64 {
	mut loaded := u64(0)
	unsafe { C.memcpy(&loaded, data + offset, 8) }
	$if big_endian {
		return bits.reverse_bytes_64(loaded)
	} $else {
		return loaded
	}
}

@[inline]
fn ah_bytes_state(data &u8, n int) u64 {
	mut state := (ah_buffer + u64(n)) * ah_multiplier
	if n > 16 {
		state = ah_large_update(state, load_le64(data, n - 16),
			load_le64(data, n - 8))
		for i := 0; i + 16 < n; i += 16 {
			state = ah_large_update(state, load_le64(data, i),
				load_le64(data, i + 8))
		}
	} else if n > 8 {
		state = ah_large_update(state, load_le64(data, 0),
			load_le64(data, n - 8))
	} else {
		lo, hi := if n >= 4 {
			u64(load_le32(data, 0)), u64(load_le32(data, n - 4))
		} else if n >= 2 {
			u64(load_le16(data, 0)), u64(unsafe { data[n - 1] })
		} else if n == 1 {
			u64(unsafe { data[0] }), u64(unsafe { data[0] })
		} else {
			u64(0), u64(0)
		}
		state = ah_large_update(state, lo, hi)
	}
	return state
}

fn ahash_bytes(data []u8) u64 {
	return ah_finish(ah_bytes_state(unsafe { &u8(data.data) }, data.len))
}

fn ahash_str(data []u8) u64 {
	return ah_finish(folded_multiply(ah_bytes_state(unsafe { &u8(data.data) }, data.len) ^ 0xff, ah_multiplier))
}

fn ahash_u64(value u64) u64 {
	return ah_finish(folded_multiply(value ^ ah_buffer, ah_multiplier))
}

// rustc-hash 2.1.3 folds byte slices into two lanes before adding the
// result to the FxHasher state. Rust's str::hash adds the 0xff terminator.
@[inline]
fn fx_bytes_state(data &u8, n int) u64 {
	mut left := fx_seed0
	mut right := fx_seed1
	if n <= 16 {
		if n >= 8 {
			left ^= load_le64(data, 0)
			right ^= load_le64(data, n - 8)
		} else if n >= 4 {
			left ^= u64(load_le32(data, 0))
			right ^= u64(load_le32(data, n - 4))
		} else if n > 0 {
			left ^= u64(unsafe { data[0] })
			right ^= (u64(unsafe { data[n - 1] }) << 8) | u64(unsafe { data[n / 2] })
		}
	} else {
		for i := 0; i + 16 < n; i += 16 {
			x := load_le64(data, i)
			y := load_le64(data, i + 8)
			mixed := folded_multiply(left ^ x, fx_mix_key ^ y)
			left = right
			right = mixed
		}
		left ^= load_le64(data, n - 16)
		right ^= load_le64(data, n - 8)
	}
	return (folded_multiply(left, right) ^ u64(n)) * fx_multiplier
}

fn fxhash_bytes(data []u8) u64 {
	return bits.rotate_left_64(fx_bytes_state(unsafe { &u8(data.data) }, data.len), 26)
}

fn fxhash_str(data []u8) u64 {
	return bits.rotate_left_64((fx_bytes_state(unsafe { &u8(data.data) }, data.len) + 0xff) * fx_multiplier, 26)
}

fn fxhash_u64(value u64) u64 {
	return bits.rotate_left_64(value * fx_multiplier, 26)
}

// Lengths describe consecutive keys in data. Each checked length gives the
// shared hash core a bounded key. Use a live byte as the base for empty
// input so even zero-offset pointer arithmetic has a valid origin.
fn ahash_batch(data []u8, lengths []int) !u64 {
	empty := u8(0)
	base := if data.len == 0 { &empty } else { unsafe { &u8(data.data) } }
	mut sink := u64(0)
	mut start := 0
	for n in lengths {
		if n < 0 || n > data.len - start {
			return error('invalid key length in aHash batch')
		}
		sink ^= ah_finish(ah_bytes_state(unsafe { base + start }, n))
		start += n
	}
	if start != data.len {
		return error('aHash batch lengths leave unconsumed input')
	}
	return sink
}

fn fxhash_batch(data []u8, lengths []int) !u64 {
	empty := u8(0)
	base := if data.len == 0 { &empty } else { unsafe { &u8(data.data) } }
	mut sink := u64(0)
	mut start := 0
	for n in lengths {
		if n < 0 || n > data.len - start {
			return error('invalid key length in FxHash batch')
		}
		sink ^= bits.rotate_left_64(fx_bytes_state(unsafe { base + start }, n), 26)
		start += n
	}
	if start != data.len {
		return error('FxHash batch lengths leave unconsumed input')
	}
	return sink
}
