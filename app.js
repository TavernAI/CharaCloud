const express = require('express');
const mysql = require('mysql2');

const path = require('path');
const rateLimit = require("express-rate-limit");
const fs = require('fs');
const cheerio = require('cheerio');
const crypto = require('crypto');
const http = require('http');
const https = require('https');
const { TextDecoder } = require('util');
//this for multi adding cards
const cookieParser = require('cookie-parser');
const PNGtext = require('png-chunk-text');
const extract = require('png-chunks-extract');
const encode = require('png-chunks-encode');
const morgan = require('morgan');
const sharp = require('sharp');
const jwt = require('jsonwebtoken');
const uuid = require('uuid');
const { param, body, validationResult } = require('express-validator');

const config = require(path.join(process.cwd(), './config.js'));
const mysql_host = config.mysql_host;
const mysql_user = config.mysql_user; 
const mysql_pass = config.mysql_pass; 
const mysql_db = config.mysql_db;
const appRoutes = config.appRoutes; 
const ssl = config.ssl; 
const SECRET_KEY = config.SECRET_KEY;
const RECAPTCHA_KEY = config.RECAPTCHA_KEY;
const use_reg_recaptcha = config.use_reg_recaptcha;

const NodeCache = require('node-cache');
const cache = new NodeCache({ stdTTL: 300});
const cache_ban = new NodeCache({ stdTTL: 36000 });

var SSLoptions = {}; 
if(ssl){
    const sslCertPath = process.env.SSL_CERT_PATH;
    const sslKeyPath = process.env.SSL_KEY_PATH;
    if (!sslCertPath || !sslKeyPath) {
        throw new Error('SSL is enabled, but SSL_CERT_PATH/SSL_KEY_PATH are not set');
    }

    SSLoptions = {
        cert: fs.readFileSync(sslCertPath),
        key: fs.readFileSync(sslKeyPath)
    };
}


const uploadLimit = rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minute
    max: 10
});

const apiLimit = rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minute
    max: 250
});

const modLimit = rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minute
    max: 25
});

const regLimit = rateLimit({
    windowMs: 10 * 60 * 1000, // 1 minute
    max: 13
});

const loginLimit = rateLimit({
    windowMs: 10 * 60 * 1000, // 1 minute
    max: 100
});

const app = express();

app.use(express.json());

const db = mysql.createConnection({
    host: mysql_host,
    user: mysql_user,
    password: mysql_pass,
    database: mysql_db
});
db.query(`CREATE TABLE IF NOT EXISTS server (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  config_key VARCHAR(64) NOT NULL UNIQUE,
  value VARCHAR(255) NOT NULL,
  last_updated DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
)`, (err, result) => {
  if (err) throw err;
});

db.query(`INSERT INTO server (config_key, value) VALUES ('last_characters_moderation_date', '0')`, (err, result) => {
    if (err) {

    } else {
        console.log('last_characters_moderation_date added in "server" table.');
    }
});

db.query(`INSERT INTO server (config_key, value) VALUES ('moderation_mode', 'off_for_all_users')`, (err, result) => { // off_for_all_users, on_for_premod_users, on_for_all_users, maintenance
    if (err) {

    } else {
        console.log('moderation_mode added in "server" table.');
    }
});

db.query(`INSERT INTO server (config_key, value) VALUES ('popular_categories', 'off')`, (err, result) => { // off, on_for_everyone, on_for_premod_users
    if (err) {

    } else {
        console.log('popular_categories added in "server" table.');
    }
});

var serverConfig = {};

db.query("SELECT config_key, value FROM server WHERE config_key IN ('moderation_mode', 'last_characters_moderation_date', 'popular_categories')", (err, result) => {
    if (err)
        throw err;
    const convertedSettings = result.reduce((obj, item) => {
        obj[item.config_key] = item.value;
        return obj;
    }, {});
    serverConfig.moderation_mode = convertedSettings['moderation_mode'];
    serverConfig.last_characters_moderation_date = convertedSettings['last_characters_moderation_date'];
    serverConfig.popular_categories = convertedSettings['popular_categories'];

});


db.query(`CREATE TABLE IF NOT EXISTS discord_custom_channels (
  discord_user_id BIGINT UNSIGNED NOT NULL UNIQUE,
  discord_channel_id BIGINT UNSIGNED NOT NULL UNIQUE
)`, (err, result) => {
  if (err) throw err;
});
db.query(`CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(32) NOT NULL UNIQUE,
  name_view VARCHAR(32) NOT NULL,
  email VARCHAR(128),
  password VARCHAR(64) NOT NULL,
  status TINYINT UNSIGNED NOT NULL, 
  registration_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_action_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
)`, (err, result) => {
  if (err) throw err;
});

