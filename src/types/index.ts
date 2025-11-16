// Типы сообщений WebSocket

export interface BaseMessage {
  type: string;
  data: unknown;
  id: number | string;
}

// Player messages
export interface RegRequest {
  type: "reg";
  data: {
    name: string;
    password: string;
  };
  id: number | string;
}

export interface RegResponse {
  type: "reg";
  data: {
    name: string;
    index: number | string;
    error: boolean;
    errorText: string;
  };
  id: number | string;
}

export interface UpdateWinnersResponse {
  type: "update_winners";
  data: Array<{
    name: string;
    wins: number;
  }>;
  id: number | string;
}

// Room messages
export interface CreateRoomRequest {
  type: "create_room";
  data: "";
  id: number | string;
}

export interface AddUserToRoomRequest {
  type: "add_user_to_room";
  data: {
    indexRoom: number | string;
  };
  id: number | string;
}

export interface CreateGameResponse {
  type: "create_game";
  data: {
    idGame: number | string;
    idPlayer: number | string;
  };
  id: number | string;
}

export interface UpdateRoomResponse {
  type: "update_room";
  data: Array<{
    roomId: number | string;
    roomUsers: Array<{
      name: string;
      index: number | string;
    }>;
  }>;
  id: number | string;
}

// Ships messages
export type ShipType = "small" | "medium" | "large" | "huge";

export interface Ship {
  position: {
    x: number;
    y: number;
  };
  direction: boolean;
  length: number;
  type: ShipType;
}

export interface AddShipsRequest {
  type: "add_ships";
  data: {
    gameId: number | string;
    ships: Ship[];
    indexPlayer: number | string;
  };
  id: number | string;
}

export interface StartGameResponse {
  type: "start_game";
  data: {
    ships: Ship[];
    currentPlayerIndex: number | string;
  };
  id: number | string;
}

// Game messages
export interface AttackRequest {
  type: "attack";
  data: {
    gameId: number | string;
    x: number;
    y: number;
    indexPlayer: number | string;
  };
  id: number | string;
}

export interface AttackResponse {
  type: "attack";
  data: {
    position: {
      x: number;
      y: number;
    };
    currentPlayer: number | string;
    status: "miss" | "killed" | "shot";
  };
  id: number | string;
}

export interface RandomAttackRequest {
  type: "randomAttack";
  data: {
    gameId: number | string;
    indexPlayer: number | string;
  };
  id: number | string;
}

export interface SinglePlayRequest {
  type: "single_play";
  data: "";
  id: number | string;
}

export interface TurnResponse {
  type: "turn";
  data: {
    currentPlayer: number | string;
  };
  id: number | string;
}

export interface FinishResponse {
  type: "finish";
  data: {
    winPlayer: number | string;
  };
  id: number | string;
}

export type WebSocketMessage =
  | RegRequest
  | CreateRoomRequest
  | AddUserToRoomRequest
  | AddShipsRequest
  | AttackRequest
  | RandomAttackRequest
  | SinglePlayRequest;

export type WebSocketResponse =
  | RegResponse
  | UpdateWinnersResponse
  | CreateGameResponse
  | UpdateRoomResponse
  | StartGameResponse
  | AttackResponse
  | TurnResponse
  | FinishResponse;

// Database types
export interface Player {
  name: string;
  password: string;
  index: number;
  wins: number;
}

export interface RoomUser {
  name: string;
  index: number | string;
}

export interface Room {
  roomId: number;
  users: RoomUser[];
}

export interface GamePlayer {
  idPlayer: number | string;
  playerIndex: number;
  ships: Ship[];
  board: CellState[][];
  shipsPlaced: boolean;
}

export type CellState = "empty" | "ship" | "miss" | "shot" | "killed";

export interface Game {
  idGame: number;
  roomId: number;
  players: Map<number | string, GamePlayer>;
  currentPlayer: number | string | null;
  finished: boolean;
  winner: number | string | null;
}
