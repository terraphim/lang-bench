//! Flat struct-of-arrays B+ tree with fanout 64 and linked leaves.

pub const BT_FAN: usize = 64;
pub const BT_LEAF_MIN: usize = 32;
pub const BT_INTERIOR_MIN: usize = 31;
pub const BT_KS: usize = 65;
pub const BT_CS: usize = 66;
pub const BT_NIL: usize = usize::MAX;

pub struct Tree {
    keys: Vec<i64>,
    vals: Vec<u64>,
    kids: Vec<usize>,
    cnt: Vec<usize>,
    leaf: Vec<bool>,
    next: Vec<usize>,
    prev: Vec<usize>,
    parent: Vec<usize>,
    root: usize,
    len: usize,
}

impl Tree {
    pub fn new() -> Tree {
        let mut tree = Tree {
            keys: Vec::new(),
            vals: Vec::new(),
            kids: Vec::new(),
            cnt: Vec::new(),
            leaf: Vec::new(),
            next: Vec::new(),
            prev: Vec::new(),
            parent: Vec::new(),
            root: 0,
            len: 0,
        };
        tree.root = tree.new_node(true, BT_NIL);
        tree
    }

    fn new_node(&mut self, is_leaf: bool, parent: usize) -> usize {
        let id = self.cnt.len();
        self.keys.resize(self.keys.len() + BT_KS, 0);
        self.vals.resize(self.vals.len() + BT_KS, 0);
        self.kids.resize(self.kids.len() + BT_CS, 0);
        self.cnt.push(0);
        self.leaf.push(is_leaf);
        self.next.push(BT_NIL);
        self.prev.push(BT_NIL);
        self.parent.push(parent);
        id
    }

    pub fn len(&self) -> usize {
        self.len
    }

    pub fn leftmost(&self) -> usize {
        let mut id = self.root;
        while !self.leaf[id] {
            id = self.kids[id * BT_CS];
        }
        id
    }

    pub fn leaf_next(&self, leaf: usize) -> usize {
        self.next[leaf]
    }

    pub fn leaf_count(&self, leaf: usize) -> usize {
        self.cnt[leaf]
    }

    pub fn leaf_key(&self, leaf: usize, index: usize) -> i64 {
        self.keys[leaf * BT_KS + index]
    }

    pub fn leaf_value(&self, leaf: usize, index: usize) -> u64 {
        self.vals[leaf * BT_KS + index]
    }

    fn leaf_for(&self, key: i64) -> usize {
        let mut id = self.root;
        while !self.leaf[id] {
            let base = id * BT_KS;
            let count = self.cnt[id];
            let mut i = 0;
            while i < count && key >= self.keys[base + i] {
                i += 1;
            }
            id = self.kids[id * BT_CS + i];
        }
        id
    }

    fn lower_bound(&self, id: usize, key: i64) -> usize {
        let base = id * BT_KS;
        let count = self.cnt[id];
        let mut i = 0;
        while i < count && self.keys[base + i] < key {
            i += 1;
        }
        i
    }

    pub fn get(&self, key: i64) -> Option<u64> {
        let id = self.leaf_for(key);
        let i = self.lower_bound(id, key);
        if i < self.cnt[id] && self.keys[id * BT_KS + i] == key {
            Some(self.vals[id * BT_KS + i])
        } else {
            None
        }
    }

