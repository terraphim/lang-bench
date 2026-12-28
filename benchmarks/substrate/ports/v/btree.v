module main

// The same flat-node B+ tree layout as the Goose implementation: keys
// and values live in leaves, internal keys route lookups, and the linked
// leaves support ordered traversal without repeated root descents.
const tree_fan = 64
const leaf_min = tree_fan / 2
const interior_min = tree_fan / 2 - 1

struct TreeNode[K, V] {
mut:
	keys     [65]K
	vals     [65]V
	children [66]int
	cnt      int
	leaf     bool
	next     int
	prev     int
	parent   int
}

struct BPlusTree[K, V] {
mut:
	root  int
	len   int
	nodes []TreeNode[K, V]
}

fn new_tree[K, V]() BPlusTree[K, V] {
	mut tree := BPlusTree[K, V]{}
	tree.root = tree.new_node(true, -1)
	return tree
}

fn (mut m BPlusTree[K, V]) new_node(leaf bool, parent int) int {
	id := m.nodes.len
	m.nodes << TreeNode[K, V]{
		leaf:   leaf
		next:   -1
		prev:   -1
		parent: parent
	}
	return id
}

fn (m &BPlusTree[K, V]) leftmost() int {
	mut id := m.root
	for {
		node := &m.nodes[id]
		if node.leaf {
			return id
		}
		id = node.children[0]
	}
	return id
}

fn (m &BPlusTree[K, V]) rightmost() int {
	mut id := m.root
	for {
		node := &m.nodes[id]
		if node.leaf {
			return id
		}
		id = node.children[node.cnt]
	}
	return id
}

// Leaf that k belongs to.
@[inline]
fn (m &BPlusTree[K, V]) leaf_for(k K) int {
	mut id := m.root
	for {
		node := &m.nodes[id]
		if node.leaf {
			return id
		}
		mut i := 0
		for i < node.cnt && k >= node.keys[i] {
			i++
		}
		id = node.children[i]
	}
	return id
}

// First index >= k inside this leaf's entries.
@[inline]
fn (node &TreeNode[K, V]) lower_bound(k K) int {
	mut i := 0
	for i < node.cnt && node.keys[i] < k {
		i++
	}
	return i
}

fn (m &BPlusTree[K, V]) get(k K) ?V {
	leaf := &m.nodes[m.leaf_for(k)]
	i := leaf.lower_bound(k)
	if i < leaf.cnt && leaf.keys[i] == k {
		return leaf.vals[i]
	}
	return none
}

// ---------------------------------------------------------------- insert --

// Insert the separator and right child after the left child. Split
// internal nodes and create a new root as needed.
fn (mut m BPlusTree[K, V]) parent_insert(lc int, sep K, rc int) {
	if lc == m.root {
		nr := m.new_node(false, -1)
		m.nodes[nr].keys[0] = sep
		m.nodes[nr].children[0] = lc
		m.nodes[nr].children[1] = rc
		m.nodes[nr].cnt = 1
		m.nodes[lc].parent = nr
		m.nodes[rc].parent = nr
		m.root = nr
		return
	}
	p := m.nodes[lc].parent
	// find lc's child index in p: first child index > the left sibling's
	// key range -- locate by scanning children for lc.
	mut ci := 0
	for ci <= m.nodes[p].cnt && m.nodes[p].children[ci] != lc { ci++ }
	// insert sep at key index ci (keys before lc's child index stay)
	mut i := m.nodes[p].cnt
	for i > ci {
		m.nodes[p].keys[i] = m.nodes[p].keys[i - 1]
		i--
	}
	i = m.nodes[p].cnt + 1
	for i > ci + 1 {
		m.nodes[p].children[i] = m.nodes[p].children[i - 1]
		i--
	}
	m.nodes[p].keys[ci] = sep
	m.nodes[p].children[ci + 1] = rc
	m.nodes[rc].parent = p
	m.nodes[p].cnt += 1
	if m.nodes[p].cnt <= tree_fan - 1 { return }
	// Promote the middle key. The new right node gets the upper half.
	rn := m.new_node(false, m.nodes[p].parent)
	mid := tree_fan / 2
	up := m.nodes[p].keys[mid]
	mut rcnt := 0
	for j in mid + 1 .. tree_fan {
		m.nodes[rn].keys[rcnt] = m.nodes[p].keys[j]
		rcnt++
	}
	for j in mid + 1 .. tree_fan + 1 {
		ch := m.nodes[p].children[j]
		m.nodes[rn].children[(j - mid - 1)] = ch
		m.nodes[ch].parent = rn
	}
	m.nodes[rn].cnt = rcnt
	m.nodes[p].cnt = mid
	m.parent_insert(p, up, rn)
}

