import type { Ship, ShipType, CellState } from "../types/index.js";
import { getRandomAttackCoordinates } from "../game-logic/index.js";
import type { Game } from "../types/index.js";
import { database } from "../database/index.js";

export class Bot {
  private static readonly BOT_NAME = "Bot";
  private static readonly BOT_PASSWORD = "bot_password";

  /**
   * Создает виртуального игрока-бота в базе данных
   */
  static createBotPlayer(): { index: number; name: string } {
    try {
      const player = database.createPlayer(this.BOT_NAME, this.BOT_PASSWORD);
      return { index: player.index, name: player.name };
    } catch (error) {
      // Если бот уже существует, получаем его
      const allPlayers = database.getAllPlayers();
      const bot = allPlayers.find((p) => p.name === this.BOT_NAME);
      if (bot) {
        return { index: bot.index, name: bot.name };
      }
      throw error;
    }
  }

  /**
   * Генерирует случайную валидную расстановку кораблей для бота
   * Правила: 1x4, 2x3, 3x2, 4x1
   */
  static generateRandomShips(): Ship[] {
    const ships: Ship[] = [];
    const board: boolean[][] = Array(10)
      .fill(null)
      .map(() => Array(10).fill(false));

    // Функция проверки, можно ли разместить корабль
    const canPlaceShip = (
      x: number,
      y: number,
      length: number,
      direction: boolean
    ): boolean => {
      // Проверка границ
      if (!direction) {
        // Горизонтально
        if (x + length > 10 || y >= 10) return false;
      } else {
        // Вертикально
        if (y + length > 10 || x >= 10) return false;
      }

      // Проверка, что клетки свободны и вокруг них нет кораблей
      for (let i = -1; i <= length; i++) {
        for (let j = -1; j <= 1; j++) {
          let checkX: number, checkY: number;
          if (!direction) {
            checkX = x + i;
            checkY = y + j;
          } else {
            checkX = x + j;
            checkY = y + i;
          }

          if (checkX >= 0 && checkX < 10 && checkY >= 0 && checkY < 10) {
            if (board[checkY][checkX]) {
              return false;
            }
          }
        }
      }

      return true;
    };

    // Функция размещения корабля
    const placeShip = (
      x: number,
      y: number,
      length: number,
      direction: boolean
    ): void => {
      for (let i = 0; i < length; i++) {
        if (!direction) {
          board[y][x + i] = true;
        } else {
          board[y + i][x] = true;
        }
      }
    };

    // Генерируем корабли согласно правилам
    const shipConfigs: Array<{ count: number; length: number; type: ShipType }> =
      [
        { count: 1, length: 4, type: "huge" },
        { count: 2, length: 3, type: "large" },
        { count: 3, length: 2, type: "medium" },
        { count: 4, length: 1, type: "small" },
      ];

    for (const config of shipConfigs) {
      for (let shipIndex = 0; shipIndex < config.count; shipIndex++) {
        let placed = false;
        let attempts = 0;
        const maxAttempts = 1000;

        while (!placed && attempts < maxAttempts) {
          attempts++;
          const x = Math.floor(Math.random() * 10);
          const y = Math.floor(Math.random() * 10);
          const direction = Math.random() < 0.5; // false = горизонтально, true = вертикально

          if (canPlaceShip(x, y, config.length, direction)) {
            placeShip(x, y, config.length, direction);
            ships.push({
              position: { x, y },
              direction,
              length: config.length,
              type: config.type,
            });
            placed = true;
          }
        }

        if (!placed) {
          throw new Error(
            `Failed to place ship ${config.type} after ${maxAttempts} attempts`
          );
        }
      }
    }

    return ships;
  }

  /**
   * Получает координаты для атаки бота
   * Использует существующую логику случайной атаки
   */
  static getAttackCoordinates(
    game: Game,
    botId: number | string
  ): { x: number; y: number } {
    return getRandomAttackCoordinates(game, botId);
  }

  /**
   * Проверяет, является ли игрок ботом
   */
  static isBot(playerIndex: number): boolean {
    const player = database.getPlayer(playerIndex);
    return player?.name === this.BOT_NAME;
  }

  /**
   * Получает ID бота в игре
   */
  static getBotIdInGame(game: Game): number | string | undefined {
    for (const [id, player] of game.players) {
      if (this.isBot(player.playerIndex)) {
        return id;
      }
    }
    return undefined;
  }
}

