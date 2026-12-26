// The pg-boss call used to wait for the worker's answer. Optional, so tests can pass a queue without it.
export type JobReader = {
  getJobById?(name: string, id: string): Promise<{ state: string; output?: unknown } | null>;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// The job's end state and output, or null when the worker has not finished it in time.
export async function waitForJob(queue: JobReader, name: string, id: string, { waitMs, pollMs }: { waitMs: number; pollMs: number }) {
  for (let waited = 0; waited < waitMs; waited += pollMs) {
    await sleep(pollMs);
    const job = await queue.getJobById?.(name, id);
    if (job?.state === "completed" || job?.state === "failed") return { ok: job.state === "completed", output: job.output };
  }
  return null;
}
