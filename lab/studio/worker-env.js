// The engine was written for a page: it looks for window (the sun library, the pixel ratio). In a worker this stands in for it.
globalThis.window = globalThis; globalThis.devicePixelRatio ??= 2;
