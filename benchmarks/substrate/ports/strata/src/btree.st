// B+ tree map Int -> U64, ported from bench/v/btree.v: the same flat-node
// layout (keys and values in leaves, internal keys route lookups, linked
// leaves). Strata has no fixed arrays inside records and no references, so
// the node array is struct-of-arrays: node n's key slot i is
// keys[n * 65 + i], its child slot i is children[n * 66 + i].

/// The tree. Fan-out 64: a node holds up to 64 entries (65 slots, so a full
/// node can take one more before it splits).
type Tree = {
  root: Int,
  len: Int,
  keys: List[Int],
  vals: List[U64],
  children: List[Int],
  cnt: List[Int],
  leaf: List[Bool],
  next: List[Int],
  prev: List[Int],
  parent: List[Int],
}

fn tree_fan() -> Int { 64 }
fn leaf_min() -> Int { 32 }
fn interior_min() -> Int { 31 }

fn new_tree() -> Tree {
  mut t := Tree {
    root: 0, len: 0, keys: [], vals: [], children: [], cnt: [], leaf: [],
    next: [], prev: [], parent: [],
  }
  t.root = new_node(mut t, true, -1)
  t
}

fn new_node(mut t: Tree, leaf: Bool, parent: Int) -> Int {
  id := len(t.cnt)
  mut k := 0
  while k < 65 {
    mut t.keys.push(0)
    mut t.vals.push(u64_of(0, 0))
    mut t.children.push(0)
    k += 1
  }
  mut t.children.push(0)
  mut t.cnt.push(0)
  mut t.leaf.push(leaf)
  mut t.next.push(-1)
  mut t.prev.push(-1)
  mut t.parent.push(parent)
  id
}

fn leftmost(t: Tree) -> Int {
  mut id := t.root
  while !t.leaf[id] {
    id = t.children[id * 66]
  }
  id
}

/// Leaf that k belongs to.
fn leaf_for(t: Tree, k: Int) -> Int {
  mut id := t.root
  while !t.leaf[id] {
    base := id * 65
    c := t.cnt[id]
    mut i := 0
    while i < c && k >= t.keys[base + i] {
      i += 1
    }
    id = t.children[id * 66 + i]
  }
  id
}

/// First index >= k inside this leaf's entries.
fn lower_bound(t: Tree, id: Int, k: Int) -> Int {
  base := id * 65
  c := t.cnt[id]
  mut i := 0
  while i < c && t.keys[base + i] < k {
    i += 1
  }
  i
}

fn tree_get(t: Tree, k: Int) -> Option[U64] {
  leaf := leaf_for(t, k)
  i := lower_bound(t, leaf, k)
  if i < t.cnt[leaf] && t.keys[leaf * 65 + i] == k {
    Some(t.vals[leaf * 65 + i])
  } else {
    None
  }
}

// ---------------------------------------------------------------- insert --

/// Insert the separator and right child after the left child. Split
/// internal nodes and create a new root as needed.
fn parent_insert(mut t: Tree, lc: Int, sep: Int, rc: Int) {
  if lc == t.root {
    nr := new_node(mut t, false, -1)
    t.keys[nr * 65] = sep
    t.children[nr * 66] = lc
    t.children[nr * 66 + 1] = rc
    t.cnt[nr] = 1
    t.parent[lc] = nr
    t.parent[rc] = nr
    t.root = nr
    return
  }
  p := t.parent[lc]
  pk := p * 65
  pc := p * 66
  mut ci := 0
  while ci <= t.cnt[p] && t.children[pc + ci] != lc {
    ci += 1
  }
  mut i := t.cnt[p]
  while i > ci {
    t.keys[pk + i] = t.keys[pk + i - 1]
    i -= 1
  }
  i = t.cnt[p] + 1
  while i > ci + 1 {
    t.children[pc + i] = t.children[pc + i - 1]
    i -= 1
  }
  t.keys[pk + ci] = sep
  t.children[pc + ci + 1] = rc
  t.parent[rc] = p
  t.cnt[p] = t.cnt[p] + 1
  if t.cnt[p] <= tree_fan() - 1 {
    return
  }
  // Promote the middle key. The new right node gets the upper half.
  rn := new_node(mut t, false, t.parent[p])
  mid := tree_fan() / 2
  up := t.keys[pk + mid]
  mut rcnt := 0
  mut j := mid + 1
  while j < tree_fan() {
    t.keys[rn * 65 + rcnt] = t.keys[pk + j]
    rcnt += 1
    j += 1
  }
  j = mid + 1
  while j < tree_fan() + 1
    invariant j <= tree_fan() + 1 {
    ch := t.children[pc + j]
    t.children[rn * 66 + (j - mid - 1)] = ch
    t.parent[ch] = rn
    j += 1
  }
  t.cnt[rn] = rcnt
  t.cnt[p] = mid
  parent_insert(mut t, p, up, rn)
}

