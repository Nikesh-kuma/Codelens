# CodeLens

Step through a small C program and watch its call stack change. Open **index.html** in a modern browser. No compiler or install required.

## Try it

1. Step through factorial until n reaches zero. Rewind and compare the frames.
2. Choose Bubble sort and watch the array during each swap.
3. Select Edit C, change a value, then Trace code. End jumps to console output.

## How it works

The tokenizer and recursive descent parser in engine.js build functions for each statement. Execution records snapshots of local variables and output. app.js renders those snapshots. No native compilation or eval. With Node 18 or later, run `node test.js` to check the interpreter.

## Language boundaries

This educational subset expects int functions, integer parameters, main(), decimal integers, one declaration per statement, fixed 1D arrays of up to 64 elements, arithmetic, comparisons, assignments, if/else, while, three-part for loops, return and printf with %d. Use ++ and -- as separate statements. Use unique local names within a function. Functions have one scope each. Integer division truncates toward zero. Numbers use JavaScript safe integers, without C overflow semantics.

No pointers, scanf, string variables, prototypes, macros, floating point or full C diagnostics. Unsupported code may behave differently than in a compiler. Traces stop at 1,200 snapshots, 40 frames or a memory budget. Rewinding navigates a recorded trace. Editing starts a new one.

## Publish on GitHub

Create an empty repository and upload the contents of this folder with index.html at the repository root. To host a demo, enable GitHub Pages from the main branch and root folder.
