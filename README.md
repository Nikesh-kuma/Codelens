# CodeLens

A local visual debugger and practice lab for learning integer C. Open **index.html** in a recent Chrome, Edge or Firefox browser. Keep the JavaScript and CSS files together. No installation, account or network required.

## Three experiments

1. **Follow a pointer.** Start in Pointers · swap. Click the amber pointer for a to locate x in main. Step through the two writes. End shows 42 7.
2. **Change a run.** Select factorial and step twice to read 5. Click the value of n and change it to 4. Choose End to see 24. Undo edit and End restore 120. Changes take effect **after** the selected event. Replaying earlier steps with new values discards later edits. Source stays unchanged.
3. **Find a leak.** Choose Heap · dynamic array. Remove free(p) in Edit code, select Trace code, then End. Inspect the allocation left behind.

## Daily practice

- Load an example, choose the blank program, or open a .c file. Enter whitespace-separated integers before tracing scanf. Use Ctrl + Enter to rebuild the trace.
- Click an executable line to toggle a breakpoint. Play stops on the next event on a marked line. Step backward or forward with the arrow keys, drag the slider or jump from Trace. Playback speed ranges from 0.5× to 5×.
- Memory displays stack frames and live heap allocations. Green cells changed since the preceding snapshot. Question marks indicate uninitialised values. Short arrays show relative magnitudes. Calls shows the call tree through the current step, with return values as calls finish.
- Predict output covers nine original sample programs. Answers are compared after trimming outer whitespace. Progress is stored locally if the browser permits. Save .c exports the current source. Save before opening a new file or closing the tab. Manual value changes and input are separate from source.

## Supported language

The interpreter models signed 32-bit integers and simulated four-byte slots. It supports int and void functions, simple prototypes, recursion, local scope, multiple declarations, one-dimensional integer arrays, single int pointers, address-of, dereference, pointer offsets, array arguments, sizeof(int), malloc, calloc, free, comparisons, arithmetic, short-circuit logic, if/else, for, while, do/while, switch, break, continue, return and simple printf/scanf with %d. Use increments as statements.

This is a teaching subset. No preprocessing beyond skipping includes, global variables, floats, general strings, structs, multidimensional arrays, function pointers or arbitrary casts. Use decimal literals. Function arguments are evaluated left to right. The parser may accept code rejected by a C compiler or reject valid C. Undefined behaviour and type checking are modelled only in part. Check graded work with your course compiler.

Limits include 12,000 source characters, 6,000 input characters, 128 integers per array or allocation, 40 active calls, 1,800 snapshots and a trace memory budget. The browser interprets source locally without eval or native compilation.

## Development

- engine.js tokenizes, parses, runs and snapshots the program. Integer edits rerun it deterministically from the same input.
- examples.js contains the nine lessons and starter program.
- app.js handles playback, memory inspection, calls, file operations and quizzes.
- Run **node test.js** with Node 20 or newer for the interpreter regression suite. It covers all samples, manual changes, scope, pointer writes, allocation errors, loops, switch fallthrough, overflow and trace limits.
