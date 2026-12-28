/-- Model the arena index and allocated length in bench_btree.osp:
  four header cells, then 200 cells per node. This theorem assumes the
  node id and slot are in bounds. It does not prove those preconditions
  or model finite-width arithmetic and the storage bridge. -/
theorem arena_index_lt_capacity (node nodeCapacity slot : Nat)
    (nodeValid : node < nodeCapacity) (slotValid : slot < 200) :
    (4 + node * 200) + slot < 4 + nodeCapacity * 200 := by
  rw [Nat.add_assoc]

  apply Nat.add_lt_add_left
  have nextNode : (node + 1) * 200 ≤ nodeCapacity * 200 :=
    Nat.mul_le_mul_right 200 nodeValid
  rw [Nat.succ_mul] at nextNode
  exact Nat.lt_of_lt_of_le (Nat.add_lt_add_left slotValid (node * 200)) nextNode

#print axioms arena_index_lt_capacity