    /// Inserts a separator and right child, splitting interiors as required.
    fn parent_insert(&mut self, left: usize, separator: i64, right: usize) {
        if left == self.root {
            let new_root = self.new_node(false, BT_NIL);
            self.keys[new_root * BT_KS] = separator;
            self.kids[new_root * BT_CS] = left;
            self.kids[new_root * BT_CS + 1] = right;
            self.cnt[new_root] = 1;
            self.parent[left] = new_root;
            self.parent[right] = new_root;
            self.root = new_root;
            return;
        }
        let parent = self.parent[left];
        let pk = parent * BT_KS;
        let pc = parent * BT_CS;
        let mut child_index = 0;
        while child_index <= self.cnt[parent] && self.kids[pc + child_index] != left {
            child_index += 1;
        }
        let mut i = self.cnt[parent];
        while i > child_index {
            self.keys[pk + i] = self.keys[pk + i - 1];
            i -= 1;
        }
        i = self.cnt[parent] + 1;
        while i > child_index + 1 {
            self.kids[pc + i] = self.kids[pc + i - 1];
            i -= 1;
        }
        self.keys[pk + child_index] = separator;
        self.kids[pc + child_index + 1] = right;
        self.parent[right] = parent;
        self.cnt[parent] += 1;
        if self.cnt[parent] <= BT_FAN - 1 {
            return;
        }

        let right_node = self.new_node(false, self.parent[parent]);
        let mid = BT_FAN / 2;
        let up = self.keys[pk + mid];
        let mut right_count = 0;
        for j in (mid + 1)..BT_FAN {
            self.keys[right_node * BT_KS + right_count] = self.keys[pk + j];
            right_count += 1;
        }
        for j in (mid + 1)..(BT_FAN + 1) {
            let child = self.kids[pc + j];
            self.kids[right_node * BT_CS + (j - mid - 1)] = child;
            self.parent[child] = right_node;
        }
        self.cnt[right_node] = right_count;
        self.cnt[parent] = mid;
        self.parent_insert(parent, up, right_node);
    }

    /// Returns true for a new key and false when an existing value is replaced.
    pub fn insert(&mut self, key: i64, value: u64) -> bool {
        let id = self.leaf_for(key);
        let base = id * BT_KS;
        let i = self.lower_bound(id, key);
        if i < self.cnt[id] && self.keys[base + i] == key {
            self.vals[base + i] = value;
            return false;
        }
        let mut j = self.cnt[id];
        while j > i {
            self.keys[base + j] = self.keys[base + j - 1];
            self.vals[base + j] = self.vals[base + j - 1];
            j -= 1;
        }
        self.keys[base + i] = key;
        self.vals[base + i] = value;
        self.cnt[id] += 1;
        self.len += 1;
        if self.cnt[id] <= BT_FAN {
            return true;
        }

        let right = self.new_node(true, self.parent[id]);
        let right_base = right * BT_KS;
        let half = BT_FAN / 2;
        for slot in half..(BT_FAN + 1) {
            self.keys[right_base + slot - half] = self.keys[base + slot];
            self.vals[right_base + slot - half] = self.vals[base + slot];
        }
        self.cnt[right] = BT_FAN + 1 - half;
        self.cnt[id] = half;
        self.next[right] = self.next[id];
        self.prev[right] = id;
        self.next[id] = right;
        if self.next[right] != BT_NIL {
            self.prev[self.next[right]] = right;
        }
        self.parent_insert(id, self.keys[right_base], right);
        true
    }

    fn interior_delete(&mut self, node: usize, index: usize) {
        let sk = node * BT_KS;
        let sc = node * BT_CS;
        let mut j = index;
        while j + 1 < self.cnt[node] {
            self.keys[sk + j] = self.keys[sk + j + 1];
            j += 1;
        }
        j = index + 1;
        while j < self.cnt[node] {
            self.kids[sc + j] = self.kids[sc + j + 1];
            j += 1;
        }
        self.cnt[node] -= 1;
    }

