const $ = (id) => document.getElementById(id);
const make = (tag, text, cls = "") => {
  const n = document.createElement(tag);
  n.textContent = text;
  n.className = cls;
  return n;
};
const btn = (text, fn, cls) => {
  let b = make("button", text, cls);
  b.onclick = fn;
  return b;
};
const hex = (n) => "0x" + n.toString(16).toUpperCase();
const breaks = new Set(),
  drafts = new Map();
let steps = [],
  i = 0,
  timer,
  tab = "memory",
  edits = [],
  lesson = 0,
  editing = false,
  lastSource = "",
  error = null;
function stop() {
  clearInterval(timer);
  timer = null;
  $("play").textContent = "▶ Play";
}
function jump(n) {
  stop();
  show(n);
}
function modal(title, ...nodes) {
  stop();
  $("title").textContent = title;
  $("body").replaceChildren(...nodes);
  $("modal").showModal();
}
function mode(edit) {
  stop();
  editing = edit;
  $("message").style.color = "";
  $("editor").hidden = !edit;
  $("listing").hidden = edit;
  for (const id of [
    "time",
    "back",
    "next",
    "play",
    "start",
    "end",
    "memory",
    "calls",
    "events",
    "edit",
  ])
    $(id).disabled = edit;
  $("undo").hidden = edit || !edits.length;
  if (edit) {
    $("frames").textContent =
      "Trace code to inspect memory and function calls.";
    $("depth").textContent =
      $("consumed").textContent =
      $("counter").textContent =
      $("consoleOut").textContent =
        "";
    $("message").textContent = "Edit your source, then trace it.";
  }
}
function change(b, j) {
  const box = make("input", "");
  box.type = "number";
  box.value = b.values[j] ?? 0;
  box.setAttribute("aria-label", "New integer");
  const err = make("p", "");
  const apply = () => {
    if (box.value === "" || !Number.isInteger(+box.value))
      return (err.textContent = "Enter an integer.");
    const before = edits;
    edits = [
      ...edits.filter((e) => e.step <= i),
      { step: i, base: b.base, i: j, value: +box.value },
    ];
    try {
      steps = trace(lastSource, $("stdin").value, edits);
      error = null;
      $("modal").close();
      show(i);
    } catch (e) {
      edits = before;
      err.textContent = e.message;
    }
  };
  modal(
    "Change " + b.name + (b.array ? "[" + j + "]" : ""),
    make(
      "p",
      "Replay from this step with a new value. Later manual changes will be discarded. Your source stays the same.",
    ),
    box,
    btn("Apply and replay", apply, "primary"),
    err,
  );
  box.select();
  box.onkeydown = (e) => {
    if (e.key === "Enter") apply();
  };
}
function memory(s, panel) {
  const previous = steps[i - 1],
    all = [...s.stack.flatMap((f) => f.blocks), ...s.heap];
  const prior = new Map(
    [
      ...(previous?.stack || []).flatMap((f) => f.blocks),
      ...(previous?.heap || []),
    ].map((b) => [b.base, b]),
  );
  function card(label, blocks) {
    const card = make("article", "");
    card.append(make("b", label));
    if (!blocks.length) card.append(make("small", "No live variables"));
    for (const b of blocks) {
      const row = make("div", "", "var");
      row.append(make("span", (b.pointer ? "*" : "") + b.name));
      b.values.forEach((v, j) => {
        const addr = b.base + j * 4,
          pointer = b.pointer && v,
          target =
            pointer &&
            all.find((k) => k.base === v.base && v.i < k.values.length);
        const text = pointer
          ? "→ " +
            (target
              ? target.name + (target.array ? "[" + v.i + "]" : "")
              : "invalid") +
            " " +
            hex(v.base + v.i * 4)
          : b.pointer && v === 0
            ? "NULL"
            : (v ?? "?");
        const diff =
          JSON.stringify(prior.get(b.base)?.values[j]) !== JSON.stringify(v);
        const cell = btn(
          text,
          () => {
            if (!b.pointer) return change(b, j);
            const dest = target && $("addr" + (v.base + v.i * 4));
            if (dest) {
              panel
                .querySelectorAll(".focus")
                .forEach((x) => x.classList.remove("focus"));
              dest.classList.add("focus");
              dest.scrollIntoView({ block: "nearest" });
            } else
              $("tip").textContent =
                "This pointer has no live target at this step.";
          },
          "cell" + (diff ? " changed" : "") + (b.pointer ? " point" : ""),
        );
        if (b.array && b.values.length <= 16) {
          const bar = make("div", "", "meter");
          const height =
            Math.abs(v ?? 0) /
            Math.max(1, ...b.values.map((x) => Math.abs(x ?? 0)));
          bar.style.setProperty("--fill", height * 100 + "%");
          bar.style.setProperty("--tone", v < 0 ? "#ff9779" : "#58ebc0");
          cell.prepend(bar);
        }
        cell.id = "addr" + addr;
        cell.append(make("small", (b.array ? "[" + j + "] " : "") + hex(addr)));
        cell.disabled =
          !b.pointer && (s.kind === "return" || s.kind === "exit" || !!error);
        row.append(cell);
      });
      card.append(row);
    }
    panel.append(card);
  }
  for (const f of [...s.stack].reverse())
    card(steps.calls[f.uid].label, f.blocks);
  if (!s.stack.length)
    panel.append(
      make("p", "The stack is empty. Step back to inspect the last return."),
    );
  if (s.heap.length)
    card("Heap · " + s.heap.length + " live allocation(s)", s.heap);
}
function show(n) {
  if (!steps.length) return;
  i = Math.max(0, Math.min(n, steps.length - 1));
  const s = steps[i];
  if (i === steps.length - 1) stop();
  $("undo").hidden = !edits.length;
  $("time").value = i;
  $("counter").textContent = i + 1 + " / " + steps.length;
  $("message").textContent =
    error && i === steps.length - 1 ? error.message : s.msg;
  $("message").style.color = error && i === steps.length - 1 ? "#ff9988" : "";
  $("consoleOut").textContent = s.out || "—";
  $("consumed").textContent = s.cursor + " inputs read";
  $("depth").textContent = "Depth " + s.stack.length;
  const list = $("listing");
  list.querySelector(".active")?.classList.remove("active");
  const line =
    list.children[(error && i === steps.length - 1 ? error.line : s.l) - 1];
  if (line) {
    line.classList.add("active");
    list.scrollTop = line.offsetTop - list.clientHeight * 0.42;
  }
  const panel = $("frames");
  panel.replaceChildren();
  for (const id of ["memory", "calls", "events"])
    $(id).classList.toggle("on", tab === id);
  $("tip").textContent =
    tab === "memory"
      ? s.kind === "return"
        ? "This frame is about to leave the stack."
        : error
          ? "Fix the highlighted error with Edit code."
          : "Click an integer to change it. Click a pointer to locate its target."
      : tab === "calls"
        ? "Indentation shows call depth. Click a call to jump to its entry."
        : "Click an event to jump to that step.";
  if (tab === "memory") memory(s, panel);
  if (tab === "calls") {
    const branches = [];
    for (const [uid, node] of steps.calls.entries()) {
      if (node.start > i) break;
      const returned = node.end !== undefined && node.end <= i;
      const b = btn(
        (node.depth ? "└ " : "") +
          node.label +
          (returned ? " → " + (node.value ?? "void") : " · active"),
        () => jump(node.start),
        "link" + (s.stack.at(-1)?.uid === uid ? " on" : ""),
      );
      const branch = make("div", "", "branch");
      branch.append(b);
      branches[uid] = branch;
      (branches[node.parent] || panel).append(branch);
    }
  }
  if (tab === "events")
    steps.forEach((item, j) =>
      panel.append(
        btn(
          j + 1 + " · " + item.msg,
          () => jump(j),
          "link" + (i === j ? " on" : ""),
        ),
      ),
    );
  const marker = panel.querySelector(".on");
  panel.scrollTop = marker
    ? marker.offsetTop - panel.offsetTop - panel.clientHeight * 0.4
    : 0;
}
function build(n = 0, keep = false) {
  stop();
  const src = $("editor").value;
  if (!keep) edits = [];
  if (src !== lastSource) breaks.clear();
  lastSource = src;
  error = null;
  try {
    steps = trace(src, $("stdin").value, edits);
  } catch (e) {
    error = e;
    steps = e.history || [];
    if (!steps.length) {
      mode(true);
      $("message").textContent = e.message;
      $("message").style.color = "#ff9988";
      const start = src
        .split("\n")
        .slice(0, (e.line || 1) - 1)
        .reduce((x, y) => x + y.length + 1, 0);
      $("editor").focus();
      $("editor").setSelectionRange(
        start,
        src.indexOf("\n", start) < 0 ? src.length : src.indexOf("\n", start),
      );
      return;
    }
    n = steps.length - 1;
  }
  mode(false);
  const listing = $("listing");
  listing.replaceChildren();
  src.split("\n").forEach((s, k) => {
    const row = make("div", "");
    row.dataset.n = k + 1;
    row.innerHTML = s
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replace(
        /"[^"]*"|\b(?:int|void|return|for|while|if|do|else|switch|case|default|break|continue)\b|\b\d+\b/g,
        (m) =>
          m.startsWith('"')
            ? "<u>" + m + "</u>"
            : /^\d/.test(m)
              ? "<i>" + m + "</i>"
              : "<em>" + m + "</em>",
      );
    row.classList.toggle("break", breaks.has(k + 1));
    row.onclick = () => {
      if (!steps.some((step) => step.l === k + 1)) {
        $("message").textContent = "No execution event on this line.";
        return;
      }
      if (breaks.has(k + 1)) breaks.delete(k + 1);
      else breaks.add(k + 1);
      row.classList.toggle("break", breaks.has(k + 1));
    };
    listing.append(row);
  });
  $("time").max = steps.length - 1;
  show(n);
}
function loadLesson(k) {
  lesson = k;
  $("examples").selectedIndex = k;
  tab = "memory";
  breaks.clear();
  const [name, input, hint, code] = lessons[k];
  $("editor").value = drafts.get(k)?.code ?? code;
  $("stdin").value = drafts.get(k)?.input ?? input;
  $("hint").textContent = hint;
  if (k === lessons.length - 1 && !drafts.has(k)) mode(true);
  else build(k === 0 && !drafts.has(k) ? 4 : 0);
}
lessons.forEach(([name], k) => $("examples").add(new Option(name, k)));
function remember() {
  drafts.set(lesson, { code: $("editor").value, input: $("stdin").value });
}
$("examples").onchange = (e) => {
  remember();
  loadLesson(+e.target.value);
};
$("stdin").oninput = () => {
  if (!editing) mode(true);
};
$("edit").onclick = () => {
  mode(true);
  $("editor").focus();
};
$("run").onclick = () => build();
$("undo").onclick = () => {
  edits.pop();
  build(i, true);
};
$("time").oninput = (e) => jump(+e.target.value);
for (const id of ["memory", "calls", "events"])
  $(id).onclick = () => {
    tab = id;
    show(i);
  };
