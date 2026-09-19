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
        await ch.assertQueue("celery", { durable: true });
        console.log("[RabbitMQ] Connected to RabbitMQ queue 'celery' successfully.");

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
        console.error("[RabbitMQ] Failed to connect to RabbitMQ broker:", err.message);
        channelPromise = null;
        throw err;
      }
    })();
  }
  return channelPromise;
}

/**
 * Directly dispatches a task into RabbitMQ for Celery Python worker.
 * Eliminates the need for HTTP trigger_service.py.
 */
export async function triggerCeleryTask(taskName, args = [], kwargs = {}) {
  try {
    const ch = await getChannel();
    const taskId = crypto.randomUUID();

    const payload = [args, kwargs, { callbacks: null, errbacks: null, chain: null, chord: null }];
    const body = Buffer.from(JSON.stringify(payload));

    const options = {
      contentType: "application/json",
      contentEncoding: "utf-8",
      headers: {
        lang: "py",
        task: taskName,
        id: taskId,
        shadow: null,
        eta: null,
        expires: null,
        group: null,
        group_index: null,
        retries: 0,
        timelimit: [null, null],
        root_id: taskId,
        parent_id: null,
        argsrepr: `(${args.map(a => `'${a}'`).join(", ")},)`,
        kwargsrepr: "{}",
        origin: "node@server"
      },
      correlationId: taskId,
      replyTo: taskId,
      persistent: true
    };

    const published = ch.sendToQueue("celery", body, options);
    if (published) {
      console.log(`[RabbitMQ] Direct-dispatched Celery task '${taskName}' (memoryId: ${args[0]})`);
    }
    return published;
  } catch (err) {
    console.error(`[RabbitMQ] Task dispatch error for '${taskName}':`, err.message);
    throw err;
  }
}