db.query(`CREATE TABLE IF NOT EXISTS characters (
  id INT AUTO_INCREMENT PRIMARY KEY,
  public_id CHAR(64) NOT NULL UNIQUE,
  public_id_short CHAR(6) NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  user_name VARCHAR(32) NOT NULL,
  user_name_view VARCHAR(32) NOT NULL,
  name VARCHAR(255) NOT NULL,
  short_description TEXT NOT NULL,
  create_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  edit_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  private BOOL DEFAULT FALSE,
  status TINYINT UNSIGNED NOT NULL,
  moderation BOOL DEFAULT FALSE,
  nsfw BOOL DEFAULT FALSE,
  UNIQUE (user_id, public_id_short),
  FOREIGN KEY (user_id) REFERENCES users(id)
)`, (err, result) => {
  if (err) throw err;
});

db.query(`CREATE TABLE IF NOT EXISTS categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(64) NOT NULL UNIQUE,
  name_view VARCHAR(64) NOT NULL UNIQUE,
  count SMALLINT NOT NULL DEFAULT 0
)`, (err, result) => {
  if (err) throw err;
});

db.query(`CREATE TABLE IF NOT EXISTS character_category (
  character_id INT NOT NULL,
  category_id INT NOT NULL,
  PRIMARY KEY (character_id, category_id),
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
)`, (err, result) => {
  if (err) throw err;
});


//LOGS when ddos
if(false){
    const logDirectory = path.join(__dirname, 'logs');
    fs.existsSync(logDirectory) || fs.mkdirSync(logDirectory);

    const accessLogStream = fs.createWriteStream(path.join(logDirectory, 'access.log'), { flags: 'a' });

    app.use(morgan('combined', { stream: accessLogStream }));
}



////////////////////////////////////////////
//********************API*******************

app.use((req, res, next) => {
    const requestUrl = req.originalUrl;
    const origin = req.hostname;
    if (requestUrl.startsWith('/api/') || requestUrl.endsWith('.webp') && false) {
        res.append('Access-Control-Allow-Origin', ['*']);
    } else {
        res.append('Access-Control-Allow-Origin', [origin, 'https//:' + origin]);
    }
    res.append('Access-Control-Allow-Methods', 'GET,PUT,POST,DELETE');
    res.append('Access-Control-Allow-Headers', 'Content-Type');
    next();
});

app.use(function(err, req, res, next) {
    console.error(err.stack);
    res.status(500).json({error: 'Internal Server Error'});
});
app.use(express.static(__dirname + "/public", { refresh: true }));

app.use(cookieParser());
// PROTECT //

function verifyToken(req, res, next) {
    try {
        
        //const token = req.cookies.token; //for requests frfom browser
        const authHeader = req.headers['authorization'];
        const token = authHeader && authHeader.split(' ')[1] || req.cookies.token;
        if (!token) {
            //return res.status(401).json({error: 'Bearer token missing'});
            req.user = false;
            next();
            return;
        }
        
        jwt.verify(token, SECRET_KEY, (err, decoded) => {
            
            try {
                if (err) {
                    return res.status(401).json({error: 'Invalid token'});
                }
                req.user = decoded;
                
                if (cache_ban.has(req.user.userName)) {
                    req.user = false;
                    
                    next();
                    return;
                }
                
                next();
                return;
            } catch (err) {
                console.error(err);
                return res.status(400).json({error: 'Error: unique'});
            }
        });
    } catch (err) {
        console.error(err);
        return res.status(400).json({error: 'Error: unique'});
    }
}



////////////////////////
/////////////////////////
////////////////////////
//***CHARACTERS***//

module.exports.express = express;
module.exports.cache = cache;
module.exports.db = db;
module.exports.https = https;
module.exports.cheerio = cheerio;
module.exports.crypto = crypto;
module.exports.jwt = jwt;
module.exports.apiLimit = apiLimit;
module.exports.regLimit = regLimit;
module.exports.loginLimit = loginLimit;
module.exports.uploadLimit = uploadLimit;

module.exports.verifyToken = verifyToken;
module.exports.SECRET_KEY = SECRET_KEY;
module.exports.path = path;
module.exports.fs = fs;
module.exports.appRoutes = appRoutes;
module.exports.checkUserPermission = checkUserPermission;
module.exports.serverConfig = serverConfig;
module.exports.handleError = handleError;
module.exports.sharp = sharp;
module.exports.uuid = uuid;
module.exports.cache_ban = cache_ban;
module.exports.RECAPTCHA_KEY = RECAPTCHA_KEY;
module.exports.use_reg_recaptcha = use_reg_recaptcha;

