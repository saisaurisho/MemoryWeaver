import dns from "dns";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

// Prefer IPv4 first on Windows, but keep the machine's configured DNS
// resolver. Forcing public DNS servers here can hang SRV lookups on networks
// that block direct DNS queries and leaves Mongoose buffering requests.
try {
  dns.setDefaultResultOrder("ipv4first");
} catch (e) {
  // Ignore fallback error
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load server/.env first
dotenv.config({ path: path.resolve(__dirname, ".env") });

// Fallback to workspace root .env for any unset variables
dotenv.config({ path: path.resolve(__dirname, "../.env") });
