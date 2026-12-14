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
console.log("All six checks passed");