fn tree_insert(mut t: Tree, k: Int, v: U64) -> Bool {
  id := leaf_for(t, k)
  base := id * 65
  i := lower_bound(t, id, k)
  if i < t.cnt[id] && t.keys[base + i] == k {
    t.vals[base + i] = v
    return false
  }
  mut j := t.cnt[id]
  while j > i {
    t.keys[base + j] = t.keys[base + j - 1]
    t.vals[base + j] = t.vals[base + j - 1]
    j -= 1
  }
  t.keys[base + i] = k
  t.vals[base + i] = v
  t.cnt[id] = t.cnt[id] + 1
  t.len = t.len + 1
  if t.cnt[id] <= tree_fan() {
    return true
  }
  right_id := new_node(mut t, true, t.parent[id])
  rbase := right_id * 65
  half := tree_fan() / 2
  mut slot := half
  while slot < tree_fan() + 1 {
    t.keys[rbase + slot - half] = t.keys[base + slot]
    t.vals[rbase + slot - half] = t.vals[base + slot]
    slot += 1
  }
  t.cnt[right_id] = tree_fan() + 1 - half
  t.cnt[id] = half
  t.next[right_id] = t.next[id]
  t.prev[right_id] = id
  t.next[id] = right_id
  if t.next[right_id] >= 0 {
    t.prev[t.next[right_id]] = right_id
  }
  parent_insert(mut t, id, t.keys[rbase], right_id)
  true
}

// ---------------------------------------------------------------- remove --

/// Drop key index i (and child i + 1) from interior node s.
fn interior_delete(mut t: Tree, s: Int, i: Int) {
  sk := s * 65
  sc := s * 66
  mut j := i
  while j + 1 < t.cnt[s] {
    t.keys[sk + j] = t.keys[sk + j + 1]
    j += 1
  }
  j = i + 1
  while j < t.cnt[s] {
    t.children[sc + j] = t.children[sc + j + 1]
    j += 1
  }
  t.cnt[s] = t.cnt[s] - 1
}

