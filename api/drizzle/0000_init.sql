CREATE SCHEMA "Auth";
--> statement-breakpoint
CREATE SCHEMA "Game";
--> statement-breakpoint
CREATE TABLE "Auth"."Menus" (
	"ID" serial PRIMARY KEY NOT NULL,
	"MenuName" varchar(255) NOT NULL,
	"MenuType" varchar(50) DEFAULT 'page' NOT NULL,
	"Icon" varchar(100),
	"Route" varchar(500),
	"ParentMenuID" integer,
	"SortOrder" integer DEFAULT 0 NOT NULL,
	"IsActive" boolean DEFAULT true NOT NULL,
	"CreatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"UpdatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "Menus_MenuName_unique" UNIQUE("MenuName")
);
--> statement-breakpoint
CREATE TABLE "Auth"."RoleMenus" (
	"ID" serial PRIMARY KEY NOT NULL,
	"RoleID" integer NOT NULL,
	"MenuID" integer NOT NULL,
	"CreatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "RoleMenus_RoleID_MenuID_key" UNIQUE("RoleID","MenuID")
);
--> statement-breakpoint
CREATE TABLE "Auth"."Roles" (
	"ID" serial PRIMARY KEY NOT NULL,
	"RoleName" varchar(100) NOT NULL,
	"RoleDescription" varchar(500),
	"IsAdmin" boolean DEFAULT false NOT NULL,
	"IsActive" boolean DEFAULT true NOT NULL,
	"CreatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"UpdatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Game"."RoomPlayers" (
	"ID" serial PRIMARY KEY NOT NULL,
	"RoomID" uuid NOT NULL,
	"UserID" uuid NOT NULL,
	"IsWinner" boolean DEFAULT false NOT NULL,
	"CreatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "RoomPlayers_RoomID_UserID_key" UNIQUE("RoomID","UserID")
);
--> statement-breakpoint
CREATE TABLE "Game"."Rooms" (
	"ID" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"Code" varchar(8) NOT NULL,
	"GameCode" varchar(30) NOT NULL,
	"Name" varchar(100) NOT NULL,
	"Status" varchar(20) DEFAULT 'WAITING' NOT NULL,
	"HostUserID" uuid NOT NULL,
	"MaxPlayers" integer NOT NULL,
	"Seats" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"Settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"State" jsonb,
	"Version" integer DEFAULT 0 NOT NULL,
	"WinnerSeat" integer,
	"StartedAt" timestamp with time zone,
	"FinishedAt" timestamp with time zone,
	"CreatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"UpdatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "Rooms_Code_unique" UNIQUE("Code")
);
--> statement-breakpoint
CREATE TABLE "Game"."Scores" (
	"ID" serial PRIMARY KEY NOT NULL,
	"UserID" uuid NOT NULL,
	"GameCode" varchar(30) NOT NULL,
	"Score" integer NOT NULL,
	"Meta" jsonb,
	"CreatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Auth"."UserMenus" (
	"ID" serial PRIMARY KEY NOT NULL,
	"UserID" uuid NOT NULL,
	"MenuID" integer NOT NULL,
	"CreatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "UserMenus_UserID_MenuID_key" UNIQUE("UserID","MenuID")
);
--> statement-breakpoint
CREATE TABLE "Auth"."UserRoles" (
	"ID" serial PRIMARY KEY NOT NULL,
	"UserID" uuid NOT NULL,
	"RoleID" integer NOT NULL,
	"CreatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "UserRoles_UserID_RoleID_key" UNIQUE("UserID","RoleID")
);
--> statement-breakpoint
CREATE TABLE "Auth"."Users" (
	"ID" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"Username" varchar(100) NOT NULL,
	"Name" varchar(255) NOT NULL,
	"Email" varchar(255),
	"Password" varchar(255) NOT NULL,
	"Color" varchar(9),
	"Bio" varchar(300),
	"IsActive" boolean DEFAULT true NOT NULL,
	"IsSuperAdmin" boolean DEFAULT false NOT NULL,
	"TokenVersion" integer DEFAULT 0 NOT NULL,
	"LastLoginAt" timestamp with time zone,
	"CreatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"UpdatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "Auth"."Menus" ADD CONSTRAINT "Menus_ParentMenuID_Menus_ID_fk" FOREIGN KEY ("ParentMenuID") REFERENCES "Auth"."Menus"("ID") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "Auth"."RoleMenus" ADD CONSTRAINT "RoleMenus_RoleID_Roles_ID_fk" FOREIGN KEY ("RoleID") REFERENCES "Auth"."Roles"("ID") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "Auth"."RoleMenus" ADD CONSTRAINT "RoleMenus_MenuID_Menus_ID_fk" FOREIGN KEY ("MenuID") REFERENCES "Auth"."Menus"("ID") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "Game"."RoomPlayers" ADD CONSTRAINT "RoomPlayers_RoomID_Rooms_ID_fk" FOREIGN KEY ("RoomID") REFERENCES "Game"."Rooms"("ID") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "Game"."RoomPlayers" ADD CONSTRAINT "RoomPlayers_UserID_Users_ID_fk" FOREIGN KEY ("UserID") REFERENCES "Auth"."Users"("ID") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "Game"."Rooms" ADD CONSTRAINT "Rooms_HostUserID_Users_ID_fk" FOREIGN KEY ("HostUserID") REFERENCES "Auth"."Users"("ID") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "Game"."Scores" ADD CONSTRAINT "Scores_UserID_Users_ID_fk" FOREIGN KEY ("UserID") REFERENCES "Auth"."Users"("ID") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "Auth"."UserMenus" ADD CONSTRAINT "UserMenus_UserID_Users_ID_fk" FOREIGN KEY ("UserID") REFERENCES "Auth"."Users"("ID") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "Auth"."UserMenus" ADD CONSTRAINT "UserMenus_MenuID_Menus_ID_fk" FOREIGN KEY ("MenuID") REFERENCES "Auth"."Menus"("ID") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "Auth"."UserRoles" ADD CONSTRAINT "UserRoles_UserID_Users_ID_fk" FOREIGN KEY ("UserID") REFERENCES "Auth"."Users"("ID") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "Auth"."UserRoles" ADD CONSTRAINT "UserRoles_RoleID_Roles_ID_fk" FOREIGN KEY ("RoleID") REFERENCES "Auth"."Roles"("ID") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "Menus_ParentMenuID_idx" ON "Auth"."Menus" USING btree ("ParentMenuID");--> statement-breakpoint
CREATE INDEX "RoleMenus_MenuID_idx" ON "Auth"."RoleMenus" USING btree ("MenuID");--> statement-breakpoint
CREATE UNIQUE INDEX "Roles_RoleName_lower_key" ON "Auth"."Roles" USING btree (lower("RoleName"));--> statement-breakpoint
CREATE INDEX "RoomPlayers_UserID_idx" ON "Game"."RoomPlayers" USING btree ("UserID");--> statement-breakpoint
CREATE INDEX "Rooms_Status_GameCode_idx" ON "Game"."Rooms" USING btree ("Status","GameCode");--> statement-breakpoint
CREATE INDEX "Rooms_UpdatedAt_idx" ON "Game"."Rooms" USING btree ("UpdatedAt");--> statement-breakpoint
CREATE INDEX "Scores_GameCode_Score_idx" ON "Game"."Scores" USING btree ("GameCode","Score");--> statement-breakpoint
CREATE INDEX "Scores_UserID_idx" ON "Game"."Scores" USING btree ("UserID");--> statement-breakpoint
CREATE INDEX "UserMenus_MenuID_idx" ON "Auth"."UserMenus" USING btree ("MenuID");--> statement-breakpoint
CREATE INDEX "UserRoles_RoleID_idx" ON "Auth"."UserRoles" USING btree ("RoleID");--> statement-breakpoint
CREATE UNIQUE INDEX "Users_Username_lower_key" ON "Auth"."Users" USING btree (lower("Username"));