// The same tagged words and 64-byte Exchange used by interpreter/blood.rs.
const REF = 1n << 32n;
const FRAME = 64 + 16 * 8;
const LIMIT = 128;
const faults = [
  'Blood trap', 'unsupported DEX opcode', 'truncated instruction', 'invalid register',
  'word type mismatch', 'invalid invoke arguments', 'move-result width mismatch',
  'branch out of bounds',
];
const hex = n => n.toString(16).padStart(4, '0');
const key = m => m.class + '->' + m.name + '(' + m.parameters.join('') + ')' + m.returns;

async function module(name) {
  const {instance} = await WebAssembly.instantiateStreaming(fetch(name));
  instance.exports.__wasm_call_ctors?.();
  return instance.exports;
}

export async function openApk(file) {
  if (file.size !== 24317) throw Error('Choose the original Simple Calculator 1.0 APK (24,317 bytes).');
  const bytes = await file.arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const digest = Array.from(hash, b => b.toString(16).padStart(2, '0')).join('');
  if (digest !== '7c1adc93607c8511a3abd379f74765747d2ae72fb70c4ff5c471f13e94b98921') {
    throw Error('SHA-256 mismatch. The APK was not executed.');
  }
  const [loader, blood] = await Promise.all([module('apk.wasm'), module('dex.wasm')]);
  const input = loader.apk_input(bytes.byteLength);
  if (!input) throw Error('APK input exceeds the loader limit.');
  new Uint8Array(loader.memory.buffer, input, bytes.byteLength).set(new Uint8Array(bytes));
  const output = loader.apk_decode();
  const text = new TextDecoder().decode(new Uint8Array(loader.memory.buffer,
    Number(output & 0xffffffffn), Number(output >> 32n)));
  if (!text.startsWith('{')) throw Error(text);
  return launch(JSON.parse(text), blood);
}