/// After deletion, node s may underflow. Borrow or merge via the parent;
/// recurses up when an interior node loses a child.
fn rebalance(mut t: Tree, s: Int) {
  if s == t.root {
    // An empty internal root leaves its only child as the new root.
    if !t.leaf[s] && t.cnt[s] == 0 {
      t.root = t.children[s * 66]
      t.parent[t.root] = -1
    }
    return
  }
  mn := if t.leaf[s] { leaf_min() } else { interior_min() }
  if t.cnt[s] >= mn {
    return
  }
  p := t.parent[s]
  pk := p * 65
  pc := p * 66
  sk := s * 65
  sc := s * 66
  mut ci := 0
  while t.children[pc + ci] != s {
    ci += 1
  }
  ls := if ci > 0 { t.children[pc + ci - 1] } else { -1 }
  rs := if ci < t.cnt[p] { t.children[pc + ci + 1] } else { -1 }
  if t.leaf[s] {
    if ls >= 0 && t.cnt[ls] > leaf_min() {
      // Move ls's last entry to the front of s.
      lk := ls * 65
      mut j := t.cnt[s]
      while j > 0 {
        t.keys[sk + j] = t.keys[sk + j - 1]
        t.vals[sk + j] = t.vals[sk + j - 1]
        j -= 1
      }
      t.keys[sk] = t.keys[lk + t.cnt[ls] - 1]
      t.vals[sk] = t.vals[lk + t.cnt[ls] - 1]
      t.cnt[ls] = t.cnt[ls] - 1
      t.cnt[s] = t.cnt[s] + 1
      t.keys[pk + ci - 1] = t.keys[sk]
      return
    }
    if rs >= 0 && t.cnt[rs] > leaf_min() {
      rk := rs * 65
      t.keys[sk + t.cnt[s]] = t.keys[rk]
      t.vals[sk + t.cnt[s]] = t.vals[rk]
      t.cnt[s] = t.cnt[s] + 1
      mut j := 0
      while j + 1 < t.cnt[rs] {
        t.keys[rk + j] = t.keys[rk + j + 1]
        t.vals[rk + j] = t.vals[rk + j + 1]
        j += 1
      }
      t.cnt[rs] = t.cnt[rs] - 1
      t.keys[pk + ci] = t.keys[rk]
      return
    }
    // Merge into the left sibling if present, otherwise absorb the right.
    if ls >= 0 {
      lk := ls * 65
      mut j := 0
      while j < t.cnt[s] {
        t.keys[lk + t.cnt[ls]] = t.keys[sk + j]
        t.vals[lk + t.cnt[ls]] = t.vals[sk + j]
        t.cnt[ls] = t.cnt[ls] + 1
        j += 1
      }
      t.next[ls] = t.next[s]
      if t.next[s] >= 0 {
        t.prev[t.next[s]] = ls
      }
      interior_delete(mut t, p, ci - 1)
    } else {
      rk := rs * 65
      mut j := 0
      while j < t.cnt[rs] {
        t.keys[sk + t.cnt[s]] = t.keys[rk + j]
        t.vals[sk + t.cnt[s]] = t.vals[rk + j]
        t.cnt[s] = t.cnt[s] + 1
        j += 1
      }
      t.next[s] = t.next[rs]
      if t.next[rs] >= 0 {
        t.prev[t.next[rs]] = s
      }
      interior_delete(mut t, p, ci)
    }
    rebalance(mut t, p)
    return
  }
  // Interior node s: children count = cnt + 1.
  if ls >= 0 && t.cnt[ls] > interior_min() {
    // Borrow through the parent: the parent's separator goes to the front
    // of s's keys, ls's last key rises to the parent, and ls's last child
    // moves to the front of s's children.
    lk := ls * 65
    lc6 := ls * 66
    mut j := t.cnt[s]
    while j > 0 {
      t.keys[sk + j] = t.keys[sk + j - 1]
      j -= 1
    }
    j = t.cnt[s] + 1
    while j > 0 {
      t.children[sc + j] = t.children[sc + j - 1]
      j -= 1
    }
    t.keys[sk] = t.keys[pk + ci - 1]
    lc := t.children[lc6 + t.cnt[ls]]
    t.children[sc] = lc
    t.parent[lc] = s
    t.keys[pk + ci - 1] = t.keys[lk + t.cnt[ls] - 1]
    t.cnt[ls] = t.cnt[ls] - 1
    t.cnt[s] = t.cnt[s] + 1
    return
  }
  if rs >= 0 && t.cnt[rs] > interior_min() {
    rk := rs * 65
    rc6 := rs * 66
    t.keys[sk + t.cnt[s]] = t.keys[pk + ci]
    fc := t.children[rc6]
    t.children[sc + t.cnt[s] + 1] = fc
    t.parent[fc] = s
    t.cnt[s] = t.cnt[s] + 1
    t.keys[pk + ci] = t.keys[rk]
    mut j := 0
    while j + 1 < t.cnt[rs] {
      t.keys[rk + j] = t.keys[rk + j + 1]
      j += 1
    }
    j = 0
    while j + 1 < t.cnt[rs] + 1 {
      t.children[rc6 + j] = t.children[rc6 + j + 1]
      j += 1
    }
    t.cnt[rs] = t.cnt[rs] - 1
    return
  }
  // Merge into the left sibling if present. The first child instead
  // absorbs its right sibling.
  if ls >= 0 {
    lk := ls * 65
    lc6 := ls * 66
    t.keys[lk + t.cnt[ls]] = t.keys[pk + ci - 1]
    t.cnt[ls] = t.cnt[ls] + 1
    child_offset := t.cnt[ls]
    mut j := 0
    while j < t.cnt[s] {
      t.keys[lk + t.cnt[ls]] = t.keys[sk + j]
      t.cnt[ls] = t.cnt[ls] + 1
      j += 1
    }
    j = 0
    while j < t.cnt[s] + 1 {
      ch := t.children[sc + j]
      t.children[lc6 + child_offset + j] = ch
      t.parent[ch] = ls
      j += 1
    }
    interior_delete(mut t, p, ci - 1)
  } else {
    rk := rs * 65
    rc6 := rs * 66
    t.keys[sk + t.cnt[s]] = t.keys[pk + ci]
    t.cnt[s] = t.cnt[s] + 1
    child_offset := t.cnt[s]
    mut j := 0
    while j < t.cnt[rs] {
      t.keys[sk + t.cnt[s]] = t.keys[rk + j]
      t.cnt[s] = t.cnt[s] + 1
      j += 1
    }
    j = 0
    while j < t.cnt[rs] + 1 {
      ch := t.children[rc6 + j]
      t.children[sc + child_offset + j] = ch
      t.parent[ch] = s
      j += 1
    }
    interior_delete(mut t, p, ci)
  }
  rebalance(mut t, p)
}

fn tree_remove(mut t: Tree, k: Int) -> Bool {
  id := leaf_for(t, k)
  base := id * 65
  i := lower_bound(t, id, k)
  if i >= t.cnt[id] || t.keys[base + i] != k {
    return false
  }
  mut j := i
  while j < t.cnt[id] - 1 {
    t.keys[base + j] = t.keys[base + j + 1]
    t.vals[base + j] = t.vals[base + j + 1]
    j += 1
  }
  t.cnt[id] = t.cnt[id] - 1
  t.len = t.len - 1
  if id == t.root {
    return true
  }
  // Refresh the parent's separator when this right child's first key changes.
  if t.cnt[id] > 0 && i == 0 {
    p := t.parent[id]
    mut child := 0
    while t.children[p * 66 + child] != id {
      child += 1
    }
    if child > 0 {
      t.keys[p * 65 + child - 1] = t.keys[base]
    }
  }
  rebalance(mut t, id)
  true
}
