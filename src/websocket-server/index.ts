import { WebSocketServer, WebSocket } from "ws";
import { MessageHandlers } from "../message-handlers/index.js";
import type { WebSocketMessage } from "../types/index.js";

export class WSServer {
  private wss: WebSocketServer;
  private messageHandlers: MessageHandlers;

  constructor(port: number) {
    this.wss = new WebSocketServer({ port });
    this.messageHandlers = new MessageHandlers();

    this.wss.on("listening", () => {
      console.log(`WebSocket server is running on port ${port}`);
      const address = this.wss.address();
      if (address && typeof address === "object") {
        console.log(`WebSocket server address: ws://localhost:${address.port}`);
      }
    });

    this.wss.on("connection", (ws: WebSocket) => {
      console.log("New WebSocket connection established");

      ws.on("message", (data: Buffer) => {
        try {
          const messageStr = data.toString();
          const parsed = JSON.parse(messageStr);
          // Парсим data как JSON строку, если это строка
          if (typeof parsed.data === "string" && parsed.data !== "") {
            parsed.data = JSON.parse(parsed.data);
          }
          const message: WebSocketMessage = parsed;
          this.messageHandlers.handleMessage(ws, message);
        } catch (error) {
          console.error("Error parsing message:", error);
        }
      });

      ws.on("close", () => {
        console.log("WebSocket connection closed");
        this.messageHandlers.removeClient(ws);
      });

      ws.on("error", (error) => {
        console.error("WebSocket error:", error);
      });
    });

    this.wss.on("error", (error) => {
      console.error("WebSocket server error:", error);
    });
  }

  close(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.wss.close((error) => {
        if (error) {
          reject(error);
        } else {
          console.log("WebSocket server closed");
          resolve();
        }
      });
    });
  }
}
