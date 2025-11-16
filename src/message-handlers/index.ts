import type {
  WebSocketMessage,
  WebSocketResponse,
  RegRequest,
  CreateRoomRequest,
  AddUserToRoomRequest,
  AddShipsRequest,
  AttackRequest,
  RandomAttackRequest,
  SinglePlayRequest,
} from "../types/index.js";
import { database } from "../database/index.js";
import {
  processAttack,
  getRandomAttackCoordinates,
} from "../game-logic/index.js";
import { WebSocket } from "ws";
import { Bot } from "../bot/index.js";

export class MessageHandlers {
  private clients: Map<
    WebSocket,
    { playerIndex?: number; playerName?: string }
  > = new Map();

  setClientData(
    ws: WebSocket,
    data: { playerIndex?: number; playerName?: string }
  ): void {
    const existing = this.clients.get(ws) || {};
    this.clients.set(ws, { ...existing, ...data });
  }

  getClientData(
    ws: WebSocket
  ): { playerIndex?: number; playerName?: string } | undefined {
    return this.clients.get(ws);
  }

  removeClient(ws: WebSocket): void {
    this.clients.delete(ws);
  }

  // Преобразует ответ в формат с data как JSON строкой
  private formatResponse<T extends { type: string; data: unknown; id: 0 }>(
    response: T
  ): { type: string; data: string; id: 0 } {
    let dataStr: string;
    if (typeof response.data === "string") {
      // Если data уже строка (например, пустая строка для create_room)
      dataStr = response.data;
    } else if (response.data === null || response.data === undefined) {
      dataStr = "";
    } else {
      dataStr = JSON.stringify(response.data);
    }
    return {
      type: response.type,
      data: dataStr,
      id: 0,
    };
  }

