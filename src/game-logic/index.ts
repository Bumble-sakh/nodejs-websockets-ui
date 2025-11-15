import type { Game, Ship, CellState } from "../types/index.js";
import { database } from "../database/index.js";

export interface AttackResult {
  status: "miss" | "shot" | "killed";
  cellsToMark: Array<{ x: number; y: number; state: CellState }>;
  isGameFinished: boolean;
}

export function processAttack(
  game: Game,
  attackerId: number | string,
  x: number,
  y: number
): AttackResult {
  const opponentId = database.getOpponentId(game.idGame, attackerId);
  if (!opponentId) {
    throw new Error("Opponent not found");
  }

  const opponent = game.players.get(opponentId);
  if (!opponent) {
    throw new Error("Opponent player not found");
  }

  const board = opponent.board;

  // Проверяем границы
  if (x < 0 || x >= 10 || y < 0 || y >= 10) {
    throw new Error("Invalid coordinates");
  }

  // Проверяем, не стреляли ли уже в эту клетку
  if (
    board[y][x] === "miss" ||
    board[y][x] === "shot" ||
    board[y][x] === "killed"
  ) {
    throw new Error("Cell already attacked");
  }

  const cellsToMark: Array<{ x: number; y: number; state: CellState }> = [];

  // Проверяем попадание
  if (board[y][x] === "ship") {
    board[y][x] = "shot";

    // Проверяем, убит ли корабль
    const ship = findShipAtPosition(opponent.ships, x, y);
    if (ship) {
      // Проверяем, убит ли корабль (все клетки помечены как shot или killed)
      const shipKilled = isShipKilled(opponent.board, ship);

      if (shipKilled) {
        // Помечаем все клетки корабля как killed
        markShipAsKilled(opponent.board, ship);

        // Добавляем все клетки корабля в cellsToMark как killed
        const { position, length, direction } = ship;
        for (let i = 0; i < length; i++) {
          // direction: false = горизонтально (x + i), true = вертикально (y + i)
          const shipX = !direction ? position.x + i : position.x;
          const shipY = !direction ? position.y : position.y + i;
          cellsToMark.push({ x: shipX, y: shipY, state: "killed" });
        }

        // Помечаем все клетки вокруг корабля как промахи
        const surroundingCells = getSurroundingCells(ship);
        for (const cell of surroundingCells) {
          if (cell.x >= 0 && cell.x < 10 && cell.y >= 0 && cell.y < 10) {
            if (opponent.board[cell.y][cell.x] === "empty") {
              opponent.board[cell.y][cell.x] = "miss";
              cellsToMark.push({ x: cell.x, y: cell.y, state: "miss" });
            }
          }
        }

        // Проверяем, все ли корабли убиты
        const allShipsKilled = opponent.ships.every((s) =>
          isShipKilled(opponent.board, s)
        );

        if (allShipsKilled) {
          game.finished = true;
          game.winner = attackerId;
          database.addWin(game.players.get(attackerId)!.playerIndex);
          return {
            status: "killed",
            cellsToMark,
            isGameFinished: true,
          };
        }

        return {
          status: "killed",
          cellsToMark,
          isGameFinished: false,
        };
      }

      // Корабль не убит, добавляем только текущую клетку
      cellsToMark.push({ x, y, state: "shot" });
    }

    return {
      status: "shot",
      cellsToMark,
      isGameFinished: false,
    };
  } else {
    board[y][x] = "miss";
    cellsToMark.push({ x, y, state: "miss" });
    return {
      status: "miss",
      cellsToMark,
      isGameFinished: false,
    };
  }
}

function findShipAtPosition(
  ships: Ship[],
  x: number,
  y: number
): Ship | undefined {
  return ships.find((ship) => {
    const { position, length, direction } = ship;
    const startX = position.x;
    const startY = position.y;

    if (!direction) {
      // Горизонтальный корабль (direction: false)
      return y === startY && x >= startX && x < startX + length;
    } else {
      // Вертикальный корабль (direction: true)
      return x === startX && y >= startY && y < startY + length;
    }
  });
}

function isShipKilled(board: CellState[][], ship: Ship): boolean {
  const { position, length, direction } = ship;
  const startX = position.x;
  const startY = position.y;

  for (let i = 0; i < length; i++) {
    // direction: false = горизонтально (x + i), true = вертикально (y + i)
    const x = !direction ? startX + i : startX;
    const y = !direction ? startY : startY + i;

    if (board[y][x] !== "shot" && board[y][x] !== "killed") {
      return false;
    }
  }

  return true;
}

function markShipAsKilled(board: CellState[][], ship: Ship): void {
  const { position, length, direction } = ship;
  const startX = position.x;
  const startY = position.y;

  for (let i = 0; i < length; i++) {
    // direction: false = горизонтально (x + i), true = вертикально (y + i)
    const x = !direction ? startX + i : startX;
    const y = !direction ? startY : startY + i;
    board[y][x] = "killed";
  }
}

function getSurroundingCells(ship: Ship): Array<{ x: number; y: number }> {
  const { position, length, direction } = ship;
  const cells: Array<{ x: number; y: number }> = [];

  if (!direction) {
    // Горизонтальный корабль (direction: false)
    for (let i = -1; i <= length; i++) {
      cells.push({ x: position.x + i, y: position.y - 1 });
      cells.push({ x: position.x + i, y: position.y + 1 });
    }
    cells.push({ x: position.x - 1, y: position.y });
    cells.push({ x: position.x + length, y: position.y });
  } else {
    // Вертикальный корабль (direction: true)
    for (let i = -1; i <= length; i++) {
      cells.push({ x: position.x - 1, y: position.y + i });
      cells.push({ x: position.x + 1, y: position.y + i });
    }
    cells.push({ x: position.x, y: position.y - 1 });
    cells.push({ x: position.x, y: position.y + length });
  }

  return cells;
}

export function getRandomAttackCoordinates(
  game: Game,
  attackerId: number | string
): { x: number; y: number } {
  const opponentId = database.getOpponentId(game.idGame, attackerId);
  if (!opponentId) {
    throw new Error("Opponent not found");
  }

  const opponent = game.players.get(opponentId);
  if (!opponent) {
    throw new Error("Opponent player not found");
  }

  const board = opponent.board;
  const availableCells: Array<{ x: number; y: number }> = [];

  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 10; x++) {
      if (board[y][x] === "empty" || board[y][x] === "ship") {
        availableCells.push({ x, y });
      }
    }
  }

  if (availableCells.length === 0) {
    throw new Error("No available cells for attack");
  }

  const randomIndex = Math.floor(Math.random() * availableCells.length);
  return availableCells[randomIndex];
}