fn (mut m BPlusTree[K, V]) insert(k K, v V) bool {
	id := m.leaf_for(k)
	mut parent := -1
	{
		mut leaf := &m.nodes[id]
		i := leaf.lower_bound(k)
		if i < leaf.cnt && leaf.keys[i] == k {
			leaf.vals[i] = v
			return false
		}
		mut j := leaf.cnt
		for j > i {
			leaf.keys[j] = leaf.keys[j - 1]
			leaf.vals[j] = leaf.vals[j - 1]
			j--
		}
		leaf.keys[i] = k
		leaf.vals[i] = v
		leaf.cnt++
		m.len++
		if leaf.cnt <= tree_fan {
			return true
		}
		parent = leaf.parent
	}
	// Appending may relocate the node array. Take fresh references afterwards.
	right_id := m.new_node(true, parent)
	mut leaf := &m.nodes[id]
	mut right := &m.nodes[right_id]
	half := tree_fan / 2
	for slot in half .. tree_fan + 1 {
		right.keys[slot - half] = leaf.keys[slot]
		right.vals[slot - half] = leaf.vals[slot]
	}
	right.cnt = tree_fan + 1 - half
	leaf.cnt = half
	right.next = leaf.next
	right.prev = id
	leaf.next = right_id
	if right.next >= 0 {
		m.nodes[right.next].prev = right_id
	}
	m.parent_insert(id, right.keys[0], right_id)
	return true
}

// ---------------------------------------------------------------- remove --

// Drop key index i (and child i+1 for interior) from node s.
fn (mut m BPlusTree[K, V]) interior_delete(s int, i int) {
	mut j := i
	for j + 1 < m.nodes[s].cnt {
		m.nodes[s].keys[j] = m.nodes[s].keys[j + 1]
		j++
	}
	j = i + 1
	for j < m.nodes[s].cnt {
		m.nodes[s].children[j] = m.nodes[s].children[j + 1]
		j++
	}
	m.nodes[s].cnt -= 1
}