  private broadcastToAll(message: WebSocketResponse): void {
    const formatted = this.formatResponse(message);
    const messageStr = JSON.stringify(formatted);
    this.clients.forEach((_, ws) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(messageStr);
      }
    });
  }

  private sendToClient(ws: WebSocket, message: WebSocketResponse): void {
    if (ws.readyState === WebSocket.OPEN) {
      const formatted = this.formatResponse(message);
      ws.send(JSON.stringify(formatted));
    }
  }

  private sendToGamePlayers(gameId: number, message: WebSocketResponse): void {
    const game = database.getGame(gameId);
    if (!game) {
      return;
    }

    const formatted = this.formatResponse(message);
    const messageStr = JSON.stringify(formatted);
    this.clients.forEach((data, ws) => {
      if (ws.readyState === WebSocket.OPEN) {
        const playerIndex = data.playerIndex;
        if (playerIndex !== undefined) {
          const playerInGame = Array.from(game.players.values()).find(
            (p) => p.playerIndex === playerIndex
          );
          if (playerInGame) {
            ws.send(messageStr);
          }
        }
      }
    });
  }

  async handleMessage(ws: WebSocket, message: WebSocketMessage): Promise<void> {
    console.log("Received command:", JSON.stringify(message, null, 2));

    try {
      switch (message.type) {
        case "reg":
          await this.handleReg(ws, message);
          break;
        case "create_room":
          await this.handleCreateRoom(ws, message);
          break;
        case "add_user_to_room":
          await this.handleAddUserToRoom(ws, message);
          break;
        case "add_ships":
          await this.handleAddShips(ws, message);
          break;
        case "attack":
          await this.handleAttack(ws, message);
          break;
        case "randomAttack":
          await this.handleRandomAttack(ws, message);
          break;
        case "single_play":
          await this.handleSinglePlay(ws, message);
          break;
        default:
          console.log(
            "Unknown message type:",
            (message as { type: string }).type
          );
      }
    } catch (error) {
      console.error("Error handling message:", error);
    }
  }

  private async handleReg(ws: WebSocket, message: RegRequest): Promise<void> {
    const { name, password } = message.data;

    try {
      const player = database.createPlayer(name, password);
      this.setClientData(ws, {
        playerIndex: player.index,
        playerName: player.name,
      });

      const response: WebSocketResponse = {
        type: "reg",
        data: {
          name: player.name,
          index: player.index,
          error: false,
          errorText: "",
        },
        id: 0,
      };

      this.sendToClient(ws, response);
      console.log("Registration result:", JSON.stringify(response, null, 2));

      // Отправляем обновления комнат и победителей
      this.broadcastUpdateRoom();
      this.broadcastUpdateWinners();
    } catch (error) {
      const response: WebSocketResponse = {
        type: "reg",
        data: {
          name,
          index: 0,
          error: true,
          errorText:
            error instanceof Error ? error.message : "Registration failed",
        },
        id: 0,
      };

      this.sendToClient(ws, response);
      console.log("Registration result:", JSON.stringify(response, null, 2));
    }
  }

  private async handleCreateRoom(
    ws: WebSocket,
    _message: CreateRoomRequest
  ): Promise<void> {
    const clientData = this.getClientData(ws);
    if (!clientData?.playerIndex || !clientData?.playerName) {
      return;
    }

    const room = database.createRoom(
      clientData.playerIndex,
      clientData.playerName
    );
    console.log("Room created:", room.roomId);

    this.broadcastUpdateRoom();
  }

  private async handleAddUserToRoom(
    ws: WebSocket,
    message: AddUserToRoomRequest
  ): Promise<void> {
    const clientData = this.getClientData(ws);
    if (!clientData?.playerIndex || !clientData?.playerName) {
      return;
    }

    const { indexRoom } = message.data;
    const roomId =
      typeof indexRoom === "string" ? parseInt(indexRoom, 10) : indexRoom;

    try {
      const room = database.addUserToRoom(
        roomId,
        clientData.playerIndex,
        clientData.playerName
      );

      // Создаем игру, если в комнате 2 игрока
      if (room.users.length === 2) {
        const player1Index =
          typeof room.users[0].index === "string"
            ? parseInt(room.users[0].index, 10)
            : room.users[0].index;
        const player2Index =
          typeof room.users[1].index === "string"
            ? parseInt(room.users[1].index, 10)
            : room.users[1].index;

        const game = database.createGame(roomId, player1Index, player2Index);

        // Отправляем create_game обоим игрокам
        const player1Id = Array.from(game.players.keys())[0];
        const player2Id = Array.from(game.players.keys())[1];

        const response1: WebSocketResponse = {
          type: "create_game",
          data: {
            idGame: game.idGame,
            idPlayer: player1Id,
          },
          id: 0,
        };

        const response2: WebSocketResponse = {
          type: "create_game",
          data: {
            idGame: game.idGame,
            idPlayer: player2Id,
          },
          id: 0,
        };

        // Находим WebSocket для каждого игрока
        this.clients.forEach((data, clientWs) => {
          if (data.playerIndex === player1Index) {
            this.sendToClient(clientWs, response1);
            console.log(
              "Create game result (player 1):",
              JSON.stringify(response1, null, 2)
            );
          } else if (data.playerIndex === player2Index) {
            this.sendToClient(clientWs, response2);
            console.log(
              "Create game result (player 2):",
              JSON.stringify(response2, null, 2)
            );
          }
        });

        // Удаляем комнату из списка доступных
        database.deleteRoom(roomId);
      }

      this.broadcastUpdateRoom();
    } catch (error) {
      console.error("Error adding user to room:", error);
    }
  }

  private async handleAddShips(
    _ws: WebSocket,
    message: AddShipsRequest
  ): Promise<void> {
    const { gameId, ships, indexPlayer } = message.data;

    try {
      database.placeShips(
        typeof gameId === "string" ? parseInt(gameId, 10) : gameId,
        indexPlayer,
        ships
      );

      const game = database.getGame(
        typeof gameId === "string" ? parseInt(gameId, 10) : gameId
      );
      if (!game) {
        return;
      }

      // Проверяем, готовы ли оба игрока
      if (database.isGameReady(game.idGame)) {
        // Отправляем start_game обоим игрокам (только реальному игроку, бот не получает сообщения)
        // currentPlayerIndex - это id игрока, который последним отправил свои корабли
        const lastPlayerId = indexPlayer;

        for (const [, player] of game.players) {
          // Отправляем только реальным игрокам (не боту)
          if (!Bot.isBot(player.playerIndex)) {
            const response: WebSocketResponse = {
              type: "start_game",
              data: {
                ships: player.ships,
                currentPlayerIndex: lastPlayerId,
              },
              id: 0,
            };

            // Находим WebSocket для игрока
            this.clients.forEach((data, clientWs) => {
              if (data.playerIndex === player.playerIndex) {
                this.sendToClient(clientWs, response);
                console.log(
                  "Start game result:",
                  JSON.stringify(response, null, 2)
                );
              }
            });
          }
        }

        // Устанавливаем первого игрока как текущего
        const firstPlayerId = Array.from(game.players.keys())[0];
        game.currentPlayer = firstPlayerId;

        // Отправляем turn
        const turnResponse: WebSocketResponse = {
          type: "turn",
          data: {
            currentPlayer: firstPlayerId,
          },
          id: 0,
        };

        this.sendToGamePlayers(game.idGame, turnResponse);
        console.log("Turn result:", JSON.stringify(turnResponse, null, 2));

        // Если очередь бота, автоматически выполняем его ход
        await this.processBotTurnIfNeeded(game.idGame);
      }
    } catch (error) {
      console.error("Error adding ships:", error);
    }
  }

  private async handleAttack(
    _ws: WebSocket | null,
    message: AttackRequest
  ): Promise<void> {
    const { gameId, x, y, indexPlayer } = message.data;

    try {
      const game = database.getGame(
        typeof gameId === "string" ? parseInt(gameId, 10) : gameId
      );
      if (!game) {
        return;
      }

      // Проверяем, что это ход текущего игрока
      if (game.currentPlayer !== indexPlayer) {
        return;
      }

      if (game.finished) {
        return;
      }

      const result = processAttack(game, indexPlayer, x, y);

      // Отправляем результаты атаки
      for (const cell of result.cellsToMark) {
        const attackResponse: WebSocketResponse = {
          type: "attack",
          data: {
            position: {
              x: cell.x,
              y: cell.y,
            },
            currentPlayer: indexPlayer,
            status:
              cell.state === "miss"
                ? "miss"
                : cell.state === "killed"
                ? "killed"
                : "shot",
          },
          id: 0,
        };

        this.sendToGamePlayers(game.idGame, attackResponse);
        console.log("Attack result:", JSON.stringify(attackResponse, null, 2));
      }

      // Если игра закончена
      if (result.isGameFinished) {
        const finishResponse: WebSocketResponse = {
          type: "finish",
          data: {
            winPlayer: game.winner!,
          },
          id: 0,
        };

        this.sendToGamePlayers(game.idGame, finishResponse);
        console.log("Finish result:", JSON.stringify(finishResponse, null, 2));

        this.broadcastUpdateWinners();
        return;
      }

      // Меняем ход, если промах
      if (result.status === "miss") {
        const opponentId = database.getOpponentId(game.idGame, indexPlayer);
        if (opponentId) {
          game.currentPlayer = opponentId;

          const turnResponse: WebSocketResponse = {
            type: "turn",
            data: {
              currentPlayer: opponentId,
            },
            id: 0,
          };

          this.sendToGamePlayers(game.idGame, turnResponse);
          console.log("Turn result:", JSON.stringify(turnResponse, null, 2));

          // Если очередь бота, автоматически выполняем его ход
          await this.processBotTurnIfNeeded(game.idGame);
        }
      } else {
        // Если попал или убил, ход остается у текущего игрока
        const turnResponse: WebSocketResponse = {
          type: "turn",
          data: {
            currentPlayer: indexPlayer,
          },
          id: 0,
        };

        this.sendToGamePlayers(game.idGame, turnResponse);
        console.log("Turn result:", JSON.stringify(turnResponse, null, 2));

        // Если это был ход бота и он попал, автоматически выполняем его следующий ход
        const currentPlayer = game.players.get(indexPlayer);
        if (currentPlayer && Bot.isBot(currentPlayer.playerIndex)) {
          await this.processBotTurnIfNeeded(game.idGame);
        }
      }
    } catch (error) {
      console.error("Error processing attack:", error);
    }
  }

  private async handleRandomAttack(
    ws: WebSocket,
    message: RandomAttackRequest
  ): Promise<void> {
    const { gameId, indexPlayer } = message.data;

    try {
      const game = database.getGame(
        typeof gameId === "string" ? parseInt(gameId, 10) : gameId
      );
      if (!game) {
        return;
      }

      // Проверяем, что это ход текущего игрока
      if (game.currentPlayer !== indexPlayer) {
        return;
      }

      if (game.finished) {
        return;
      }

      const { x, y } = getRandomAttackCoordinates(game, indexPlayer);

      // Создаем сообщение атаки и обрабатываем его
      const attackMessage: AttackRequest = {
        type: "attack",
        data: {
          gameId,
          x,
          y,
          indexPlayer,
        },
        id: 0,
      };

      await this.handleAttack(ws, attackMessage);
    } catch (error) {
      console.error("Error processing random attack:", error);
    }
  }

  /**
   * Проверяет, очередь ли бота, и если да, автоматически выполняет его ход
   */
  private async processBotTurnIfNeeded(gameId: number): Promise<void> {
    const game = database.getGame(gameId);
    if (!game || game.finished) {
      return;
    }

    if (!game.currentPlayer) {
      return;
    }

    // Проверяем, является ли текущий игрок ботом
    const currentPlayer = game.players.get(game.currentPlayer);
    if (!currentPlayer) {
      return;
    }

    if (!Bot.isBot(currentPlayer.playerIndex)) {
      return;
    }

    // Получаем ID бота в игре
    const botId = Bot.getBotIdInGame(game);
    if (!botId) {
      return;
    }

    try {
      // Небольшая задержка для более естественного поведения бота
      await new Promise((resolve) => setTimeout(resolve, 500));

      // Получаем координаты для атаки бота
      const { x, y } = Bot.getAttackCoordinates(game, botId);

      // Создаем сообщение атаки и обрабатываем его
      const attackMessage: AttackRequest = {
        type: "attack",
        data: {
          gameId,
          x,
          y,
          indexPlayer: botId,
        },
        id: 0,
      };

      // Используем null для WebSocket, так как бот не имеет соединения
      await this.handleAttack(null, attackMessage);
    } catch (error) {
      console.error("Error processing bot turn:", error);
    }
  }

  private async handleSinglePlay(
    ws: WebSocket,
    _message: SinglePlayRequest
  ): Promise<void> {
    const clientData = this.getClientData(ws);
    if (!clientData?.playerIndex || !clientData?.playerName) {
      return;
    }

    try {
      // Создаем бота
      const bot = Bot.createBotPlayer();

      // Создаем виртуальную комнату для игры с ботом
      const roomId = database.createRoom(
        clientData.playerIndex,
        clientData.playerName
      ).roomId;

      // Создаем игру с игроком и ботом
      const game = database.createGame(
        roomId,
        clientData.playerIndex,
        bot.index
      );

      // Генерируем и размещаем корабли бота
      const botShips = Bot.generateRandomShips();
      const botId = Bot.getBotIdInGame(game);
      if (!botId) {
        throw new Error("Bot ID not found in game");
      }

      database.placeShips(game.idGame, botId, botShips);

      // Отправляем create_game игроку
      const playerId = Array.from(game.players.keys()).find(
        (id) => game.players.get(id)?.playerIndex === clientData.playerIndex
      );

      if (!playerId) {
        throw new Error("Player ID not found in game");
      }

      const response: WebSocketResponse = {
        type: "create_game",
        data: {
          idGame: game.idGame,
          idPlayer: playerId,
        },
        id: 0,
      };

      this.sendToClient(ws, response);
      console.log(
        "Single play - create game result:",
        JSON.stringify(response, null, 2)
      );

      // Удаляем виртуальную комнату
      database.deleteRoom(roomId);
    } catch (error) {
      console.error("Error handling single play:", error);
    }
  }

  private broadcastUpdateRoom(): void {
    const rooms = database.getAvailableRooms();
    const response: WebSocketResponse = {
      type: "update_room",
      data: rooms.map((room) => ({
        roomId: room.roomId,
        roomUsers: room.users,
      })),
      id: 0,
    };

    this.broadcastToAll(response);
    console.log("Update room result:", JSON.stringify(response, null, 2));
  }

  private broadcastUpdateWinners(): void {
    const winners = database.getWinners();
    const response: WebSocketResponse = {
      type: "update_winners",
      data: winners,
      id: 0,
    };

    this.broadcastToAll(response);
    console.log("Update winners result:", JSON.stringify(response, null, 2));
  }
}
