import type {
  Player,
  Room,
  Game,
  Ship,
  GamePlayer,
  CellState,
} from "../types/index.js";

class Database {
  private players: Map<number, Player> = new Map();
  private playerIndexCounter: number = 1;
  private rooms: Map<number, Room> = new Map();
  private roomIdCounter: number = 1;
  private games: Map<number, Game> = new Map();
  private gameIdCounter: number = 1;

  // Player methods
  createPlayer(name: string, password: string): Player {
    const existingPlayer = Array.from(this.players.values()).find(
      (p) => p.name === name
    );

    if (existingPlayer) {
      if (existingPlayer.password !== password) {
        throw new Error("Invalid password");
      }
      return existingPlayer;
    }

    const index = this.playerIndexCounter++;
    const player: Player = {
      name,
      password,
      index,
      wins: 0,
    };

    this.players.set(index, player);
    return player;
  }

  getPlayer(index: number): Player | undefined {
    return this.players.get(index);
  }

  getAllPlayers(): Player[] {
    return Array.from(this.players.values());
  }

  addWin(playerIndex: number): void {
    const player = this.players.get(playerIndex);
    if (player) {
      player.wins++;
    }
  }

  getWinners(): Array<{ name: string; wins: number }> {
    return Array.from(this.players.values())
      .map((p) => ({ name: p.name, wins: p.wins }))
      .sort((a, b) => b.wins - a.wins);
  }

  // Room methods
  createRoom(playerIndex: number, playerName: string): Room {
    const roomId = this.roomIdCounter++;
    const room: Room = {
      roomId,
      users: [
        {
          name: playerName,
          index: playerIndex,
        },
      ],
    };

    this.rooms.set(roomId, room);
    return room;
  }

  getRoom(roomId: number): Room | undefined {
    return this.rooms.get(roomId);
  }

  addUserToRoom(roomId: number, playerIndex: number, playerName: string): Room {
    const room = this.rooms.get(roomId);
    if (!room) {
      throw new Error("Room not found");
    }

    if (room.users.length >= 2) {
      throw new Error("Room is full");
    }

    room.users.push({
      name: playerName,
      index: playerIndex,
    });

    return room;
  }

  getAvailableRooms(): Room[] {
    return Array.from(this.rooms.values()).filter(
      (room) => room.users.length === 1
    );
  }

  deleteRoom(roomId: number): void {
    this.rooms.delete(roomId);
  }

  // Game methods
  createGame(roomId: number, player1Index: number, player2Index: number): Game {
    const idGame = this.gameIdCounter++;
    const idPlayer1 = `player_${idGame}_1`;
    const idPlayer2 = `player_${idGame}_2`;

    const game: Game = {
      idGame,
      roomId,
      players: new Map(),
      currentPlayer: null,
      finished: false,
      winner: null,
    };

    const player1: GamePlayer = {
      idPlayer: idPlayer1,
      playerIndex: player1Index,
      ships: [],
      board: this.createEmptyBoard(),
      shipsPlaced: false,
    };

    const player2: GamePlayer = {
      idPlayer: idPlayer2,
      playerIndex: player2Index,
      ships: [],
      board: this.createEmptyBoard(),
      shipsPlaced: false,
    };

    game.players.set(idPlayer1, player1);
    game.players.set(idPlayer2, player2);

    this.games.set(idGame, game);
    return game;
  }

  getGame(gameId: number): Game | undefined {
    return this.games.get(gameId);
  }

  getGameByRoomId(roomId: number): Game | undefined {
    return Array.from(this.games.values()).find((g) => g.roomId === roomId);
  }

  private createEmptyBoard(): CellState[][] {
    const board: CellState[][] = [];
    for (let i = 0; i < 10; i++) {
      board[i] = [];
      for (let j = 0; j < 10; j++) {
        board[i][j] = "empty";
      }
    }
    return board;
  }

  placeShips(gameId: number, idPlayer: number | string, ships: Ship[]): void {
    const game = this.games.get(gameId);
    if (!game) {
      throw new Error("Game not found");
    }

    const player = game.players.get(idPlayer);
    if (!player) {
      throw new Error("Player not found in game");
    }

    player.ships = ships;
    player.shipsPlaced = true;

    // Размещаем корабли на доске
    const board = player.board;
    for (const ship of ships) {
      const { x, y } = ship.position;
      const length = ship.length;
      const direction = ship.direction; // false = горизонтально, true = вертикально

      // Проверяем границы доски (доска 10x10, индексы от 0 до 9)
      if (!direction) {
        // Горизонтальный корабль (direction: false)
        if (x < 0 || y < 0 || x >= 10 || y >= 10 || x + length > 10) {
          throw new Error(
            `Ship at (${x}, ${y}) with length ${length} goes out of bounds (horizontal). ` +
              `Ship would occupy cells from (${x}, ${y}) to (${
                x + length - 1
              }, ${y}), ` +
              `but board is only 10x10 (indices 0-9)`
          );
        }
      } else {
        // Вертикальный корабль (direction: true)
        if (x < 0 || y < 0 || x >= 10 || y >= 10 || y + length > 10) {
          throw new Error(
            `Ship at (${x}, ${y}) with length ${length} goes out of bounds (vertical). ` +
              `Ship would occupy cells from (${x}, ${y}) to (${x}, ${
                y + length - 1
              }), ` +
              `but board is only 10x10 (indices 0-9)`
          );
        }
      }

      for (let i = 0; i < length; i++) {
        if (!direction) {
          // Горизонтально: по оси X
          board[y][x + i] = "ship";
        } else {
          // Вертикально: по оси Y
          board[y + i][x] = "ship";
        }
      }
    }
  }

  isGameReady(gameId: number): boolean {
    const game = this.games.get(gameId);
    if (!game) {
      return false;
    }

    return Array.from(game.players.values()).every((p) => p.shipsPlaced);
  }

  getOpponentId(
    gameId: number,
    idPlayer: number | string
  ): number | string | undefined {
    const game = this.games.get(gameId);
    if (!game) {
      return undefined;
    }

    for (const [id, _] of game.players) {
      if (id !== idPlayer) {
        return id;
      }
    }

    return undefined;
  }
}

export const database = new Database();
