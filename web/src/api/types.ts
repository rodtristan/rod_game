// Bentuk data API rod_game (lihat api/src/modules/*).
export interface MenuNode {
  ID: number;
  MenuName: string;
  MenuType: string | null;
  Icon: string | null;
  Route: string | null;
  ParentMenuID: number | null;
  SortOrder: number;
  Children: MenuNode[];
}

export interface Me {
  user: { ID: string; Username: string; Name: string; Email: string | null; Color: string | null; Bio: string | null; CreatedAt: string; LastLoginAt: string | null };
  roles: string[];
  permissions: { isAdmin: boolean; isSuperAdmin: boolean };
  menuNames: string[];
}

export interface GameInfo {
  code: string;
  name: string;
  description: string;
  icon: string;
  menuName: string;
  kind: 'room' | 'solo';
  minPlayers: number;
  maxPlayers: number;
}

export interface Seat {
  userId: string | null;
  name: string;
  isBot: boolean;
  color: string;
  /** diam 5 menit di gilirannya → kursi sedang dimainkan bot */
  auto?: boolean;
}

export interface Room {
  ID: string;
  Code: string;
  GameCode: string;
  Name: string;
  Status: 'WAITING' | 'PLAYING' | 'FINISHED';
  HostUserID: string;
  MaxPlayers: number;
  Seats: Seat[];
  Settings: Record<string, unknown>;
  Version: number;
  WinnerSeat: number | null;
  CreatedAt: string;
  UpdatedAt: string;
  HostName?: string;
  Joined?: boolean;
}

export interface RoomView<S = unknown> {
  room: Room;
  state: S;
  me: number;
}
