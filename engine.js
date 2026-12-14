// Parse into closures. The interpreter never evaluates user text as JavaScript.
function trace(source) {
  if (source.length > 8000) throw Error("Limit source to 8,000 characters");
  const tokens = [];
  let line = 1;
  for (const [s] of source.matchAll(
    /\/\*[\s\S]*?\*\/|\/\/[^\n]*|#include[^\n]*|\s+|"[^"\n]*"|\w+|==|!=|<=|>=|\+\+|--|\+=|-=|./g,
  )) {
    if (!/^(\s|\/\/|\/\*|#)/.test(s)) tokens.push({ s, line });
    line += s.split("\n").length - 1;
  }
  let pos = 0,
    steps = 0,
    out = "",
    current = 1;
  const funcs = new Map(),
    stack = [],
    history = [];
  const peek = () => tokens[pos]?.s,
    loc = () => tokens[pos]?.line || line;
  function fail(msg, l = loc()) {
    throw Error("Line " + l + " · " + msg);
  }
  function take(x) {
    if (!peek() || (x && peek() != x))
      fail(
        "Expected " +
          (x || "an expression") +
          ", found " +
          (peek() || "end of file"),
      );
    return tokens[pos++].s;
  }
  function eat(x) {
    if (peek() === x) {
      pos++;
      return true;
    }
    return false;
  }
  function name() {
    if (!/^[a-z_]\w*$/i.test(peek() || "")) fail("Expected a name");
    return take();
  }
  let traceBytes = 0;
  function snap(l, msg) {
    const data = JSON.stringify(stack);
    traceBytes += data.length;
    if (traceBytes > 6000000)
      fail("Trace too large. Reduce the array or loop size.", l);
    if (history.length >= 1200 || out.length > 4096)
      fail("Trace limit reached. Check your loop conditions.", l);
    history.push({ l, msg, out, stack: JSON.parse(data) });
  }
  function tick(l) {
    current = l;
    if (++steps > 10000) fail("Too many steps. Check for an endless loop.", l);
  }
  function ref(id, index, env) {
    const arr = env[id];
    if (arr === undefined) fail("Unknown variable " + id, current);
    if (!index) {
      if (Array.isArray(arr)) fail("Use an array index", current);
      return [env, id];
    }
    const i = index(env);
    if (!Array.isArray(arr) || i < 0 || i >= arr.length)
      fail("Invalid index " + i + " for " + id, current);
    return [arr, i];
  }
  const rank = {
    "==": 1,
    "!=": 1,
    "<": 2,
    ">": 2,
    "<=": 2,
    ">=": 2,
    "+": 3,
    "-": 3,
    "*": 4,
    "/": 4,
    "%": 4,
  };
  function calc(a, op, b) {
    if (!b && ["/", "%"].includes(op)) fail("Division by zero", current);
    const v = {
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
    }[op];
    if (!Number.isSafeInteger(+v)) fail("Integer outside safe range", current);
    return +v;
  }
  function index() {
    if (eat("[")) {
      let i = expr();
      take("]");
      return i;
    }
  }
  function args() {
    let list = [];
    if (!eat(")")) {
      do {
        list.push(expr());
      } while (eat(","));
      take(")");
    }
    return list;
  }
  function expr(min = 1) {
    let f,
      l = loc();
    if (eat("(")) {
      f = expr();
      take(")");
    } else if (eat("-")) {
      let g = expr(5);
      f = (e) => -g(e);
    } else if (/^\d+$/.test(peek())) {
      const n = Number(take());
      if (!Number.isSafeInteger(n)) fail("Integer too large", l);
      f = () => n;
    } else {
      const id = name();
      if (eat("(")) {
        const a = args();
        f = (e) =>
          call(
            id,
            a.map((g) => g(e)),
            l,
          );
      } else {
        const i = index();
        f = (e) => {
          let [o, k] = ref(id, i, e);
          if (o[k] === null) fail("Initialise " + id + " before reading it", l);
          return o[k];
        };
      }
    }
    while (Object.hasOwn(rank, peek()) && rank[peek()] >= min) {
      const op = take(),
        left = f,
        right = expr(rank[op] + 1);
      f = (e) => calc(left(e), op, right(e));
    }
    return f;
  }
  function action() {
    const l = loc(),
      decl = eat("int"),
      id = name(),
      idx = index();
    let value, op;
    if (decl && idx) {
      const list = [];
      if (eat("=")) {
        take("{");
        do {
          list.push(expr());
        } while (eat(","));
        take("}");
      }
      value = (e) => {
        const n = idx(e);
        if (n < 1 || n > 64 || list.length > n)
          fail("Array size must fit the initial values and be 1–64", l);
        return Array.from({ length: n }, (_, i) =>
          list[i] ? list[i](e) : list.length ? 0 : null,
        );
      };
    } else if (decl) value = eat("=") ? expr() : () => null;
    else {
      op = take();
      if (!["=", "++", "--", "+=", "-="].includes(op))
        fail("Expected an assignment", l);
      value = ["++", "--"].includes(op) ? () => 1 : expr();
    }
    return (e) => {
      tick(l);
      let [o, k] = decl ? [e, id] : ref(id, idx, e),
        v = value(e);
      if (!decl && op !== "=") {
        if (o[k] === null) fail("Uninitialised " + id, l);
        v = calc(o[k], op[0], v);
      }
      o[k] = v;
      snap(
        l,
        id +
          (decl || !idx ? "" : "[" + k + "]") +
          " = " +
          (v ?? "uninitialised"),
      );
    };
  }
  function statement() {
    const l = loc();
    if (eat("{")) {
      const body = [];
      while (!eat("}")) body.push(statement());
      return (e) => {
        for (let run of body) {
          const r = run(e);
          if (r !== undefined) return r;
        }
      };
    }
    if (eat("return")) {
      const v = expr();
      take(";");
      return (e) => {
        tick(l);
        const r = v(e);
        snap(l, "Return " + r + " from " + stack.at(-1).id);
        return r;
      };
    }
    if (eat("printf")) {
      take("(");
      let fmt = take();
      if (!fmt.startsWith('"')) fail("Use a quoted format", l);
      const a = [];
      while (eat(",")) a.push(expr());
      take(")");
      take(";");
      if (
        (fmt.match(/%d/g)?.length !== a.length &&
          a.length + Number(fmt.includes("%d")) > 0) ||
        fmt.replaceAll("%d", "").includes("%")
      )
        fail("Use one %d per integer", l);
      return (e) => {
        tick(l);
        const vals = a.map((g) => g(e));
        out += fmt
          .slice(1, -1)
          .replaceAll("\\n", "\n")
          .replace(/%d/g, () => vals.shift());
        snap(l, "Print to the console");
      };
    }
    if (["if", "while", "for"].includes(peek())) {
      const kind = take();
      take("(");
      let init, update;
      if (kind === "for") {
        init = action();
        take(";");
      }
      const test = expr();
      if (init) {
        take(";");
        update = action();
      }
      take(")");
      const yes = statement(),
        no = kind === "if" && eat("else") ? statement() : null;
      return (e) => {
        init?.(e);
        while (true) {
          tick(l);
          const ok = test(e);
          snap(l, kind + " condition is " + Boolean(ok));
          if (!ok) return no?.(e);
          const result = yes(e);
          if (result !== undefined || kind === "if") return result;
          update?.(e);
        }
      };
    }
    const a = action();
    take(";");
    return a;
  }
  while (peek()) {
    const l = loc();
    take("int");
    const id = name();
    take("(");
    const params = [];
    if (!eat(")")) {
      if (!eat("void"))
        do {
          take("int");
          params.push(name());
        } while (eat(","));
      take(")");
    }
    funcs.set(id, { params, l, run: statement() });
  }
  function call(id, values, l) {
    const fn = funcs.get(id);
    if (!fn || fn.params.length !== values.length)
      fail("Check definition and arguments of " + id, l);
    if (stack.length >= 40)
      fail("40 active calls. Check the recursive base case.", l);
    const vars = Object.create(null);
    fn.params.forEach((p, i) => (vars[p] = values[i]));
    stack.push({ id, vars });
    snap(fn.l, "Enter " + id + "(" + values.join(", ") + ")");
    const result = fn.run(vars);
    if (result === undefined && id !== "main")
      fail("Missing return in " + id, fn.l);
    stack.pop();
    current = l;
    return result ?? 0;
  }
  const result = call("main", [], 1);
  snap(0, "Program finished · exit " + result);
  return history;
}
if (typeof module !== "undefined") module.exports = trace;
