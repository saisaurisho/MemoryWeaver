import { triggerCeleryTask } from "../services/celeryClient.js";

async function run() {
  console.log("Testing direct Node.js -> RabbitMQ dispatch...");
  try {
    const published = await triggerCeleryTask("process_album", ["test_memory_id_123"]);
    console.log("Published to RabbitMQ queue 'celery':", published);
    process.exit(0);
  } catch (err) {
    console.error("Test failed:", err.message);
    process.exit(1);
  }
}

run();
