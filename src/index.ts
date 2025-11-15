import { httpServer } from "./http_server/index.js";
import { WSServer } from "./websocket-server/index.js";

const HTTP_PORT = 8181;
const WS_PORT = 3000;

console.log(`Starting static http server on port ${HTTP_PORT}...`);
httpServer.listen(HTTP_PORT, () => {
  console.log(`HTTP server is running on http://localhost:${HTTP_PORT}`);
});

console.log(`Starting WebSocket server on port ${WS_PORT}...`);
const wsServer = new WSServer(WS_PORT);

// Graceful shutdown
process.on("SIGINT", async () => {
  console.log("\nShutting down servers...");
  await wsServer.close();
  httpServer.close(() => {
    console.log("HTTP server closed");
    process.exit(0);
  });
});

process.on("SIGTERM", async () => {
  console.log("\nShutting down servers...");
  await wsServer.close();
  httpServer.close(() => {
    console.log("HTTP server closed");
    process.exit(0);
  });
});
