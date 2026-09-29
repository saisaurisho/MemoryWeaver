import amqp from "amqplib";
import crypto from "crypto";

const RABBITMQ_URL = process.env.RABBITMQ_URL || process.env.CELERY_BROKER_URL || "amqp://guest:guest@localhost:5672";

let channelPromise = null;

async function getChannel() {
  if (!channelPromise) {
    channelPromise = (async () => {
      try {
        const conn = await amqp.connect(RABBITMQ_URL);
        const ch = await conn.createChannel();

        // Assert all known queues on startup
        await ch.assertQueue("metadata_extraction_queue",    { durable: true });
        await ch.assertQueue("video_journal_generation",    { durable: true });
        await ch.assertQueue("video_journal_queue",         { durable: true });
        await ch.assertQueue("video_metadata_queue",        { durable: true });
        await ch.assertQueue("celery",                      { durable: true });

        console.log(
          "[RabbitMQ] Connected & asserted queues: " +
          "metadata_extraction_queue | video_journal_generation | video_metadata_queue"
        );

        conn.on("error", (err) => {
          console.error("[RabbitMQ] Connection error:", err.message);
          channelPromise = null;
        });
        conn.on("close", () => {
          console.warn("[RabbitMQ] Connection closed. Resetting channel.");
          channelPromise = null;
        });

        return ch;
      } catch (err) {
        console.error("[RabbitMQ] Failed to connect:", err.message);
        channelPromise = null;
        throw err;
      }
    })();
  }
  return channelPromise;
}

/**
 * Auto-resolve target queue from task name when queueName is not provided:
 *   video_journal_tasks  → video_journal_generation
 *   video_metadata_tasks → video_metadata_queue
 *   everything else      → metadata_extraction_queue
 */
function resolveQueue(taskName, explicitQueue) {
  if (explicitQueue) return explicitQueue;
  if (taskName.includes("video_journal"))  return "video_journal_generation";
  if (taskName.includes("video_metadata")) return "video_metadata_queue";
  return "metadata_extraction_queue";
}

/**
 * Dispatches a Celery task directly into RabbitMQ.
 *
 * @param {string}   taskName   - Fully qualified Python task name
 * @param {Array}    args       - Positional arguments for the task
 * @param {Object}   kwargs     - Keyword arguments for the task
 * @param {string}   queueName  - (Optional) Override the target queue
 * @returns {string} taskId     - UUID of the dispatched task
 */
export async function triggerCeleryTask(taskName, args = [], kwargs = {}, queueName = null) {
  const ch = await getChannel();
  const taskId = crypto.randomUUID();
  const targetQueue = resolveQueue(taskName, queueName);

  const payload = [args, kwargs, { callbacks: null, errbacks: null, chain: null, chord: null }];
  const body = Buffer.from(JSON.stringify(payload));

  const options = {
    contentType:     "application/json",
    contentEncoding: "utf-8",
    headers: {
      lang:        "py",
      task:        taskName,
      id:          taskId,
      shadow:      null,
      eta:         null,
      expires:     null,
      group:       null,
      group_index: null,
      retries:     0,
      timelimit:   [null, null],
      root_id:     taskId,
      parent_id:   null,
      argsrepr:    `(${args.map((a) => JSON.stringify(a)).join(", ")},)`,
      kwargsrepr:  "{}",
      origin:      "node@server",
    },
    correlationId: taskId,
    replyTo:       taskId,
    persistent:    true,
  };

  const published = ch.sendToQueue(targetQueue, body, options);
  if (published) {
    console.log(
      `[RabbitMQ] ✓ Dispatched '${taskName}' → queue:'${targetQueue}' [id:${taskId.slice(0, 8)}...]`
    );
  } else {
    console.warn(`[RabbitMQ] ⚠ sendToQueue returned false for '${taskName}'. Broker may be at capacity.`);
  }
  return taskId;
}

