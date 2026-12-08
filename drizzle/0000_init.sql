CREATE TABLE `files` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_id` text NOT NULL,
	`form_id` text NOT NULL,
	`field_name` text NOT NULL,
	`name` text NOT NULL,
	`size` integer NOT NULL,
	`type` text NOT NULL,
	`key` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `files_submission_idx` ON `files` (`submission_id`);--> statement-breakpoint
CREATE INDEX `files_form_idx` ON `files` (`form_id`);--> statement-breakpoint
CREATE TABLE `forms` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`emails` text NOT NULL,
	`allowed_domain` text,
	`redirect_url` text,
	`enabled` integer DEFAULT true NOT NULL,
	`autoresponse_enabled` integer DEFAULT false NOT NULL,
	`autoresponse_subject` text,
	`autoresponse_message` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `forms_user_idx` ON `forms` (`user_id`);--> statement-breakpoint
CREATE TABLE `submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`form_id` text NOT NULL,
	`fields` text NOT NULL,
	`search_text` text NOT NULL,
	`origin` text,
	`user_agent` text,
	`spam` integer DEFAULT false NOT NULL,
	`read` integer DEFAULT false NOT NULL,
	`delivery_status` text DEFAULT 'pending' NOT NULL,
	`delivery_error` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `submissions_form_idx` ON `submissions` (`form_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`created_at` text DEFAULT (current_timestamp) NOT NULL
);
