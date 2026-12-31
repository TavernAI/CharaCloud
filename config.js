const crypto = require('crypto');

const ssl = process.env.SSL === 'true';

const mysql_host = process.env.MYSQL_HOST || '127.0.0.1';
const mysql_user = process.env.MYSQL_USER || 'root';
const mysql_pass = process.env.MYSQL_PASS || '';
const mysql_db = process.env.MYSQL_DB || 'characloud';

// JWT secret used for signing/verifying access tokens.
// In production set SECRET_KEY via environment variable.
let SECRET_KEY = process.env.SECRET_KEY || '';
if (!SECRET_KEY && process.env.NODE_ENV !== 'production') {
  console.warn('WARNING: SECRET_KEY is not set. Using a random per-process secret (tokens will reset on restart).');
  SECRET_KEY = crypto.randomBytes(32).toString('hex');
}
if (!process.env.SECRET_KEY && process.env.NODE_ENV === 'production') {
  throw new Error('SECRET_KEY env var is required when NODE_ENV=production');
}

const use_reg_recaptcha = process.env.USE_REG_RECAPTCHA === 'true';
const RECAPTCHA_KEY = process.env.RECAPTCHA_KEY || '';

const appRoutes = ['admin','administrator','app','api','index','server','main','card','cards','user','users','character','characters','chara','chat','chats','tavern','taverns','tavernai','favicon','htaccess','img','css','script','scripts', '','image','images','route','routes','upload','uploads','config','configs','log','logs','site','sites','profile','profiles','/','mod','moderator','moderation', 'login','registration', 'createcard', 'cardedit','edit','cardeditor','editor', 'characloud', 'tag', 'tags', 'category', 'categories', 'search', 'rule', 'rules'];

module.exports = {
  mysql_host, mysql_user, mysql_pass, mysql_db, ssl, appRoutes, SECRET_KEY, RECAPTCHA_KEY, use_reg_recaptcha
};