import amqp from "amqplib";
import mongoose from "mongoose";
import AIAnalysis from "../models/AIAnalysis.js";

const RESULT_QUEUE = "ai_analysis_results";

export async function startAIResultWorker() {
  const connection = await amqp.connect(
    process.env.RABBITMQ_URL || "amqp://localhost"
  );

  const channel = await connection.createChannel();

  await channel.assertQueue(RESULT_QUEUE, {
    durable: true,
  });

  console.log("Waiting for AI analysis results...");

  channel.consume(RESULT_QUEUE, async (message) => {
    if (!message) return;

    try {
      const result = JSON.parse(message.content.toString());

      console.log("\n==============================");
      console.log("AI RESULT RECEIVED");
      console.log("==============================");
      console.log(JSON.stringify(result, null, 2));

      if (!result.mediaId) {
        throw new Error("mediaId missing from AI result");
      }

      // Show exactly which MongoDB database and collection
      // Mongoose is using.
      console.log("MongoDB database:", mongoose.connection.name);
      console.log("MongoDB host:", mongoose.connection.host);
      console.log("MongoDB collection:", AIAnalysis.collection.name);

      const savedAnalysis =
        await AIAnalysis.findOneAndUpdate(
          {
            mediaId: result.mediaId,
          },
          {
            $set: {
              mediaId: result.mediaId,
              image: result.image ?? null,
              clip: result.clip ?? null,
              objects: result.objects ?? null,
              faces: result.faces ?? null,
              emotions: result.emotions ?? null,
              ocr: result.ocr ?? null,
              aesthetic: result.aesthetic ?? null,
              status: result.status ?? "completed",
              error: result.error ?? null,
              processedAt: result.processedAt
                ? new Date(result.processedAt)
                : null,
            },
          },
          {
            upsert: true,
            new: true,
            setDefaultsOnInsert: true,
          }
        );

      console.log("\n✅ AI RESULT STORED IN MONGODB");
      console.log("MongoDB ID:", savedAnalysis._id);
      console.log("Media ID:", savedAnalysis.mediaId);
      console.log("Status:", savedAnalysis.status);

      // Immediately read it back from MongoDB.
      const verification =
        await AIAnalysis.findOne({
          mediaId: result.mediaId,
        }).lean();

      console.log("\n🔎 DATABASE VERIFICATION:");
      console.log(
        JSON.stringify(
          verification,
          null,
          2
        )
      );

      channel.ack(message);
    } catch (error) {
      console.error(
        "\n❌ FAILED TO STORE AI RESULT:"
      );
      console.error(error);

      channel.nack(
        message,
        false,
        false
      );
    }
  });
}