// After deletion, node s may underflow. Borrow or merge via the parent
// recurses up when an interior node loses a child.
fn (mut m BPlusTree[K, V]) rebalance(s int) {
	if s == m.root {
		// An empty internal root leaves its only child as the new root.
		if !m.nodes[s].leaf && m.nodes[s].cnt == 0 {
			m.root = m.nodes[s].children[0]
			m.nodes[m.root].parent = -1
		}
		return
	}
	mn := if m.nodes[s].leaf { leaf_min } else { interior_min }
	if m.nodes[s].cnt >= mn { return }
	p := m.nodes[s].parent
	mut ci := 0
	for m.nodes[p].children[ci] != s { ci++ }
	ls := if ci > 0 { m.nodes[p].children[ci - 1] } else { -1 }
	rs := if ci < m.nodes[p].cnt { m.nodes[p].children[ci + 1] } else { -1 }
	if m.nodes[s].leaf {
		if ls >= 0 && m.nodes[ls].cnt > leaf_min {
			// rotate leftmost borrow: move ls's last entry to front of s
			mut j := m.nodes[s].cnt
			for j > 0 {
				m.nodes[s].keys[j] = m.nodes[s].keys[j - 1]
				m.nodes[s].vals[j] = m.nodes[s].vals[j - 1]
				j--
			}
			m.nodes[s].keys[0] = m.nodes[ls].keys[m.nodes[ls].cnt - 1]
			m.nodes[s].vals[0] = m.nodes[ls].vals[m.nodes[ls].cnt - 1]
			m.nodes[ls].cnt -= 1
			m.nodes[s].cnt += 1
			m.nodes[p].keys[ci - 1] = m.nodes[s].keys[0]
			return
		}
		if rs >= 0 && m.nodes[rs].cnt > leaf_min {
			m.nodes[s].keys[m.nodes[s].cnt] = m.nodes[rs].keys[0]
			m.nodes[s].vals[m.nodes[s].cnt] = m.nodes[rs].vals[0]
			m.nodes[s].cnt += 1
			mut j := 0
			for j + 1 < m.nodes[rs].cnt {
				m.nodes[rs].keys[j] = m.nodes[rs].keys[j + 1]
				m.nodes[rs].vals[j] = m.nodes[rs].vals[j + 1]
				j++
			}
			m.nodes[rs].cnt -= 1
			m.nodes[p].keys[ci] = m.nodes[rs].keys[0]
			return
		}
		// Merge into the left sibling if present, otherwise absorb the right.
		if ls >= 0 {
			for j in 0 .. m.nodes[s].cnt {
				m.nodes[ls].keys[m.nodes[ls].cnt] = m.nodes[s].keys[j]
				m.nodes[ls].vals[m.nodes[ls].cnt] = m.nodes[s].vals[j]
				m.nodes[ls].cnt += 1
			}
			m.nodes[ls].next = m.nodes[s].next
			if m.nodes[s].next >= 0 { m.nodes[m.nodes[s].next].prev = ls }
			m.interior_delete(p, ci - 1)
		} else {
			for j in 0 .. m.nodes[rs].cnt {
				m.nodes[s].keys[m.nodes[s].cnt] = m.nodes[rs].keys[j]
				m.nodes[s].vals[m.nodes[s].cnt] = m.nodes[rs].vals[j]
				m.nodes[s].cnt += 1
			}
			m.nodes[s].next = m.nodes[rs].next
			if m.nodes[rs].next >= 0 { m.nodes[m.nodes[rs].next].prev = s }
			m.interior_delete(p, ci)
		}
		m.rebalance(p)
		return
	}
	// interior node s: children count = cnt + 1
	if ls >= 0 && m.nodes[ls].cnt > interior_min {
		// borrow through parent: parent's sep goes to front of s's keys,
		// ls's last key rises to parent, ls's last child moves to front.
		mut j := m.nodes[s].cnt
		for j > 0 {
			m.nodes[s].keys[j] = m.nodes[s].keys[j - 1]
			j--
		}
		j = m.nodes[s].cnt + 1
		for j > 0 {
			m.nodes[s].children[j] = m.nodes[s].children[j - 1]
			j--
		}
		m.nodes[s].keys[0] = m.nodes[p].keys[ci - 1]
		lc := m.nodes[ls].children[m.nodes[ls].cnt]
		m.nodes[s].children[0] = lc
		m.nodes[lc].parent = s
		m.nodes[p].keys[ci - 1] = m.nodes[ls].keys[m.nodes[ls].cnt - 1]
		m.nodes[ls].cnt -= 1
		m.nodes[s].cnt += 1
		return
	}
	if rs >= 0 && m.nodes[rs].cnt > interior_min {
		m.nodes[s].keys[m.nodes[s].cnt] = m.nodes[p].keys[ci]
		fc := m.nodes[rs].children[0]
		m.nodes[s].children[m.nodes[s].cnt + 1] = fc
		m.nodes[fc].parent = s
		m.nodes[s].cnt += 1
		m.nodes[p].keys[ci] = m.nodes[rs].keys[0]
		mut j := 0
		for j + 1 < m.nodes[rs].cnt {
			m.nodes[rs].keys[j] = m.nodes[rs].keys[j + 1]
			j++
		}
		j = 0
		for j + 1 < m.nodes[rs].cnt + 1 {
			m.nodes[rs].children[j] = m.nodes[rs].children[j + 1]
			j++
		}
		m.nodes[rs].cnt -= 1
		return
	}
	// Merge into the left sibling if present. The first child instead
	// absorbs its right sibling.
	if ls >= 0 {
		m.nodes[ls].keys[m.nodes[ls].cnt] = m.nodes[p].keys[ci - 1]
		m.nodes[ls].cnt += 1
		child_offset := m.nodes[ls].cnt
		for j in 0 .. m.nodes[s].cnt {
			m.nodes[ls].keys[m.nodes[ls].cnt] = m.nodes[s].keys[j]
			m.nodes[ls].cnt += 1
		}
		for j in 0 .. m.nodes[s].cnt + 1 {
			ch := m.nodes[s].children[j]
			m.nodes[ls].children[child_offset + j] = ch
			m.nodes[ch].parent = ls
		}
		m.interior_delete(p, ci - 1)
	} else {
		m.nodes[s].keys[m.nodes[s].cnt] = m.nodes[p].keys[ci]
		m.nodes[s].cnt += 1
		child_offset := m.nodes[s].cnt
		for j in 0 .. m.nodes[rs].cnt {
			m.nodes[s].keys[m.nodes[s].cnt] = m.nodes[rs].keys[j]
			m.nodes[s].cnt += 1
		}
		for j in 0 .. m.nodes[rs].cnt + 1 {
			ch := m.nodes[rs].children[j]
			m.nodes[s].children[child_offset + j] = ch
			m.nodes[ch].parent = s
		}
		m.interior_delete(p, ci)
	}
	m.rebalance(p)
}

