CREATE TABLE "Auth"."RateLimits" (
	"Key" varchar(200) PRIMARY KEY NOT NULL,
	"N" integer DEFAULT 0 NOT NULL,
	"ResetAt" timestamp with time zone NOT NULL
);
