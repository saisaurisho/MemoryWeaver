const TRIGGER_URL = (process.env.PYTHON_TRIGGER_URL || "http://127.0.0.1:6001").replace(/\/$/, "");

/**
 * Dispatches a Celery task through the AI trigger service. The trigger service
 * and Celery worker share the same Celery app and CELERY_BROKER_URL, keeping
 * the broker configuration in one place instead of publishing a second,
 * hand-built AMQP message from Express.
 */
export async function triggerCeleryTask(taskName, args = [], kwargs = {}, queueName = null) {
  const serviceKey = process.env.SERVICE_API_KEY;
  let response;
  try {
    response = await fetch(`${TRIGGER_URL}/trigger/task`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(serviceKey ? { "X-Service-Key": serviceKey } : {}),
      },
      body: JSON.stringify({ task_name: taskName, args, kwargs, queue: queueName }),
      signal: AbortSignal.timeout(10000),
    });
  } catch (error) {
    throw new Error(`Celery dispatch service unavailable: ${error.message}`);
  }

  const responseText = await response.text();
  let payload = {};
  try {
    payload = responseText ? JSON.parse(responseText) : {};
  } catch {
    payload = {};
  }
  if (!response.ok) {
    const detail = payload.detail || payload.message || responseText || `HTTP ${response.status}`;
    throw new Error(`Celery dispatch failed (${response.status}): ${String(detail).slice(0, 500)}`);
  }
  if (!payload.task_id) {
    throw new Error("Celery dispatch service returned no task ID");
  }

  console.log(`[Celery] Dispatched '${taskName}' via Redis-backed AI service [id:${payload.task_id.slice(0, 8)}...]`);
  return payload.task_id;
}