// Import characters routes
const charactersRoute = require('./routes/characters');
const serverRoute = require('./routes/server');
const usersRoute = require('./routes/users');
const categoriesRoute = require('./routes/categories');
const moderationRoute = require('./routes/moderation');
// Use characters routes
//app.use('/api/characters', apiLimit, verifyToken, charactersRoutes);

app.use('/api/moderation', apiLimit, moderationRoute);
app.use('/api/characters', apiLimit, charactersRoute);
app.use('/api/server', apiLimit, serverRoute);
app.use('/api/users', apiLimit, usersRoute);
app.use('/api/categories', apiLimit, categoriesRoute);

app.get('/mod', verifyToken, modLimit, (req, res) => {

    try {
        if (req.user !== false) {
            if (checkUserPermission(req.user.status, 7)) {
                return res.sendFile(path.join(__dirname, 'public', 'app', 'modPage.html'));
            }
        }
        
        return res.sendFile(path.join(__dirname, 'public', 'app', 'userPage.html'));

    } catch (err) {
        handleError(res, err);
    }
});

app.get('/characters', apiLimit, (req, res) => {
    try {
        return res.sendFile(path.join(__dirname, 'public', 'app', 'characters.html'));
    } catch (err) {
        handleError(res, err);
    }
});

app.get('/:username', apiLimit,
        param('username')
        .isLength({min: 2, max: 32})
        .matches(/^[A-Za-z0-9_-]+$/), (req, res) => {
    try {
        // Validate the input using express-validator
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(404).send('Not Found');
            //return res.status(400).json({errors: errors.array()});
        }

        // Check if the name contains a dot (.) for files with extensions
        const username = req.params.username.toLowerCase();

        if (appRoutes.indexOf(username) === -1) {
            res.sendFile(path.join(__dirname, 'public', 'app', 'userPage.html'));
        }
    } catch (err) {
        handleError(res, err);
    }
});

app.get('/:username/:public_id_short', apiLimit,
        param('username')
        .isLength({min: 2, max: 64})
        .matches(/^[A-Za-z0-9_-]+$/),
        (req, res) => {
    try {
        // Validate the input using express-validator
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(404).send('Not Found');
            //return res.status(400).json({errors: errors.array()});
        }
        let publicIdShort = req.params.public_id_short.replace('.webp', '');
        if (!/^[A-Za-z0-9]{6}$/.test(publicIdShort)) {
            return res.status(404).send('Not Found');
        }
        const username = req.params.username.toLowerCase();
        if (appRoutes.indexOf(username) === -1) {
            if (!req.path.endsWith('.webp')) {
                res.sendFile(path.join(__dirname, 'public', 'app', 'characterPage.html'));
            } else {
                // Serve image file if requested file has .webp extension
                const filePath = path.join(__dirname, 'public', 'users', username, publicIdShort+'.webp');
                res.sendFile(filePath);
            }
        }
    } catch (err) {
        res.status(404).send('Not Found');
        //handleError(res, err);
    }
});

function checkUserPermission(user_status, min_status){ //user_status (Int), min_statuses - minimum requested status for access
    try {
        user_status = parseInt(user_status);
        min_status = parseInt(min_status);
        if(min_status > 0){
            if (user_status >= min_status) {
                return true;
            } else {
                return false;
            }
        }else{
            throw new Error(`'statuses' is not right format of array`);
        }
    } catch (err) {
        console.log(err);
        return false;
    }
}

function handleError(res, err) {
    console.error(err);
    return res.status(500).json({error: 'Error: unique'});
}

if(ssl){
    var PORT = 80;
    http.createServer(function (req, res) {
        res.writeHead(301, { "Location": "https://" + req.headers['host'] + req.url });
        console.log("server started at port 127.0.0.1:"+PORT);
        res.end();
    }).listen(80);

    PORT = 443;
    var server = https.createServer(SSLoptions, app).listen(PORT, function(){
    console.log("server started at port 127.0.0.1:"+PORT);
});
}else{
    var PORT = 80;
    app.listen(PORT, function() {
        console.log("server started at port "+PORT);

    });
}

/* To pass a variable through middleware
app.use('/server', (req, res, next) => {
  req.count_supply = count_supply;
  next();
}, serverRoutes);
//getSupply();
//setInterval(getSupply, 1000*60*15);
*/
