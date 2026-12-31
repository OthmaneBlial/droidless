# Java collection behavior

The [Blood implementation](../runtime/src/collections.blood) handles selected Java collection descriptors for APK code. A collection, its members and any retained iterator use the same guest handles as objects allocated by DEX. Equality, ordering and hashing can call guest methods. A thrown guest exception must return to the correct caller.

| Contract | Check |
|:--|:--|
| Lists and snapshots | Indexed changes, order, duplicate and null elements, read-only views and iterator lifetime |
| Sets and maps | Equality, replacement, copying, key and value reachability, Hashtable monitor behavior, identity maps and map-backed set removal |
| Queues | ArrayDeque FIFO operations, FIFO order, capacity, immediate results and [cooperative waits](threading.md) |
| Arrays | [Overlap, array-backed lists, sorting](../runtime/src/java_arrays.blood) and comparator failure |
| Weak references | [Collection](../runtime/src/heap.blood) preserves reachable objects and clears released referents |

The guest API is bounded. An unsupported overload reports its full descriptor. Do not rely on implementation-specific map iteration order or full concurrent collection behavior.

## Reproduce

```sh
python3 tools/check-contract.py collections
(cd runtime && blood test --frozen --release)
```

The first command launches [the authored APK](../examples/collections/) and requires **Collections passed**. The second runs [VM tests](../runtime/src/vm_tests.blood) that invoke further guest methods and force collection between calls. They check that a retained iterator keeps its owner alive, a map keeps its key and value, a weak reference clears and a comparator's mutation survives the failing sort.

These are fixture results. The [public matrix](../compatibility/README.md) records complete app interactions separately.