    fn rebalance(&mut self, node: usize) {
        if node == self.root {
            if !self.leaf[node] && self.cnt[node] == 0 {
                let new_root = self.kids[node * BT_CS];
                self.root = new_root;
                self.parent[new_root] = BT_NIL;
            }
            return;
        }
        let minimum = if self.leaf[node] { BT_LEAF_MIN } else { BT_INTERIOR_MIN };
        if self.cnt[node] >= minimum {
            return;
        }
        let parent = self.parent[node];
        let pk = parent * BT_KS;
        let pc = parent * BT_CS;
        let mut child_index = 0;
        while self.kids[pc + child_index] != node {
            child_index += 1;
        }
        let left_sibling = if child_index > 0 { self.kids[pc + child_index - 1] } else { BT_NIL };
        let right_sibling = if child_index < self.cnt[parent] { self.kids[pc + child_index + 1] } else { BT_NIL };
        let sk = node * BT_KS;
        let sc = node * BT_CS;

        if self.leaf[node] {
            if left_sibling != BT_NIL && self.cnt[left_sibling] > BT_LEAF_MIN {
                let lk = left_sibling * BT_KS;
                let mut j = self.cnt[node];
                while j > 0 {
                    self.keys[sk + j] = self.keys[sk + j - 1];
                    self.vals[sk + j] = self.vals[sk + j - 1];
                    j -= 1;
                }
                self.keys[sk] = self.keys[lk + self.cnt[left_sibling] - 1];
                self.vals[sk] = self.vals[lk + self.cnt[left_sibling] - 1];
                self.cnt[left_sibling] -= 1;
                self.cnt[node] += 1;
                self.keys[pk + child_index - 1] = self.keys[sk];
                return;
            }
            if right_sibling != BT_NIL && self.cnt[right_sibling] > BT_LEAF_MIN {
                let rk = right_sibling * BT_KS;
                self.keys[sk + self.cnt[node]] = self.keys[rk];
                self.vals[sk + self.cnt[node]] = self.vals[rk];
                self.cnt[node] += 1;
                let mut j = 0;
                while j + 1 < self.cnt[right_sibling] {
                    self.keys[rk + j] = self.keys[rk + j + 1];
                    self.vals[rk + j] = self.vals[rk + j + 1];
                    j += 1;
                }
                self.cnt[right_sibling] -= 1;
                self.keys[pk + child_index] = self.keys[rk];
                return;
            }
            if left_sibling != BT_NIL {
                let lk = left_sibling * BT_KS;
                for j in 0..self.cnt[node] {
                    self.keys[lk + self.cnt[left_sibling]] = self.keys[sk + j];
                    self.vals[lk + self.cnt[left_sibling]] = self.vals[sk + j];
                    self.cnt[left_sibling] += 1;
                }
                self.next[left_sibling] = self.next[node];
                if self.next[node] != BT_NIL {
                    self.prev[self.next[node]] = left_sibling;
                }
                self.interior_delete(parent, child_index - 1);
            } else {
                let rk = right_sibling * BT_KS;
                for j in 0..self.cnt[right_sibling] {
                    self.keys[sk + self.cnt[node]] = self.keys[rk + j];
                    self.vals[sk + self.cnt[node]] = self.vals[rk + j];
                    self.cnt[node] += 1;
                }
                self.next[node] = self.next[right_sibling];
                if self.next[right_sibling] != BT_NIL {
                    self.prev[self.next[right_sibling]] = node;
                }
                self.interior_delete(parent, child_index);
            }
            self.rebalance(parent);
            return;
        }

        if left_sibling != BT_NIL && self.cnt[left_sibling] > BT_INTERIOR_MIN {
            let lk = left_sibling * BT_KS;
            let mut j = self.cnt[node];
            while j > 0 {
                self.keys[sk + j] = self.keys[sk + j - 1];
                j -= 1;
            }
            j = self.cnt[node] + 1;
            while j > 0 {
                self.kids[sc + j] = self.kids[sc + j - 1];
                j -= 1;
            }
            self.keys[sk] = self.keys[pk + child_index - 1];
            let child = self.kids[left_sibling * BT_CS + self.cnt[left_sibling]];
            self.kids[sc] = child;
            self.parent[child] = node;
            self.keys[pk + child_index - 1] = self.keys[lk + self.cnt[left_sibling] - 1];
            self.cnt[left_sibling] -= 1;
            self.cnt[node] += 1;
            return;
        }
        if right_sibling != BT_NIL && self.cnt[right_sibling] > BT_INTERIOR_MIN {
            let rk = right_sibling * BT_KS;
            let rc = right_sibling * BT_CS;
            self.keys[sk + self.cnt[node]] = self.keys[pk + child_index];
            let first_child = self.kids[rc];
            self.kids[sc + self.cnt[node] + 1] = first_child;
            self.parent[first_child] = node;
            self.cnt[node] += 1;
            self.keys[pk + child_index] = self.keys[rk];
            let mut j = 0;
            while j + 1 < self.cnt[right_sibling] {
                self.keys[rk + j] = self.keys[rk + j + 1];
                j += 1;
            }
            j = 0;
            while j + 1 < self.cnt[right_sibling] + 1 {
                self.kids[rc + j] = self.kids[rc + j + 1];
                j += 1;
            }
            self.cnt[right_sibling] -= 1;
            return;
        }
        if left_sibling != BT_NIL {
            let lk = left_sibling * BT_KS;
            let lcbase = left_sibling * BT_CS;
            self.keys[lk + self.cnt[left_sibling]] = self.keys[pk + child_index - 1];
            self.cnt[left_sibling] += 1;
            let child_offset = self.cnt[left_sibling];
            for j in 0..self.cnt[node] {
                self.keys[lk + self.cnt[left_sibling]] = self.keys[sk + j];
                self.cnt[left_sibling] += 1;
            }
            for j in 0..(self.cnt[node] + 1) {
                let child = self.kids[sc + j];
                self.kids[lcbase + child_offset + j] = child;
                self.parent[child] = left_sibling;
            }
            self.interior_delete(parent, child_index - 1);
        } else {
            let rk = right_sibling * BT_KS;
            let rc = right_sibling * BT_CS;
            self.keys[sk + self.cnt[node]] = self.keys[pk + child_index];
            self.cnt[node] += 1;
            let child_offset = self.cnt[node];
            for j in 0..self.cnt[right_sibling] {
                self.keys[sk + self.cnt[node]] = self.keys[rk + j];
                self.cnt[node] += 1;
            }
            for j in 0..(self.cnt[right_sibling] + 1) {
                let child = self.kids[rc + j];
                self.kids[sc + child_offset + j] = child;
                self.parent[child] = node;
            }
            self.interior_delete(parent, child_index);
        }
        self.rebalance(parent);
    }

