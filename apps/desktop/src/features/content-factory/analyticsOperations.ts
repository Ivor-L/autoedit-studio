import { CloudError } from "./cloud";

/** Explicit retries get a fresh admission only after a proven failure/rejection. */
export async function runAnalyticsOperation<T>(operations: Map<string, string>, key: string, request: (operationId: string) => Promise<T>): Promise<T> {
  const operation = operations.get(key) ?? crypto.randomUUID();
  operations.set(key, operation);
  const release = () => { if (operations.get(key) === operation) operations.delete(key); };
  try {
    const result = await request(operation);
    if (result && typeof result === "object") {
      const receipt = result as Record<string, unknown>;
      if (["failed", "cancelled"].includes(String(receipt.status)) && typeof receipt.jobId === "string" && receipt.jobId.trim()) {
        release();
        throw new Error(typeof receipt.error === "string" && receipt.error ? receipt.error : "Task failed; retry / 任务失败，请重试");
      }
    }
    return result;
  } catch (error) {
    // Transport timeouts, malformed acknowledgements and accepted/unknown states may
    // already own a paid receipt. Keep their identity instead of blindly redispatching.
    if (error instanceof CloudError && [400, 402, 422].includes(error.status)) release();
    throw error;
  }
}
