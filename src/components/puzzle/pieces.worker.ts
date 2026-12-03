/// <reference lib="webworker" />
import { buildPieces } from "./geometry";

// Builds the piece shapes off the main thread so the page stays responsive.
self.onmessage = () => {
  const pieces = buildPieces();
  const transfer = pieces.flatMap((p) => [p.position.buffer, p.normal.buffer]);
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(pieces, transfer);
};