    pub fn remove(&mut self, key: i64) -> bool {
        let id = self.leaf_for(key);
        let base = id * BT_KS;
        let i = self.lower_bound(id, key);
        if i >= self.cnt[id] || self.keys[base + i] != key {
            return false;
        }
        for j in i..(self.cnt[id] - 1) {
            self.keys[base + j] = self.keys[base + j + 1];
            self.vals[base + j] = self.vals[base + j + 1];
        }
        self.cnt[id] -= 1;
        self.len -= 1;
        if id == self.root {
            return true;
        }
        if self.cnt[id] > 0 && i == 0 {
            let parent = self.parent[id];
            let mut child = 0;
            while self.kids[parent * BT_CS + child] != id {
                child += 1;
            }
            if child > 0 {
                self.keys[parent * BT_KS + child - 1] = self.keys[base];
            }
        }
        self.rebalance(id);
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn check_order(tree: &Tree, expected: usize) {
        let mut leaf = tree.leftmost();
        let mut entries = 0;
        let mut last = -1;
        while leaf != BT_NIL {
            for i in 0..tree.leaf_count(leaf) {
                let key = tree.leaf_key(leaf, i);
                assert!(entries == 0 || key > last);
                last = key;
                entries += 1;
            }
            leaf = tree.leaf_next(leaf);
        }
        assert_eq!(entries, expected);
        assert_eq!(tree.len(), expected);
    }

    #[test]
    fn ordered_insert_lookup_remove_walk() {
        let mut tree = Tree::new();
        for i in 0..300u64 {
            let key = ((i * 37) % 211) as i64;
            tree.insert(key, i + 1);
        }
        check_order(&tree, 211);
        assert!(tree.get(37).is_some());
        assert!(tree.remove(37));
        assert!(!tree.remove(37));
        check_order(&tree, 210);
    }

    #[test]
    fn churn_keeps_membership_and_ordered_leaves() {
        let mut tree = Tree::new();
        for i in 0..2000u64 {
            assert!(tree.insert(((i * 37) % 2000) as i64, i + 1));
        }
        for i in 0..2000 {
            assert!(tree.get(i).is_some());
        }
        let mut removed = 0;
        for i in 0..2000 {
            if i % 3 == 0 {
                assert!(tree.remove(i));
                removed += 1;
            }
        }
        for i in 0..2000 {
            assert_eq!(tree.get(i).is_some(), i % 3 != 0);
        }
        check_order(&tree, 2000 - removed);
    }
}
