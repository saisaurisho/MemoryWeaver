import amqp from "amqplib";

let connection;
let channel;

const REQUEST_QUEUE = "ai_analysis_requests";
const RESULT_QUEUE = "ai_analysis_results";

export async function connectAIQueue() {
  connection = await amqp.connect(
    process.env.RABBITMQ_URL || "amqp://localhost"
  );

  channel = await connection.createChannel();

  await channel.assertQueue(REQUEST_QUEUE, {
    durable: true
  });

  await channel.assertQueue(RESULT_QUEUE, {
    durable: true
  });

  console.log("RabbitMQ AI queues connected");
}


export async function sendAIRequest(data) {

  if (!channel) {
    throw new Error("RabbitMQ channel not initialized");
  }

  channel.sendToQueue(
    REQUEST_QUEUE,
    Buffer.from(JSON.stringify(data)),
    {
      persistent: true
    }
  );

  console.log("AI request queued");
}