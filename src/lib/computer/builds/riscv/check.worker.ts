import { createSliceChecker, type Slice } from "@/lib/builds/riscv/check";

export interface ToChecker {
  type: "port";
  port: MessagePort;
}

// A slice from the computer's worker, numbered so a reply can't be taken
// for a later one.
export interface SliceJob {
  id: number;
  slice: Slice;
}

export interface SliceResult {
  id: number;
  instructions: number;
  mismatch?: string;
}

const checker = createSliceChecker();
let port: MessagePort | undefined;
let job: SliceJob | undefined;

function reply(found: string) {
  if (!job || !port) return;
  const { id, slice } = job;
  job = undefined;
  port.postMessage({
    id,
    instructions: slice.end.count - slice.start.count,
    mismatch: found || undefined,
  } satisfies SliceResult);
}

function failed(error: unknown) {
  reply(
    `the gates stopped: ${error instanceof Error ? error.message : String(error)}`,
  );
}

function work() {
  if (!job || !port) return;
  try {
    const found = checker.work(20);
    if (found === undefined) setTimeout(work, 0);
    else reply(found);
  } catch (error) {
    failed(error);
  }
}

self.addEventListener("message", (event: MessageEvent<ToChecker>) => {
  port = event.data.port;
  port.addEventListener("message", (message: MessageEvent<SliceJob>) => {
    job = message.data;
    try {
      checker.load(job.slice);
      work();
    } catch (error) {
      failed(error);
    }
  });
  port.start();
});
