# Reflection inside an APK

[Class lookup](../runtime/src/reflection.blood) works with the APK's descriptor table and selected platform types. Class objects, fields, methods, constructors and annotations are guest objects. A string supplied to `Class.forName` cannot open a host library.

- [Type resolution](../runtime/src/types.blood) accounts for primitive descriptors, reference and array component types, parents and interfaces. Static access initializes the declaring class. The SDK field read through an alias resolves to 21.
- [Member lookup](../runtime/src/members.blood) distinguishes declared fields from inherited fields. Calls check arity, argument compatibility and the supported access rules. Selected primitive values can be unboxed on input and boxed on return.
- A reflected guest call enters the [DEX interpreter](dex-vm.md). A constructor can run application code and throw. [Runtime annotations](../runtime/src/annotations.blood) are decoded from DEX metadata.
- Dynamic loading, unrestricted Java reflection, general proxies and arbitrary framework internals are outside this subset. The first unsupported method signature is an error.

## Evidence

```sh
python3 tools/check-contract.py reflection
(cd runtime && blood test --frozen --release)
```

The [compiled reflection fixture](../examples/reflection/) must display **Reflection passed**. The [VM tests](../runtime/src/vm_tests.blood) also check initialization, public access, aliases, primitive arguments, annotations, declared fields and failure propagation. The [Notepad replay](../tools/compatibility.py) exercises registration and invocation on the APK's event bus.