for (const [id, get] of Object.entries({
  start: () => 0,
  back: () => i - 1,
  next: () => i + 1,
  end: () => steps.length - 1,
}))
  $(id).onclick = () => jump(get());
function play() {
  if (timer) return stop();
  if (i === steps.length - 1) show(0);
  $("play").textContent = "Ⅱ Pause";
  timer = setInterval(() => {
    show(i + 1);
    if (breaks.has(steps[i].l)) stop();
  }, +$("speed").value);
}
$("play").onclick = play;
$("speed").onchange = () => {
  if (timer) {
    stop();
    play();
  }
};
document.onkeydown = (e) => {
  if ($("modal").open) return;
  if (e.ctrlKey && e.key === "Enter") build();
  if (editing || ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName))
    return;
  if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
    e.preventDefault();
    jump(i + (e.key === "ArrowLeft" ? -1 : 1));
  }
};
$("editor").onkeydown = (e) => {
  if (e.key === "Tab") {
    e.preventDefault();
    e.target.setRangeText(
      "    ",
      e.target.selectionStart,
      e.target.selectionEnd,
      "end",
    );
  }
};
$("open").onclick = () => $("file").click();
$("file").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  e.target.value = "";
  if (f.size > 48000)
    return modal(
      "File too large",
      make("p", "Choose a C file under 12,000 characters."),
    );
  const source = await f.text();
  remember();
  lesson = lessons.length - 1;
  $("examples").selectedIndex = lesson;
  $("editor").value = source;
  $("stdin").value = "";
  $("hint").textContent = f.name + " · loaded locally";
  mode(true);
};
$("save").onclick = () => {
  const a = make("a", "");
  a.download = "main.c";
  a.href = URL.createObjectURL(
    new Blob([$("editor").value], { type: "text/plain" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
let solved = new Set();
try {
  solved = new Set(JSON.parse(localStorage.getItem("cl:solved") || "[]"));
} catch {}
function quiz(k) {
  const [name, input, hint, src] = lessons[k],
    answer = trace(src, input).at(-1).out.trim();
  const box = make("textarea", "");
  box.placeholder = "Type the expected output";
  box.setAttribute("aria-label", "Prediction");
  const result = make("p", "");
  const check = btn(
    "Check",
    () => {
      if (box.value.trim() === answer) {
        solved.add(k);
        try {
          localStorage.setItem("cl:solved", JSON.stringify([...solved]));
        } catch {}
        result.textContent = "Correct! " + solved.size + " of 9 solved.";
      } else
        result.textContent =
          "Check your output, including spaces and line breaks. " + hint;
    },
    "primary",
  );
  modal(
    "Predict the output",
    make("p", name + " · " + solved.size + "/9 solved"),
    make("pre", src),
    make("b", "Input · " + (input || "none")),
    box,
    check,
    btn("Trace solution", () => {
      remember();
      $("modal").close();
      loadLesson(k);
      $("editor").value = src;
      $("stdin").value = input;
      build();
    }),
    btn("Next", () => {
      $("modal").close();
      quiz((k + 1) % 9);
    }),
    result,
  );
}
$("quiz").onclick = () => quiz(lesson % 9);
$("help").onclick = () =>
  modal(
    "Using CodeLens",
    ...[
      "Choose a sample or open a .c file. Supply integers for scanf, then press Trace code. Select End to see the output.",
      "Click a source line to toggle a breakpoint. Play pauses on the next matching event. Calls shows the call tree so far. Trace lists all steps.",
      "Click a memory value to replay with a different integer. Changes apply after the selected event. Undo restores the previous run. Save .c downloads source only.",
      "Supported subset: int and void functions, recursion, one-dimensional int arrays, single int pointers, malloc, calloc, free, switch, if, loops, %d and integer arithmetic.",
      "Use ++ and -- as statements. No floats, structs, macros, string variables or full C diagnostics. Addresses are simulated. Verify standard C with a compiler.",
      "Limits: 128 integers per allocation, 40 active calls and 1,800 snapshots. Drafts last until reload. Only quiz progress may be stored locally.",
    ].map((t) => make("p", t)),
  );
loadLesson(0);