function launch({activity, dex, layouts}, blood) {
  const owner = 'L' + activity.replaceAll('.', '/') + ';';
  const methods = new Map();
  const names = dex.methods.map(key);
  // Allocate before taking views. dex_run itself never allocates or grows memory.
  const stack = blood.blood_alloc(FRAME * LIMIT, 16);
  if (!stack) throw Error('Cannot allocate Blood frames.');
  for (const cls of dex.classes) {
    for (const {index, code} of cls.methods) {
      if (!code) throw Error('Unsupported native or abstract method ' + names[index]);
      const addr = blood.blood_alloc(code.instructions.length * 2, 16);
      if (!addr) throw Error('Cannot allocate DEX code.');
      new Uint16Array(blood.memory.buffer, addr, code.instructions.length).set(code.instructions);
      methods.set(names[index], {...code, addr});
    }
  }

  const heap = new Map();
  const views = new Map();
  let next = REF;
  function alloc(type, value) {
    if (heap.size >= 1_000_000) throw Error('Guest heap limit exceeded.');
    heap.set(++next, {type, value});
    return next;
  }
  function object(id) {
    if (!heap.has(id)) throw Error('Invalid guest reference ' + id);
    return heap.get(id);
  }
  const self = alloc(owner);
  object(self).fields = new Map();
  const string = s => alloc('Ljava/lang/String;', s);
  const bytes = new DataView(new ArrayBuffer(8));
  function wide(n) {
    bytes.setFloat64(0, n, true);
    return [BigInt(bytes.getUint32(0, true)), BigInt(bytes.getUint32(4, true))];
  }
  function double(lo, hi) {
    bytes.setUint32(0, Number(lo), true);
    bytes.setUint32(4, Number(hi), true);
    return bytes.getFloat64(0, true);
  }
  function inflate(node) {
    if (!node) throw Error('Missing layout resource.');
    if (node.name === 'Button' || node.name === 'TextView') {
      const id = node.attributes.id.data;
      const ref = alloc('Landroid/widget/' + node.name + ';', node.attributes.text.text);
      views.set(id, ref);
    } else if (!['LinearLayout', 'TableLayout', 'TableRow'].includes(node.name)) {
      throw Error('Unsupported widget ' + node.name);
    }
    node.children.forEach(inflate);
  }

  // Only framework methods live here. Guest calls are resolved first.
  function framework(name, [a, b]) {
    switch (name) {
      case 'Landroid/app/Activity;-><init>()V':
      case 'Landroid/app/Activity;->onCreate(Landroid/os/Bundle;)V': return [];
      case 'Landroid/app/Activity;->setContentView(I)V': inflate(layouts[b]); return [];
      case 'Landroid/app/Activity;->findViewById(I)Landroid/view/View;': return [views.get(Number(b)) ?? 0n];
      case 'Landroid/widget/Button;->setOnClickListener(Landroid/view/View$OnClickListener;)V':
        object(a).listener = b;
        return [];
      case 'Landroid/widget/Button;->getText()Ljava/lang/CharSequence;':
      case 'Landroid/widget/TextView;->getText()Ljava/lang/CharSequence;': return [string(object(a).value)];
      case 'Landroid/widget/TextView;->setText(Ljava/lang/CharSequence;)V':
        object(a).value = b ? object(b).value : '';
        return [];
      case 'Landroid/widget/TextView;->append(Ljava/lang/CharSequence;)V':
        if (object(a).value.length + object(b).value.length > 1 << 20) throw Error('Text limit exceeded.');
        object(a).value += object(b).value;
        return [];
      case 'Ljava/lang/CharSequence;->toString()Ljava/lang/String;': return [a];
      case 'Ljava/lang/String;->equals(Ljava/lang/Object;)Z': return [BigInt(object(a).value === object(b).value)];
      case 'Ljava/lang/String;->contains(Ljava/lang/CharSequence;)Z':
        return [BigInt(object(a).value.includes(object(b).value))];
      case 'Ljava/lang/Double;->parseDouble(Ljava/lang/String;)D': {
        const s = object(a).value;
        if (!s || Number.isNaN(Number(s))) throw Error('Invalid decimal input');
        return wide(Number(s));
      }
      case 'Ljava/lang/Double;->valueOf(D)Ljava/lang/Double;':
        return [alloc('Ljava/lang/Double;', double(a, b))];
      case 'Ljava/lang/Double;->doubleValue()D': return wide(object(a).value);
      case 'Ljava/lang/Double;->isNaN(D)Z': return [BigInt(Number.isNaN(double(a, b)))];
      case 'Ljava/lang/Double;->toString(D)Ljava/lang/String;': {
        const value = double(a, b);
        if (!Number.isFinite(value)) return [string(String(value))];
        // Match the native java_double bridge's plain notation even below 1e-6.
        const text = value.toLocaleString('en-US', {useGrouping: false, maximumSignificantDigits: 21});
        return [string(text.includes('.') ? text : text + '.0')];
      }
      case 'Ljava/lang/Long;->toString(J)Ljava/lang/String;': return [string(String(BigInt.asIntN(64, a | (b << 32n))))];
      default: throw Error('Unsupported API ' + name);
    }
  }

  const trace = [];
  let instructions = 0;
  function invoke(name, args, depth = 0) {
    const code = methods.get(name);
    if (!code) {
      const declared = dex.classes.find(c => name.startsWith(c.name + '->'));
      return framework(declared ? declared.super_class + name.slice(declared.name.length) : name, args);
    }
    if (depth >= LIMIT || code.registers > 16 || args.length !== code.ins || code.handlers.length) {
      throw Error('Unsupported DEX frame ' + name);
    }
    const base = stack + depth * FRAME;
    const memory = blood.memory.buffer;
    const state = new Uint32Array(memory, base, 6);
    const words = new BigUint64Array(memory, base + 24, 5);
    const regs = new BigUint64Array(memory, base + 64, code.registers);
    regs.fill(0n);
    regs.set(args, regs.length - args.length);
    state.fill(0);
    for (;;) {
      if (trace.length >= 5_000_000) throw Error('Instruction budget exceeded.');
      const pc = state[0];
      const event = blood.dex_run(code.addr, code.instructions.length, base + 64, regs.length, base, 1);
      const [, at, steps, index, dest, count] = state;
      if (event <= 0) throw Error(faults[-event] + ' at ' + name + ' PC 0x' + hex(at));
      instructions += steps;
      trace.push(name + ' ' + hex(pc) + ': ' + hex(code.instructions[pc]) + '\n');
      switch (event) {
        case 1: break;
        case 2: return words.slice(0, count);
        case 3: regs[dest] = string(dex.strings[index]); break;
        case 4:
          if (words[0] && object(words[0]).type !== dex.types[index]) throw Error('Invalid cast to ' + dex.types[index]);
          break;
        case 5:
        case 6: {
          const receiver = object(words[0]);
          if (receiver.type !== dex.fields[index].class || !receiver.fields) throw Error('Invalid field receiver');
          if (event === 5) regs[dest] = receiver.fields.get(index) ?? 0n;
          else receiver.fields.set(index, words[1]);
          break;
        }
        case 7:
        case 8: {
          const target = dex.methods[index];
          let callee = names[index];
          if (event === 8) {
            const virtual = object(words[0]).type + callee.slice(target.class.length);
            if (methods.has(virtual)) callee = virtual;
          }
          const result = invoke(callee, words.slice(0, count), depth + 1);
          state[5] = result.length;
          words.set(result);
          break;
        }
        default: throw Error('Invalid Blood event ' + event);
      }
    }
  }

  invoke(owner + '-><init>()V', [self]);
  invoke(owner + '->onCreate(Landroid/os/Bundle;)V', [self, 0n]);
  const controls = Array.from(views, ([id, ref]) => ({id, ref, view: object(ref)}));
  return {
    activity, controls, trace,
    get instructions() { return instructions; },
    click(ref) {
      const listener = object(ref).listener;
      if (!listener) throw Error('No DEX click listener registered.');
      trace.length = 0;
      invoke(object(listener).type + '->onClick(Landroid/view/View;)V', [listener, ref]);
      // This profile has one Activity, flat fields, immutable strings and boxed doubles.
      const roots = new Set([self, ...views.values(), ...object(self).fields.values()]);
      for (const handle of heap.keys()) if (!roots.has(handle)) heap.delete(handle);
    },
  };
}
