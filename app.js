const samples = {
  "Factorial · recursion": `#include <stdio.h>

int factorial(int n) {
    if (n == 0)
        return 1;
    return n * factorial(n - 1);
}

int main() {
    int x = 5;
    int answer = factorial(x);
    printf("%d\\n", answer);
    return 0;
}`,
  "Even or odd · arrays": `int main() {
    int a[6] = {2, 9, 0, 7, 4, 6};
    int even = 0;
    for (int i=0; i<6; i++) {
        if (a[i] % 2 == 0)
            even++;
    }
    printf("Even: %d\\nOdd: %d", even, 6-even);
    return 0;
}`,
  "Bubble sort · loops": `int main() {
    int a[5] = {5,3,1,4,2};
    for(int i=0;i<4;i++){
        for(int j=0;j<4-i;j++){
            if(a[j]>a[j+1]){
                int temp=a[j];
                a[j]=a[j+1];
                a[j+1]=temp;
            }
        }
    }
    for(int k=0;k<5;k++)
        printf("%d ",a[k]);
    return 0;
}`,
};
const $ = (id) => document.getElementById(id);
let steps = [],
  i = 0,
  timer;
function stop() {
  clearInterval(timer);
  timer = null;
  $("play").textContent = "▶ Play";
}
function show(n) {
  if (!steps.length) return;
  i = Math.max(0, Math.min(n, steps.length - 1));
  const s = steps[i];
  if (i === steps.length - 1) stop();
  $("time").value = i;
  $("counter").textContent = "Step " + (i + 1) + " / " + steps.length;
  $("message").textContent = s.msg;
  $("consoleOut").textContent = s.out || "—";
  const list = $("listing");
  list.querySelector(".active")?.classList.remove("active");
  const line = list.children[s.l - 1];
  if (line) {
    line.className = "active";
    list.scrollTop = line.offsetTop - list.offsetTop - 180;
  }
  $("frames").innerHTML =
    s.stack
      .slice()
      .reverse()
      .map(
        ({ id, vars }) =>
          "<article><b>" +
          id +
          "()</b>" +
          Object.entries(vars)
            .map(
              ([k, v]) =>
                "<div>" +
                k +
                " " +
                [v]
                  .flat()
                  .map((x) => "<span>" + (x ?? "?") + "</span>")
                  .join("") +
                "</div>",
            )
            .join("") +
          "</article>",
      )
      .join("") || "Stack empty";
}
function mode(edit) {
  stop();
  $("editor").hidden = !edit;
  $("listing").hidden = edit;
  for (let id of ["time", "back", "next", "play", "start", "end", "edit"])
    $(id).disabled = edit;
  if (edit) {
    $("frames").textContent = "Waiting for trace";
    $("consoleOut").textContent = $("counter").textContent = "";
    $("message").textContent = "Edit your program, then select Trace code.";
    $("editor").focus();
  }
}
function build(n = 0) {
  const src = $("editor").value;
  try {
    steps = trace(src);
  } catch (e) {
    mode(true);
    $("message").textContent = e.message;
    return;
  }
  mode(false);
  $("listing").innerHTML = src
    .split("\n")
    .map(
      (s, k) =>
        '<div data-n="' +
        (k + 1) +
        '">' +
        s
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replace(/\b(int|if|else|for|while|return)\b/g, "<em>$1</em>")
          .replace(/\b\d+\b/g, "<i>$&</i>") +
        "</div>",
    )
    .join("");
  $("time").max = steps.length - 1;
  show(n);
}
Object.keys(samples).forEach((k) => $("examples").add(new Option(k, k)));
$("examples").onchange = () => {
  $("editor").value = samples[$("examples").value];
  build();
};
$("edit").onclick = () => mode(true);
$("run").onclick = () => build();
$("time").oninput = (e) => {
  stop();
  show(+e.target.value);
};
for (const [id, get] of Object.entries({
  start: () => 0,
  back: () => i - 1,
  next: () => i + 1,
  end: () => steps.length - 1,
}))
  $(id).onclick = () => {
    stop();
    show(get());
  };
$("play").onclick = () => {
  if (timer) return stop();
  if (i === steps.length - 1) show(0);
  $("play").textContent = "Ⅱ Pause";
  timer = setInterval(() => show(i + 1), 650);
};
$("editor").value = Object.values(samples)[0];
build(6);
