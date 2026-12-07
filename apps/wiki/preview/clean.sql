-- Makes a copy of staging's wiki fit to be a branch preview: its pages and
-- history stay, and everything that is a person's or a credential goes.
-- scripts/preview-database.sh runs it once, after the copy and before any
-- preview reads the database.
--
-- MediaWiki can't delete an account (its edits and log entries point at it),
-- so the accounts stay, as names only: no password, email, token, group,
-- preference or link to a chapters account. A preview signs in through its own
-- branch's chapters preview, a different issuer, so nobody signs back in to
-- a copied account; a sign-in whose name is taken gets a free one
-- (OpenIDConnect's getAvailableUsername).

UPDATE user SET
  user_real_name = '',
  user_password = '',
  user_newpassword = '',
  user_newpass_time = NULL,
  user_password_expires = NULL,
  user_email = '',
  user_email_authenticated = NULL,
  user_email_token = NULL,
  user_email_token_expires = NULL,
  -- Empty, so every "remember me" cookie made with the old one fails.
  user_token = '';

-- Groups are chapters' to give, at each sign-in (container/LocalSettings.php).
DELETE FROM user_groups;
DELETE FROM user_former_groups;
DELETE FROM user_properties;
DELETE FROM user_newtalk;
DELETE FROM bot_passwords;
DELETE FROM watchlist_expiry;
DELETE FROM watchlist;
-- Which chapters account each wiki account belongs to.
DELETE FROM openid_connect;

-- Editors' addresses, kept for patrolling.
UPDATE recentchanges SET rc_ip = '';

-- Blocks of an address or a range, and their entries in the block log, which
-- name it. Blocks of accounts stay, as names do.
DELETE FROM ipblocks_restrictions WHERE ir_ipb_id IN (
  SELECT bl_id FROM block JOIN block_target ON bt_id = bl_target WHERE bt_address IS NOT NULL
);
DELETE block FROM block JOIN block_target ON bt_id = bl_target WHERE bt_address IS NOT NULL;
DELETE FROM block_target WHERE bt_address IS NOT NULL;
DELETE FROM logging WHERE log_type = 'block' AND (
  IS_IPV4(SUBSTRING_INDEX(log_title, '/', 1)) OR IS_IPV6(SUBSTRING_INDEX(log_title, '/', 1))
);
DELETE FROM recentchanges WHERE rc_log_type = 'block' AND (
  IS_IPV4(SUBSTRING_INDEX(rc_title, '/', 1)) OR IS_IPV6(SUBSTRING_INDEX(rc_title, '/', 1))
);
DELETE FROM log_search WHERE ls_log_id NOT IN (SELECT log_id FROM logging);

-- Sessions and caches; the copy leaves out objectcache's rows already, and
-- queued jobs would run against pages as staging had them.
DELETE FROM objectcache;
DELETE FROM job;