fn (mut m BPlusTree[K, V]) remove(k K) bool {
	id := m.leaf_for(k)
	mut leaf := &m.nodes[id]
	i := leaf.lower_bound(k)
	if i >= leaf.cnt || leaf.keys[i] != k {
		return false
	}
	for j in i .. leaf.cnt - 1 {
		leaf.keys[j] = leaf.keys[j + 1]
		leaf.vals[j] = leaf.vals[j + 1]
	}
	leaf.cnt--
	m.len--
	if id == m.root {
		return true
	}
	// Refresh the parent's separator when this right child's first key changes.
	if leaf.cnt > 0 && i == 0 {
		mut parent := &m.nodes[leaf.parent]
		mut child := 0
		for parent.children[child] != id {
			child++
		}
		if child > 0 {
			parent.keys[child - 1] = leaf.keys[0]
		}
	}
	m.rebalance(id)
	return true
}

struct Entry[K, V] {
	key   K
	value V
}

fn (m &BPlusTree[K, V]) first() ?Entry[K, V] {
	if m.len == 0 {
		return none
	}
	leaf := m.leftmost()
	return Entry[K, V]{m.nodes[leaf].keys[0], m.nodes[leaf].vals[0]}
}

fn (m &BPlusTree[K, V]) last() ?Entry[K, V] {
	if m.len == 0 {
		return none
	}
	leaf := m.rightmost()
	last := m.nodes[leaf].cnt - 1
	return Entry[K, V]{m.nodes[leaf].keys[last], m.nodes[leaf].vals[last]}
}

fn (m &BPlusTree[K, V]) entries_in_range(lo K, hi K) []Entry[K, V] {
	mut entries := []Entry[K, V]{}
	mut leaf := m.leaf_for(lo)
	mut i := m.nodes[leaf].lower_bound(lo)
	for leaf >= 0 {
		for i < m.nodes[leaf].cnt {
			key := m.nodes[leaf].keys[i]
			if key >= hi {
				return entries
			}
			entries << Entry[K, V]{key, m.nodes[leaf].vals[i]}
			i++
		}
		leaf = m.nodes[leaf].next
		i = 0
	}
	return entries
}
