const assert = require("node:assert/strict");
const trace = require("./engine");
const run = (body) => trace("int main(){" + body + "}").at(-1).out;
assert.equal(
  run('int a[3]={1,2,3};int s=0;for(int i=0;i<3;i++){s+=a[i];}printf("%d",s);'),
  "6",
);
assert.equal(run('printf("%d", 10-8/3*2);'), "6");
assert.equal(
  trace(
    'int f(int n){if(n==0)return 1;return n*f(n-1);}int main(){printf("%d",f(5));}',
  ).at(-1).out,
  "120",
);
assert.throws(() => run("while(1){}"), /limit/);
assert.throws(() => run("int a[2];a[2]=3;"), /index/);
assert.throws(() => run("int x=1/0;"), /zero/);
const lessons = require("./examples");
const outputs = [
  "42 7",
  "120",
  "Even: 4\nOdd: 2",
  "5",
  "Sum = 30",
  "1 2 3 4 5",
  "5",
  "24",
  "4",
  "Hello, Rudr!",
];
lessons.forEach(([, input, , src], i) =>
  assert.equal(trace(src, input).at(-1).out.trim(), outputs[i]),
);
const read = trace(lessons[1][3], "5");
const step = read.findIndex((s) => s.msg.startsWith("Read"));
assert.equal(
  trace(lessons[1][3], "5", [
    { step, base: read[step].stack[0].blocks[0].base, i: 0, value: 4 },
  ])
    .at(-1)
    .out.trim(),
  "24",
);
assert.throws(() => trace(lessons[1][3]), /input/);
assert.throws(() => run('int n;printf("%d",n);'), /Initialise/);
assert.throws(() => run("int x=1;int x=2;"), /Duplicate/);
assert.throws(() => run("int *p=malloc(4);free(p);*p=1;"), /released/);
assert.throws(() => run("int *p=malloc(4);free(p);free(p);"), /double free/);
assert.throws(() => run("int a=2147483647;a++;"), /overflow/);
assert.throws(() => run("int *p=NULL;*p=3;"), /pointer/);
assert.throws(
  () => trace("int f(){return f();}int main(){return f();}"),
  /recursive/,
);
assert.equal(run('int x=2;{int x=9;printf("%d",x);}printf("%d",x);'), "92");
assert.equal(run('int a[]={1,2};int *p=a; p++; *p+=5;printf("%d",a[1]);'), "7");
assert.equal(run('if(0 && 1/0)printf("bad");else printf("ok");'), "ok");
assert.equal(
  run(
    'switch(1){case 1:printf("a");case 2:printf("b");break;default:printf("c");}',
  ),
  "ab",
);
assert.equal(
  run('int i=0;while(i<4){i++;if(i==2)continue;printf("%d",i);}'),
  "134",
);
assert.match(
  trace("int main(){int *p=malloc(sizeof(int));}").at(-1).msg,
  /unreleased/,
);
assert.throws(() => run("int x=3"), /Expected/);
console.log("All interpreter checks passed, including all ten examples.");
