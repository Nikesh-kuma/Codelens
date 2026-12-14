// A bounded C teaching interpreter. Parse to closures, never host-language eval.
function trace(source, input = "", edits = []) {
  if (source.length > 12000 || input.length > 6000)
    throw Error("Limit source to 12,000 and input to 6,000 characters.");
  const tokens = [],
    funcs = new Map(),
    stack = [],
    heap = [],
    history = [],
    calls = [],
    stdin = input.trim().split(/\s+/).filter(Boolean);
  let line = 1,
    pos = 0,
    current = 1,
    output = "",
    bytes = 0,
    cursor = 0,
    address = 4096,
    steps = 0;
  for (const [s] of source.matchAll(
    /\/\*[^]*?\*\/|\/\/[^\n]*|#\s*include[^\n]*|\s+|"(?:\\.|[^"\\\n])*"|\w+|==|!=|<=|>=|\+\+|--|[+*\/%-]=|&&|\|\||./g,
  )) {
    if (!/^(\s|\/\/|\/\*|#\s*include)/.test(s)) tokens.push({ s, line });
    line += s.split("\n").length - 1;
  }
  const peek = (i = 0) => tokens[pos + i]?.s,
    loc = () => tokens[pos]?.line || line;
  function fail(msg, l = current) {
    const err = Error("Line " + l + " · " + msg);
    err.line = l;
    err.history = history;
    throw err;
  }
  function take(x) {
    if (!peek() || (x && peek() !== x))
      fail(
        "Expected " +
          (x || "an expression") +
          ", found " +
          (peek() || "end of file"),
        loc(),
      );
    return tokens[pos++].s;
  }
  function eat(x) {
    if (peek() !== x) return false;
    pos++;
    return true;
  }
  function name() {
    if (!/^[a-z_]\w*$/i.test(peek() || ""))
      fail("Expected an identifier", loc());
    return take();
  }
  function tick(l) {
    current = l;
    if (++steps > 20000) fail("Step limit reached. Check your loop condition.");
  }
  function int(n) {
    if (!Number.isInteger(n) || n < -2147483648 || n > 2147483647)
      fail("Expected a signed 32-bit integer. Check types and overflow.");
    return n;
  }
  const ptr = (v) => v != null && typeof v === "object";
  const hex = (n) => "0x" + n.toString(16).toUpperCase();
  const fmt = (v) =>
    ptr(v) ? hex(v.base + 4 * v.i) : v === null ? "?" : String(v);
  const active = () => stack.at(-1);
  function snapshot(l, msg, kind = "step", result) {
    tick(l);
    const state = { stack, heap };
    for (const edit of edits.filter((e) => e.step === history.length)) {
      const b = find(edit.base);
      if (b && !b.pointer && edit.i < b.values.length) {
        b.values[edit.i] = int(edit.value);
        msg += " · changed " + b.name + " to " + edit.value;
      }
    }
    const data = JSON.stringify(state);
    bytes += data.length + output.length;
    if (history.length >= 1800 || bytes > 10000000 || output.length > 8192)
      fail(
        "Trace limit reached. Check your loop condition or use smaller input.",
      );
    history.push({
      l,
      msg,
      kind,
      result,
      out: output,
      cursor,
      ...JSON.parse(data),
    });
  }
  function allocate(name, n, pointer = false, array = false) {
    if (int(n) < 1 || n > 128) fail("Use a size between 1 and 128 integers.");
    const block = {
      name,
      base: address,
      pointer,
      array,
      values: Array(n).fill(null),
    };
    address += 4 * (n + 1);
    return block;
  }
  function declare(b) {
    const frame = active();
    if (frame.blocks.slice(frame.scopes.at(-1)).some((v) => v.name === b.name))
      fail("Duplicate declaration of " + b.name);
    frame.blocks.push(b);
    return b;
  }
  function find(base) {
    return (
      heap.find((b) => b.base === base) ||
      stack.flatMap((f) => f.blocks).find((b) => b.base === base)
    );
  }
  function lookup(id) {
    const b = active().blocks.findLast((v) => v.name === id);
    if (!b) fail("Unknown variable " + id + ". Declare it before use.");
    return b;
  }
  function ref(v, delta = 0) {
    if (!ptr(v)) fail("Expected a valid int pointer. Check & and *.");
    const b = find(v.base);
    if (!b) fail("Pointer refers to released memory.");
    const i = v.i + int(delta);
    if (i < 0 || i >= b.values.length)
      fail(
        "Invalid index " +
          i +
          " for " +
          b.name +
          ". Valid range is 0 to " +
          (b.values.length - 1) +
          ".",
      );
    return [b, i];
  }
  function read([b, i]) {
    if (b.values[i] === null)
      fail("Initialise " + b.name + " before reading it.");
    return b.values[i];
  }
  function write([b, i], v) {
    if (b.pointer) {
      if (!ptr(v) && v !== 0)
        fail("Use &variable, an array or NULL for " + b.name);
    } else int(v);
    b.values[i] = v;
    return b.name + (b.array ? "[" + i + "]" : "") + " = " + fmt(v);
  }
  const rank = {
    "||": 1,
    "&&": 2,
    "==": 3,
    "!=": 3,
    "<": 4,
    ">": 4,
    "<=": 4,
    ">=": 4,
    "+": 5,
    "-": 5,
    "*": 6,
    "/": 6,
    "%": 6,
  };
  function calc(a, op, b) {
    if (ptr(a) || ptr(b)) {
      if (op === "==" || op === "!=")
        return +(op === "==" ? fmt(a) === fmt(b) : fmt(a) !== fmt(b));
      if (ptr(a) && (op === "+" || op === "-")) {
        const i = a.i + (op === "+" ? 1 : -1) * int(b);
        if (i < 0 || i > find(a.base)?.values.length)
          fail("Pointer outside its array");
        return { base: a.base, i };
      }
      fail("Unsupported pointer operation");
    }
    int(a);
    int(b);
    if (!b && ["/", "%"].includes(op))
      fail("Division by zero. Check the divisor.");
    return int(
      +{
        "+": a + b,
        "-": a - b,
        "*": a * b,
        "/": Math.trunc(a / b),
        "%": a % b,
        "==": a === b,
        "!=": a !== b,
        "<": a < b,
        ">": a > b,
        "<=": a <= b,
        ">=": a >= b,
      }[op],
    );
  }
  function args() {
    const a = [];
    if (!eat(")")) {
      do {
        a.push(expr());
      } while (eat(","));
      take(")");
    }
    return a;
  }
  function target() {
    if (eat("*")) {
      const p = expr(7);
      return () => ref(p());
    }
    const id = name();
    if (eat("[")) {
      const idx = expr();
      take("]");
      return () => {
        const b = lookup(id);
        return ref(b.array ? { base: b.base, i: 0 } : read([b, 0]), idx());
      };
    }
    return () => {
      const b = lookup(id);
      if (b.array) fail("Use an index for " + id);
      return [b, 0];
    };
  }
  function expr(min = 1) {
    let f;
    const l = loc();
    if (eat("(")) {
      if (peek() === "int" && peek(1) === "*" && peek(2) === ")") {
        pos += 3;
        f = expr(7);
      } else {
        f = expr();
        take(")");
      }
    } else if (eat("-")) {
      const g = expr(7);
      f = () => int(-int(g()));
    } else if (eat("!")) {
      const g = expr(7);
      f = () => +!g();
    } else if (eat("&")) {
      const t = target();
      f = () => {
        const [b, i] = t();
        if (b.pointer) fail("Double pointers are unsupported");
        return { base: b.base, i };
      };
    } else if (peek() === "*" || peek(1) === "[") {
      const t = target();
      f = () => read(t());
    } else if (eat("sizeof")) {
      take("(");
      take("int");
      take(")");
      f = () => 4;
    } else if (eat("NULL")) f = () => 0;
    else if (/^\d+$/.test(peek())) {
      const n = Number(take());
      f = () => int(n);
    } else {
      const id = name();
      if (eat("(")) {
        const a = args();
        f = () =>
          call(
            id,
            a.map((g) => g()),
            l,
          );
      } else
        f = () => {
          const b = lookup(id);
          return b.array ? { base: b.base, i: 0 } : read([b, 0]);
        };
    }
    while (Object.hasOwn(rank, peek()) && rank[peek()] >= min) {
      const op = take(),
        left = f,
        right = expr(rank[op] + 1);
      f = () =>
        op === "&&"
          ? +!!(left() && right())
          : op === "||"
            ? +!!(left() || right())
            : calc(left(), op, right());
    }
    return f;
  }
  function action() {
    const l = loc();
    if (eat("int")) {
      const declarations = [];
      do {
        const pointer = eat("*"),
          id = name(),
          array = eat("[");
        let size,
          init = [];
        if (array) {
          if (pointer) fail("Arrays of pointers are unsupported", l);
          if (peek() !== "]") size = expr();
          take("]");
        }
        if (eat("=")) {
          if (array) {
            take("{");
            do {
              init.push(expr());
            } while (eat(",") && peek() !== "}");
            take("}");
          } else init = [expr()];
        }
        declarations.push(() => {
          const b = declare(
            allocate(
              id,
              array ? (size ? size() : init.length) : 1,
              pointer,
              array,
            ),
          );
          if (init.length > b.values.length) fail("Too many array values");
          if (init.length) {
            if (array) b.values.fill(0);
            init.forEach((v, i) => write([b, i], v()));
          }
          snapshot(
            l,
            id +
              " = " +
              (array
                ? "[" + b.values.map(fmt).join(", ") + "]"
                : fmt(b.values[0])),
          );
        });
      } while (eat(","));
      return () => {
        tick(l);
        for (const run of declarations) run();
      };
    }
    if (peek(1) === "(" && /^[a-z_]\w*$/i.test(peek())) {
      const g = expr();
      return () => {
        tick(l);
        g();
        snapshot(l, "Function call completed");
      };
    }
    const prefix = ["++", "--"].includes(peek()) ? take() : null,
      t = target(),
      op = prefix || take();
    if (!["=", "++", "--", "+=", "-=", "*=", "/=", "%="].includes(op))
      fail("Expected an assignment or increment", l);
    const v = ["++", "--"].includes(op) ? () => 1 : expr();
    return () => {
      tick(l);
      const dest = t(),
        val = v();
      snapshot(l, write(dest, op === "=" ? val : calc(read(dest), op[0], val)));
    };
  }
  function scope(fn) {
    const frame = active();
    frame.scopes.push(frame.blocks.length);
    try {
      return fn();
    } finally {
      frame.blocks.length = frame.scopes.pop();
    }
  }
  function sequence(body) {
    for (const run of body) {
      const r = run();
      if (r) return r;
    }
  }
  function statement(functionBody = false) {
    const l = loc();
    if (eat("{")) {
      const body = [];
      while (!eat("}")) body.push(statement());
      return functionBody
        ? () => sequence(body)
        : () => scope(() => sequence(body));
    }
    if (eat(";"))
      return () => {
        tick(l);
      };
    if (eat("return")) {
      const v = peek() === ";" ? null : expr();
      take(";");
      return () => {
        tick(l);
        const value = v ? int(v()) : undefined;
        snapshot(
          l,
          "Return " + (value ?? "") + " from " + active().id,
          "return",
          value,
        );
        return { value, l };
      };
    }
    if (["break", "continue"].includes(peek())) {
      const flow = take();
      take(";");
      return () => ({ flow });
    }
    if (peek() === "printf" || peek() === "scanf") {
      const scan = take() === "scanf";
      take("(");
      const literal = take();
      if (!literal.startsWith('"')) fail("Use a quoted format string", l);
      const format = literal
        .slice(1, -1)
        .replace(/\\([nt"\\])/g, (_, x) =>
          x === "n" ? "\n" : x === "t" ? "\t" : x,
        );
      const a = [];
      while (eat(",")) a.push(expr());
      take(")");
      take(";");
      if (
        format.replace(/%%|%d/g, "").includes("%") ||
        (format.replaceAll("%%", "").match(/%d/g) || []).length !== a.length
      )
        fail("Use one %d per integer and %% for a percent sign.", l);
      if (scan && format.replace(/%d|\s/g, ""))
        fail("scanf accepts %d and whitespace only.", l);
      return () => {
        tick(l);
        const vals = a.map((g) => g());
        if (scan) {
          for (const p of vals) {
            if (!/^[+-]?\d+$/.test(stdin[cursor] || ""))
              fail(
                "Enter integer " +
                  (cursor + 1) +
                  " in Program input and trace again.",
              );
            snapshot(l, "Read " + write(ref(p), int(Number(stdin[cursor++]))));
          }
        } else {
          output += format.replace(/%%|%d/g, (x) =>
            x === "%%" ? "%" : String(int(vals.shift())),
          );
          snapshot(l, "Write to console");
        }
      };
    }
    if (eat("switch")) {
      take("(");
      const key = expr();
      take(")");
      take("{");
      const cases = [];
      while (!eat("}")) {
        let value = null;
        if (!eat("default")) {
          take("case");
          const sign = eat("-") ? -1 : 1;
          if (!/^\d+$/.test(peek())) fail("Use integer case labels", loc());
          value = sign * Number(take());
        }
        if (cases.some((c) => c.value === value))
          fail("Duplicate switch label", l);
        take(":");
        const body = [];
        while (!["case", "default", "}"].includes(peek()))
          body.push(statement());
        cases.push({ value, body });
      }
      return () =>
        scope(() => {
          tick(l);
          const v = int(key());
          let i = cases.findIndex((c) => c.value === v);
          if (i < 0) i = cases.findIndex((c) => c.value === null);
          snapshot(l, "Switch on " + v);
          for (; i >= 0 && i < cases.length; i++) {
            const r = sequence(cases[i].body);
            if (r?.flow === "break") break;
            if (r) return r;
          }
        });
    }
    if (["if", "while", "for", "do"].includes(peek())) {
      const kind = take();
      let init, update, body, test;
      if (kind === "do") {
        body = statement();
        take("while");
      }
      take("(");
      if (kind === "for") {
        if (peek() !== ";") init = action();
        take(";");
      }
      test = peek() === ";" ? () => 1 : expr();
      if (kind === "for") {
        take(";");
        if (peek() !== ")") update = action();
      }
      take(")");
      if (kind === "do") take(";");
      else body = statement();
      const no = kind === "if" && eat("else") ? statement() : null;
      return () =>
        scope(() => {
          init?.();
          let first = true;
          while (true) {
            tick(l);
            if (!first || kind !== "do") {
              const ok = !!test();
              snapshot(l, kind + " condition is " + ok);
              if (!ok) return no?.();
            }
            first = false;
            const r = body();
            if (kind === "if") return r;
            if (r?.flow === "break") return;
            if (r && !r.flow) return r;
            update?.();
          }
        });
    }
    const a = action();
    take(";");
    return a;
  }
  while (peek()) {
    const l = loc(),
      isVoid = eat("void");
    if (!isVoid) take("int");
    const id = name();
    take("(");
    const params = [];
    if (!eat(")")) {
      if (!eat("void"))
        do {
          take("int");
          let pointer = eat("*");
          const key = peek() === "," || peek() === ")" ? null : name();
          if (eat("[")) {
            if (peek() !== "]") take();
            take("]");
            pointer = true;
          }
          params.push({ key, pointer });
        } while (eat(","));
      take(")");
    }
    if (eat(";")) continue;
    if (params.some((p) => !p.key) || funcs.has(id) || peek() !== "{")
      fail("Check function definition for " + id, l);
    funcs.set(id, { l, isVoid, params, run: statement(true) });
  }
  function call(id, values, l) {
    tick(l);
    if (id === "malloc" || id === "calloc") {
      const n = id === "malloc" ? values[0] : values[0] * values[1];
      if (
        values.length !== (id === "malloc" ? 1 : 2) ||
        !Number.isInteger(n / 4)
      )
        fail("Allocate a multiple of sizeof(int).");
      const b = allocate("heap " + hex(address), n / 4, false, true);
      if (id === "calloc") b.values.fill(0);
      heap.push(b);
      snapshot(l, "Allocate " + n + " bytes");
      return { base: b.base, i: 0 };
    }
    if (id === "free") {
      if (values.length !== 1) fail("free takes one pointer.");
      if (values[0] === 0) return;
      const k = heap.findIndex(
        (b) => b.base === values[0]?.base && values[0].i === 0,
      );
      if (k < 0)
        fail("Invalid free. Check for a double free or a non-heap pointer.");
      heap.splice(k, 1);
      snapshot(l, "Release heap memory");
      return;
    }
    const fn = funcs.get(id);
    if (!fn || fn.params.length !== values.length)
      fail("Check definition and arguments of " + id);
    if (stack.length >= 40)
      fail("40 active calls. Check the recursive base case.");
    const node = {
      label: id + "(" + values.map(fmt).join(", ") + ")",
      parent: active()?.uid,
      start: history.length,
      depth: stack.length,
    };
    const uid = calls.push(node) - 1;
    stack.push({ id, uid, blocks: [], scopes: [0] });
    fn.params.forEach(({ key, pointer }, i) =>
      write([declare(allocate(key, 1, pointer)), 0], values[i]),
    );
    snapshot(fn.l, "Enter " + node.label, "call");
    const r = fn.run();
    if (r?.flow) fail(r.flow + " outside loop or switch");
    if (fn.isVoid && r?.value !== undefined)
      fail("A void function cannot return a value.", r.l);
    if (!fn.isVoid && r?.value === undefined && id !== "main")
      fail("Missing return in " + id, fn.l);
    const value = fn.isVoid ? undefined : (r?.value ?? 0);
    node.end = history.length - (r ? 1 : 0);
    node.value = value;
    if (!r)
      snapshot(
        r?.l || fn.l,
        "Return " + (value ?? "") + " from " + id,
        "return",
        value,
      );
    stack.pop();
    current = l;
    return value;
  }
  history.calls = calls;
  if (!funcs.has("main")) fail("Add an int main(void) function.", 1);
  const result = call("main", [], 1);
  snapshot(
    0,
    "Finished · exit " +
      result +
      (heap.length ? " · " + heap.length + " unreleased allocation(s)" : ""),
    "exit",
  );
  return history;
}
if (typeof module !== "undefined") module.exports = trace;
