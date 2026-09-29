import dns from "dns";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

// Fix Windows DNS SRV lookup refusal (querySrv EREFUSED) for MongoDB Atlas
try {
  dns.setDefaultResultOrder("ipv4first");
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
} catch (e) {
  // Ignore fallback error
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load server/.env first
dotenv.config({ path: path.resolve(__dirname, ".env") });

// Fallback to workspace root .env for any unset variables
dotenv.config({ path: path.resolve(__dirname, "../.env") });
