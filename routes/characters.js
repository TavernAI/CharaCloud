/*
###CHARACTERS STATUS###
0 - Deleted 
2 - On create moderation
4 - Normal

*/
const { apiLimit, cache, db, express, path, fs, verifyToken, checkUserPermission, handleError, serverConfig, sharp, uuid, uploadLimit } = require('../app');


const ExifReader = require('exifreader');
var sanitize_filename = require("sanitize-filename");
const categoryValidator = require('../library/categoryValidator');
const { param, body, validationResult } = require('express-validator');
const utf8Encode = new TextEncoder();
const utf8Decode = new TextDecoder('utf-8', { ignoreBOM: true });

const router = express.Router();

const multer = require('multer');
// configure multer storage
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'uploads/');
    },
    filename: function (req, file, cb) {
        //const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uuid.v4().replace(/-/g, '') + path.extname(file.originalname));
    }
});

const upload = multer({
    storage: storage,
    limits: {
        fileSize: 150000 // maximum file size in bytes (80KB)
    },
    fileFilter: function (req, file, cb) {
        if (serverConfig.moderation_mode === 'maintenance') {
            cb('Maintenance');
            //cb(new Error('Maintenance'));
        } else {
            if (file.mimetype !== 'image/webp') {

                cb('Invalid file type');
            } else {
                cb(null, true);
            }
        }
    }
});

router.get('/', async (req, res) => {
    try {
        let { nsfw } = req.query;
        let sql_nsfw = '';
        if(nsfw !== 'off'){
            nsfw = 'on';
        }
        const searchQuery = req.query.q; // the value of the 'q' parameter in the query string
        
        if (searchQuery) {
            const minLength = 1;
            const maxLength = 50;

            if (!searchQuery || searchQuery.length < 1 || searchQuery.length > 50) {
                res.status(400).json({error: 'Invalid search query.'});
                return;
            }
            sql_nsfw = '';
            if (nsfw === 'off') {
                sql_nsfw = 'AND characters.nsfw = false';
            }
            const queryString = `
            SELECT characters.*, GROUP_CONCAT(categories.name) AS categories
            FROM characters
            LEFT JOIN character_category ON characters.id = character_category.character_id
            LEFT JOIN categories ON character_category.category_id = categories.id
            WHERE characters.name LIKE ? AND characters.status = 4 ${sql_nsfw}
            GROUP BY characters.id LIMIT 15
            `;
            const searchValue = `%${searchQuery}%`;
            db.query(queryString, [searchValue], (err, characterResults) => {
                if (err)
                    handleError(res, err);

                const categoryQueryString = `
                SELECT * FROM categories
                WHERE name LIKE ?
                LIMIT 15
                `;
                db.query(categoryQueryString, [searchValue], (err, categoryResults) => {
                    if (err)
                        handleError(res, err);

                    return res.status(200).json({
                        characters: characterResults,
                        categories: categoryResults
                    });
                });
            });
        } else {
            const perPage = 10; // number of results per page
            const page = req.query.page || 1; // current page, default to 1
            const offset = (page - 1) * perPage; // calculate offset
            sql_nsfw = '';
            if (nsfw === 'off') {
                sql_nsfw = 'AND nsfw = false';
            }
            db.query(`SELECT * FROM characters WHERE status = 4 ${sql_nsfw} ORDER BY create_date DESC LIMIT ?, ?`, [offset, perPage], (err, result) => {
                if (err)
                    handleError(res, err);

                // Get total number of characters
                sql_nsfw = '';
                if (nsfw === 'off') {
                    sql_nsfw = ' WHERE nsfw = false';
                }
                db.query(`SELECT COUNT(*) as count FROM characters${sql_nsfw}`, (err, countResult) => {
                    try {
                        if (err)
                            handleError(res, err);

                        const total = countResult[0].count;
                        const totalPages = Math.ceil(total / perPage);

                        return res.status(200).json({
                            characters: result,
                            currentPage: page,
                            totalPages: totalPages,
                            totalResults: total
                        });
                    } catch (err) {
                        handleError(res, err);
                    }
                });
            });

        }
    } catch (err) {
        handleError(res, err);
    }
});


router.get('/board', async (req, res) => { // Route for charaCloud main page
    try {
        let { nsfw } = req.query;
        let sql_nsfw = '';
        if(nsfw !== 'off'){
            nsfw = 'on';
        }
        let cacheKey = 'board';
        if(nsfw === 'off'){
            cacheKey = 'board_nsfw_off';
        }
        const cachedResult = cache.get(cacheKey);
        
        if (cachedResult) {
            //console.log('Returning cached result');
            return res.status(200).json(cachedResult);
        }

        const categoryQuery = `
        SELECT name_view
        FROM categories
        WHERE count > 4
        ORDER BY RAND()
        LIMIT 10;
        `;
        
        db.query(categoryQuery, (err, categories) => {
            try {
            if (err)
                throw err;
            //categories[0] = {};
            //categories[0].name = 'Anime';
            sql_nsfw = '';
            if (nsfw === 'off') {
                sql_nsfw = 'AND characters.nsfw = false';
            }
            const charactersByCategoryQuery = `
            SELECT characters.*, categories.name AS category_name
            FROM characters
            LEFT JOIN character_category ON characters.id = character_category.character_id
            LEFT JOIN categories ON character_category.category_id = categories.id
            WHERE categories.name IN (?)
            AND characters.status = 4 ${sql_nsfw}
            ORDER BY RAND()
            LIMIT 25
            `;
             
            const categoryNames = categories.map(category => category.name_view);
            const characterQueries = categoryNames.map(categoryName => {
                return new Promise((resolve, reject) => {
                    let categoryNameView = categoryName;
                    categoryName = categoryName.toLowerCase();
                    db.query(charactersByCategoryQuery, [categoryName], (err, characters) => {
                        if (err)
                            reject(err);
                        resolve({category_name: categoryName, category_name_view: categoryNameView, characters: characters});
                    });
                });
            });
            sql_nsfw = '';
            if (nsfw === 'off') {
                sql_nsfw = 'AND nsfw = false';
            }
            const recentCharactersQuery = `SELECT * FROM characters WHERE status = 4 ${sql_nsfw} ORDER BY create_date DESC LIMIT 35`;

            characterQueries.push(new Promise((resolve, reject) => {
                db.query(recentCharactersQuery, (err, characters) => {
                    if (err)
                        reject(err);
                    resolve({category_name: '$recent', category_name_view: '$Recent', characters: characters});
                });
            }));
            sql_nsfw = '';
            if (nsfw === 'off') {
                sql_nsfw = 'AND nsfw = false';
            }
            const randomCharactersQuery = `SELECT * FROM characters WHERE status = 4 ${sql_nsfw} ORDER BY RAND() LIMIT 35;`;
            
            characterQueries.push(new Promise((resolve, reject) => {
                db.query(randomCharactersQuery, (err, characters) => {
                    if (err)
                        reject(err);
                    resolve({category_name: '$random', category_name_view: '$Recent', characters: characters});
                });
            }));
            
            Promise.all(characterQueries)
            .then(results => {
                const result = results.reduce((acc, val) => {
                    acc[val.category_name] = {};
                    acc[val.category_name].characters = val.characters;
                    acc[val.category_name].view = val.category_name_view;
                    return acc;
                }, {});
                
                let board = [];
                board[0] = {name: '$recent', name_view: '$Recent', characters: result['$recent'].characters};
                board[1] = {name: '$random', name_view: '$Random',  characters: result['$random'].characters};
                delete result["$recent"];
                delete result["$random"];
                for (const key in result) {
                    if (result.hasOwnProperty(key)) {
                        board.push({
                            name: key,
                            name_view: result[key].view,
                            characters: result[key].characters
                        });
                    }
                }
                cache.set(cacheKey, board);
                return res.status(200).json(board);
            })
            .catch(err => {
                throw err;
            });
            } catch (err) {
                handleError(res, err);
            }
        });
    } catch (err) {
        handleError(res, err);
    }

});

router.get('/:username/:public_id_short',
        param('username')
        .isLength({min: 2, max: 32})
        .matches(/^[A-Za-z0-9_-]+$/),
        param('public_id_short')
        .isLength(6)
        .matches(/^[A-Za-z0-9]+$/), (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(422).json({error: 'Validation Error'});
            //return res.status(400).json({errors: errors.array()});
        }
        const username = req.params.username.toLowerCase();
        const public_id_short = req.params.public_id_short.toLowerCase();

        db.query(`
      SELECT u.name AS username, c.public_id, c.public_id_short, c.name AS character_name, c.status, c.moderation, c.short_description, c.create_date, c.edit_date,
             GROUP_CONCAT(DISTINCT t.name ORDER BY t.id SEPARATOR ',') AS categories
      FROM users u
      INNER JOIN characters c ON u.id = c.user_id
      LEFT JOIN character_category ct ON c.id = ct.character_id
      LEFT JOIN categories t ON ct.category_id = t.id
      WHERE u.name = ? AND c.public_id_short = ? AND c.status = 4
      GROUP BY c.id
      LIMIT 1`,
                [username, public_id_short],
                (error, results, fields) => {
            try {
                if (error) {
                    console.error(error);
                    res.status(500).json({error: 'Internal Server Error'});
                    return;
                }

                if (results.length === 0) {
                    res.status(404).json({error: 'Not Found'});
                    return;
                }
                let categories = categoryValidator(results[0].categories);
                if (categories === false)
                    categories = [];
                const character = {
                    username: results[0].username,
                    public_id: results[0].public_id,
                    public_id_short: results[0].public_id_short,
                    name: results[0].character_name,
                    shortDescription: results[0].short_description,
                    createDate: results[0].create_date,
                    editDate: results[0].edit_date,
                    categories: categories
                };
                return res.status(200).json(character);
            } catch (err) {
                handleError(res, err);
            }
        });
    } catch (err) {
        handleError(res, err);
    }
});

router.post('/', uploadLimit, verifyToken, upload.single('image'), async (req, res) => { // Add character
    try {
        if (!checkUserPermission(req.user.status, 3)) {
            return res.status(403).json({error: 'Access denied'});
        }
        addEditCharacter(req, res, req.file, 'add');
    } catch (err) {
        handleError(res, err);
    }
});

router.post('/:username/:public_id_short', // Edit character
        param('username')
        .isLength({min: 2, max: 32})
        .matches(/^[A-Za-z0-9_-]+$/),
        param('public_id_short')
        .isLength(6)
        .matches(/^[A-Za-z0-9]+$/), uploadLimit, verifyToken, upload.single('image'), (req, res) => { 
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(422).json({error: 'Validation Error'});
            //return res.status(400).json({errors: errors.array()});
        }
        const username = req.params.username.toLowerCase();
        const public_id_short = req.params.public_id_short.toLowerCase();
        
        if (!checkUserPermission(req.user.status, 3)  || req.user.userName !== username) {
            return res.status(403).json({error: 'Access denied'});
        }
        addEditCharacter(req, res, req.file, 'edit');
    } catch (err) {
        handleError(res, err);
    }
});


router.delete('/:username/:public_id_short',
        param('username')
        .isLength({min: 2, max: 32})
        .matches(/^[A-Za-z0-9_-]+$/),
        param('public_id_short')
        .isLength(6)
        .matches(/^[A-Za-z0-9]+$/), verifyToken, (req, res) => { // Delete character
    try {
        if (serverConfig.moderation_mode === 'maintenance') {
            return res.status(503).json({error: 'Maintenance' });
        }
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(422).json({error: 'Validation Error'});
            //return res.status(400).json({errors: errors.array()});
        }
        const username = req.params.username.toLowerCase();
        const public_id_short = req.params.public_id_short.toLowerCase();
        if (!checkUserPermission(req.user.status, 3) || (req.user.userName !== username && req.user.status !== 7 && req.user.status !== 8)) {
            return res.status(403).json({error: 'Access denied'});
        }

        let mode = req.query.mode;
        if(mode === undefined || mode === ""){
            mode = "default";
        }
        // Check if character exists
        db.query('SELECT * FROM characters WHERE public_id_short = ? AND user_name = ? AND status != 0', [public_id_short, username],
                (error, results, fields) => {
            try {
                if (error) {
                    console.error(error);
                    return res.status(500).json({error: 'Internal Server Error'});
                }
                if (results.length === 0) {
                    return res.status(404).json({error: 'Character not found'});
                }
                let sql;
                if (mode === 'default') {
                    // Delete webp file
                    const imagePath = `public/users/${username}/${public_id_short}.webp`;

                    try {
                        if (fs.existsSync(imagePath)) {
                            // Delete the file
                            fs.unlinkSync(imagePath);
                        }
                    } catch (err) {
                        console.log(err);
                    }
                    const imagePathModeration = `public/users/${username}/moderation/${public_id_short}.webp`;
                    try {
                        if (fs.existsSync(imagePathModeration)) {
                            // Delete the file
                            fs.unlinkSync(imagePathModeration);
                        }
                    } catch (err) {
                        console.log(err);
                    }
                    sql = 'UPDATE characters SET status = 0 WHERE public_id_short = ? AND user_name = ?';
                }else if(mode === 'moderation_edit'){
                    const imagePathModeration = `public/users/${username}/moderation/${public_id_short}.webp`;
                    try {
                        if (fs.existsSync(imagePathModeration)) {
                            // Delete the file
                            fs.unlinkSync(imagePathModeration);
                        }
                    } catch (err) {
                        console.log(err);
                    }
                    sql = 'UPDATE characters SET moderation = false WHERE public_id_short = ? AND user_name = ?';
                }else{
                    return res.status(422).json({error: `Wrong "mode"`});
                }

                // Soft delete: update status to 0
                // Hard delete: update status to 0 and delete webp file

                db.query(sql, [public_id_short, username],
                        (error, results, fields) => {
                    try {
                        if (error) {
                            console.error(error);
                            return res.status(500).json({error: 'Internal Server Error'});
                        }
                        return res.status(200).json({message: 'Character deleted'});
                    } catch (err) {
                        handleError(res, err);
                    }
                });
            } catch (err) {
                handleError(res, err);
            }
        });
    } catch (err) {
        handleError(res, err);
    }
});



async function getCharacterByPublicShortID(username, public_id_short) {
    return new Promise((resolve, reject) => {
        db.query('SELECT * FROM characters WHERE user_name = ? AND public_id_short = ?', [username, public_id_short], (err, result) => {
            if (err) {
                reject(err);
            } else {
                resolve(result);
            }
        });
    });
}

async function getCharacterByPublicID(public_id) {
    return new Promise((resolve, reject) => {
        db.query('SELECT * FROM characters WHERE status > 0 AND public_id = ?', [public_id], (err, result) => {
            if (err) {
                reject(err);
            } else {
                resolve(result);
            }
        });
    });
}

function addEditCharacter(req, res, fileData, type) {
    let user_id;
    let username;
    let imagePath;
    let date_now = Date.now();
    let db_date;
    let filename;
    let create_date_online;
    try {
        if (type !== 'add' && type !== 'edit') {
            console.log('Wrong type in characters.js addEditCharacter()');
            return res.status(400).json({error: 'Error: unique'});
        }
        user_id = req.user.userId;
        username = req.user.userName;
        imagePath = fileData.path;
        filename = fileData.filename;
        username_view = req.user.userNameView;

        // Check image dimensions and size
        sharp(imagePath)
                .metadata()
                .then(async (metadata) => {
                    sharp.cache(false);
                    try {
                        if (metadata.format !== 'webp') {
                            fs.unlinkSync(imagePath);
                            return res.status(400).json({error: 'Only webp images are allowed'});
                        }
                        if (metadata.width !== 400 || metadata.height !== 600) {
                            fs.unlinkSync(imagePath);
                            return res.status(400).json({error: 'Image must be 600x400 pixels'});
                        }
                        if (req.file.size > 800000) {
                            fs.unlinkSync(imagePath);
                            return res.status(400).json({error: 'Image must be less than 80KB'});
                        }

                        // Read EXIF UserComment from image
                        get_character_data = await charaRead(imagePath);
                        
                        if (get_character_data.public_id !== undefined && type === 'add') { // Cecking for already existing this card for create
                            const alphanumericRegex = /^[a-zA-Z0-9]+$/;
                            if (alphanumericRegex.test(get_character_data.public_id) && get_character_data.public_id.length === 32) {
                                let result = await getCharacterByPublicID(get_character_data.public_id);
                                if (result.length > 0) {
                                    fs.unlinkSync(imagePath);
                                    return res.status(409).json({error: 'Character with this ID already exist'});
                                }
                            } else {
                                fs.unlinkSync(imagePath);
                                return res.status(422).json({error: 'Card validation error'});
                            }
                        }
                        if (get_character_data !== false) {

                            sharp.cache(false);

                            //const exif = data.toString('utf-8').match(/UserComment={.*}/g)[0];
                            //const jsonData = JSON.parse(exif.substring(13));
                            // Check for errors in JSON data
                            if (get_character_data.name === undefined && get_character_data.name.length == 0) {
                                fs.unlinkSync(imagePath);
                                return res.status(400).json({error: 'Wrong character data'});
                            }
                            let oldPath;
                            let public_id;
                            let public_id_short;
                            let newPath;
                            let character_data;
                            let is_premod = false;
                            
                            switch(serverConfig.moderation_mode){
                                case 'off_for_all_users':
                                    is_premod = false;
                                    break;
                                case 'on_for_premod_users':
                                    if(req.user.status === 3){
                                        is_premod = true;
                                    }else{
                                        is_premod = false;
                                    }
                                    break;
                                case 'on_for_all_users':
                                    if(req.user.status < 7){
                                        is_premod = true;
                                    }else{
                                        is_premod = false;
                                    }
                                    break;
                                    
                                case 'maintenance':
                                    return res.status(503).json({error: 'Maintenance'});
                                    break;
                            }
                            if (type === 'add') {
                                // CHECKING FOR ADD CHARACTER
                                oldPath = imagePath;
                                filename = sanitize_filename(filename);
                                public_id = filename.replace('.webp', '');
                                public_id_short = public_id.substr(0, 6);
                                if (is_premod) {
                                    newPath = `public/users/${username}/moderation/${public_id_short}.webp`;
                                } else {
                                    newPath = `public/users/${username}/${public_id_short}.webp`;
                                }

                                get_character_data.public_id = public_id;
                                get_character_data.public_id_short = public_id_short;
                                get_character_data.user_name = username;
                                character_data = charaFormatData(get_character_data);
                                if (character_data === false) {
                                    fs.unlinkSync(imagePath);
                                    console.log('Error in let character_data = charaFormatData(get_character_data);');
                                    return res.status(400).json({error: 'Error: charaFormatData'});
                                }
                                date_now = Math.floor(date_now / 1000) * 1000;
                                character_data.create_date_online = date_now;
                                character_data.edit_date_online = date_now;
                                

                            } else if (type === 'edit') {
                                // CHECKING FOR EDIT CHARACTER
                                username = req.params.username;
                                public_id_short = req.params.public_id_short;
                                //let result = await db.query('SELECT id, name, public_id, create_date FROM characters WHERE user_name AND public_id_short = ?', [username, public_id_short]);
                                let result = await getCharacterByPublicShortID(username, public_id_short);
                                
                                if (result.length > 0) {
                                    if (username === result[0].user_name) {
                                        character_data = charaFormatData(get_character_data);

                                        const dateObj = new Date(result[0].create_date);
                                        create_date_online = dateObj.getTime();
                                        character_data.create_date_online = create_date_online;

                                        character_data.edit_date_online = Date.now();
                                        if (get_character_data.public_id === result[0].public_id && get_character_data.public_id_short === result[0].public_id_short &&
                                                get_character_data.user_name === result[0].user_name)
                                        {
                                            public_id = get_character_data.public_id;
                                            oldPath = imagePath;
                                            if (is_premod) {
                                                newPath = `public/users/${username}/moderation/${public_id_short}.webp`;
                                            } else {
                                                newPath = `public/users/${username}/${result[0].public_id_short}.webp`;
                                            }
                                            
                                            if (character_data === false) {
                                                console.log('Error in let character_data = charaFormatData(get_character_data);');
                                                return res.status(400).json({error: 'Error: unique'});
                                            }
                                        } else {
                                            if (get_character_data.public_id !== result[0].public_id) {
                                                console.log(`Public ID doesn't match: expected ${result[0].public_id}, got ${get_character_data.public_id}`);
                                            }
                                            if (get_character_data.public_id_short !== result[0].public_id_short) {
                                                console.log(`Public ID short doesn't match: expected ${result[0].public_id_short}, got ${get_character_data.public_id_short}`);
                                            }
                                            if (get_character_data.name !== result[0].name) {
                                                console.log(`Name doesn't match: expected ${result[0].name}, got ${get_character_data.name}`);
                                            }
                                            if (get_character_data.user_name !== result[0].user_name) {
                                                console.log(`User name doesn't match: expected ${result[0].user_name}, got ${get_character_data.user_name}`);
                                            }
                                            //console.log(`Wrong card format User: ${username}, Card ID: ${result[0].id}`);
                                            return res.status(403).json({error: 'Wrong card format'});
                                        }

                                    } else {
                                        console.log('User access denial for edit character User:' + username);
                                        return res.status(400).json({error: 'Error: unique'});
                                    }
                                } else {
                                    console.log(`No character found with ${username}/${public_id_short}`);
                                    return res.status(404).json({error: 'No character found'});
                                }

                            }
                            if (character_data.personality.length > 1028) {
                                character_data.personality = character_data.personality.substring(0, 1028);
                            }
                            character_data.user_name_view = username_view;
                            let save_json_character_data = JSON.stringify(character_data);
                            
                            //fs.renameSync(oldPath, newPath);

                            // CATEGORIES CHECKING
                            if(!validateCategorysArray(character_data.categories)){
                                return res.status(422).json({error: 'Validation categories error'});
                            }
                            let this_short_description = character_data.short_description;
                            this_short_description = this_short_description.trim();
                            if(character_data.short_description.length === 0){
                                this_short_description = character_data.personality;
                            }

                            // ADDING EDITING PROCESS
                            if (type === 'add') {
                                
                                // Add character to MySQL database
                                db_date = new Date(date_now);
                                const character = {
                                    public_id: public_id,
                                    public_id_short: public_id_short,
                                    user_id: user_id,
                                    user_name: username,
                                    user_name_view: username_view,
                                    name: character_data.name,
                                    short_description: this_short_description,
                                    create_date: db_date,
                                    edit_date: db_date,
                                    moderation: is_premod,
                                    nsfw: character_data.nsfw
                                };
                                if(is_premod){
                                    character.status = 2;
                                }else{
                                    character.status = 4;
                                }
                                
                                db.beginTransaction(async (err) => {
                                    try {
                                        if (err) {
                                            fs.unlinkSync(imagePath);
                                            return res.status(500).json({error: err.message});
                                        }
                                        
                                        db.query('INSERT INTO characters SET ?', [character], async (err, result) => {
                                            try {
                                                if (err) {
                                                    db.rollback((err_rollback) => {
                                                        console.log(err);
                                                        return res.status(500).json({error: 'Internal server error'});
                                                    });
                                                } else {
                                                    let is_created = await charaWrite(oldPath, newPath, save_json_character_data);
                                                    fs.unlinkSync(imagePath);
                                                    if (is_created === false) {
                                                        db.rollback((err_rollback) => {
                                                            console.log('Error in "Add" let is_created = await charaWrite(oldPath, newPath, save_json_character_data);');
                                                            return res.status(400).json({error: 'Error: unique'});
                                                        });
                                                    } else {
                                                        db.commit((err) => {
                                                            try {
                                                                if (err) {
                                                                    db.rollback((err_rollback) => {
                                                                        handleError(res, err);
                                                                    });
                                                                } else {
                                                                    updateCharacterCategorys(public_id, character_data.categories, function (err) {
                                                                        if (err) {
                                                                                console.log(err);
                                                                                //handleError(res, err);
                                                                                // handle the error here
                                                                            } else {
                                                                                // handle the success case here
                                                                                //return res.status(200).json({public_id: public_id});
                                                                            }
                                                                            return res.status(200).json({public_id: public_id, premod: is_premod});
                                                                    });
                                                                    
                                                                }
                                                            } catch (err) {
                                                                handleError(res, err);
                                                            }
                                                        });
                                                    }
                                                }
                                            } catch (err) {
                                                handleError(res, err);
                                            }
                                        });

                                    } catch (err) {
                                        fs.unlinkSync(imagePath);
                                        handleError(res, err);

                                    }
                                });

                            } else if (type === 'edit') {
                                db_date = new Date(date_now);
                                const updateData = {
                                    name: character_data.name,
                                    short_description: this_short_description,
                                    moderation: is_premod,
                                    edit_date: db_date,
                                    nsfw: character_data.nsfw
                                };
                                db.beginTransaction(async (err) => {
                                    try {
                                        if (err) {
                                            fs.unlinkSync(imagePath);
                                            return res.status(500).json({error: err.message});
                                        }
                                        db.query('UPDATE characters SET ? WHERE public_id_short = ? AND user_name = ?', [updateData, public_id_short, username], async (err, result) => {
                                            try {
                                                if (err) {
                                                    db.rollback((err_rollback) => {
                                                        console.log(err);
                                                        return res.status(500).json({error: 'Internal server error'});
                                                    });
                                                } else {

                                                    // Check if any rows were affected by the update query
                                                    if (result.affectedRows === 0) {
                                                        return res.status(404).json({error: 'Character not found'});
                                                    } else {
                                                        try {
                                                            let is_created = await charaWrite(oldPath, newPath, save_json_character_data);
                                                            fs.unlinkSync(imagePath);
                                                            if (is_created === false) {
                                                                db.rollback((err_rollback) => {
                                                                    console.log('Error in "Edit" let is_created = await charaWrite(oldPath, newPath, save_json_character_data);');
                                                                    return res.status(400).json({error: 'Error: unique'});
                                                                });
                                                            } else {
                                                                db.commit((err) => {
                                                                    if (err) {
                                                                        db.rollback((err_rollback) => {
                                                                            handleError(res, err);
                                                                        });
                                                                    } else {
                                                                        updateCharacterCategorys(public_id, character_data.categories, function (err) {
                                                                            if (err) {
                                                                                console.log(err);
                                                                                //handleError(res, err);
                                                                                // handle the error here
                                                                            } else {
                                                                                //console.log('Character categories updated successfully!');
                                                                                // handle the success case here
                                                                                //return res.status(200).json({public_id: public_id});
                                                                            }
                                                                            return res.status(200).json({public_id: public_id, premod: is_premod});
                                                                        });
                                                                        
                                                                    }
                                                                });
                                                            }
                                                        } catch (err) {
                                                            handleError(res, err);
                                                        }
                                                    }
                                                }

                                            } catch (err) {
                                                fs.unlinkSync(imagePath);
                                                handleError(res, err);
                                            }
                                        });
                                    } catch (err) {
                                        fs.unlinkSync(imagePath);
                                        handleError(res, err);
                                    }
                                });
                            }

                        } else {
                            return res.status(422).json({error: 'Wrong character card validation'});
                        }
                    } catch (err) {
                        handleError(res, err);

                    }
                })
                .catch((err) => {
                    handleError(res, err);
                });
    } catch (err) {
        handleError(res, err);

    }
}

function checkCharaProp(prop) {
  return (String(prop) || '')
      .replace(/[\u2018\u2019‘’]/g, "'")
      .replace(/[\u201C\u201D“”]/g, '"');
}
function charaFormatData(data){
    try {
        if(data.name === undefined || data.name === null){
            return false;
        }
        let name = data.name;
        name = checkCharaProp(name);
        name = sanitize_filename(name);
        if(name.length === 0 || name.length > 64){
            return false;
        }
        
        let create_date_online;
        let edit_date_online;
        if(data.create_date_online === undefined){
            create_date_online = Date.now();
        }else{
            create_date_online = data.create_date_online;
        }
        if(data.edit_date_online === undefined){
            edit_date_online = Date.now();
        }else{
            edit_date_online = data.edit_date_online;
        }
        
        let create_date_local;
        let edit_date_local;
        if(data.create_date_local === undefined){
            create_date_local = Date.now();
        }else{
            create_date_local = data.create_date_local;
        }
        if(data.edit_date_local === undefined){
            edit_date_local = Date.now();
        }else{
            edit_date_local = data.edit_date_local;
        }

        if (data.nsfw === undefined) {
            data.nsfw = false;
        } else if (data.nsfw !== false) {
            data.nsfw = true;
        }
    
        let char = {public_id: checkCharaProp(data.public_id), public_id_short: checkCharaProp(data.public_id_short), user_name: checkCharaProp(data.user_name), user_name_view: checkCharaProp(data.user_name_view), name: name, description: checkCharaProp(data.description), short_description: checkCharaProp(data.short_description), personality: checkCharaProp(data.personality), first_mes: checkCharaProp(data.first_mes), chat: Date.now(), mes_example: checkCharaProp(data.mes_example), scenario: checkCharaProp(data.scenario), categories: data.categories, create_date_online: create_date_online, edit_date_online: edit_date_online, create_date_local: create_date_local, edit_date_local: edit_date_local, online: true, nsfw: data.nsfw};

        return char;
    }catch (err) {
        console.log(err);
        return false;
    }
}

async function charaRead(img_url){
    try {
        sharp.cache(false);
        let char_data;
        const exif_data = await ExifReader.load(fs.readFileSync(img_url));
        if(exif_data['UserComment']['description']){
            let description = exif_data['UserComment']['description'];
            try {
                char_data = JSON.parse(description);
            } catch {
                const byteArr = description.split(",").map(Number);
                const uint8Array = new Uint8Array(byteArr);
                const char_data_string = utf8Decode.decode(uint8Array);
                char_data = JSON.parse(char_data_string);
            }
        } else {
            console.log('No description found in EXIF data.');
            return false;
        }
        return char_data;
    } catch (err) {
        console.log(err);
        return false;
    }
}
async function charaWrite(source_img, target_img, cahracter_data){
    try {
        // Load the image in any format
        sharp.cache(false);
        
        const imageBuffer = fs.readFileSync(source_img);
        let stringByteArray = utf8Encode.encode(cahracter_data).toString();
        const processedImage = await sharp(imageBuffer).webp({'quality':95}).withMetadata({
                          exif: {
                              IFD0: {
                                  UserComment: stringByteArray
                              }
                          }
                      }).toBuffer();
        fs.writeFileSync(target_img, processedImage);
        return true;
    } catch (err) {
        console.log(err);
        return false;
    }
}

function updateCharacterCategorys(publicId, categoriesArray, callback) {
    db.beginTransaction(function (err) {
        if (err) {
            return callback(err);
        }
        db.query('DELETE FROM character_category WHERE character_id = (SELECT id FROM characters WHERE public_id = ?)', [publicId], function (err, result) {
            if (err) {
                return db.rollback(function () {
                    callback(err);
                });
            }
            if (categoriesArray.length > 0) {
                var categoryValues = [];
                for (var i = 0; i < categoriesArray.length; i++) {
                    categoryValues.push([categoriesArray[i].toLowerCase(), categoriesArray[i]]);
                }
                db.query('INSERT INTO categories (name, name_view) VALUES ? ON DUPLICATE KEY UPDATE name=name, name_view=name_view', [categoryValues], function (err, result) {
                    if (err) {
                        return db.rollback(function () {
                            callback(err);
                        });
                    }
                    for (var i = 0; i < categoriesArray.length; i++) {
                        categoriesArray[i] = categoriesArray[i].toLowerCase();
                    }
                    db.query('INSERT INTO character_category (character_id, category_id) SELECT c.id, categories.id FROM characters c CROSS JOIN categories WHERE public_id = ? AND categories.name IN (?)', [publicId, categoriesArray], function (err, result) {
                        if (err) {
                            return db.rollback(function () {
                                callback(err);
                            });
                        }
                        db.query('UPDATE categories SET count = (SELECT COUNT(category_id) FROM character_category WHERE category_id = categories.id) WHERE id IN (SELECT DISTINCT category_id FROM character_category)', function (err, result) {
                            if (err) {
                                return db.rollback(function () {
                                    callback(err);
                                });
                            }
                            db.query('DELETE FROM categories WHERE id NOT IN (SELECT DISTINCT category_id FROM character_category)', function (err, result) {
                                if (err) {
                                    return db.rollback(function () {
                                        callback(err);
                                    });
                                }
                                db.commit(function (err) {
                                    if (err) {
                                        return db.rollback(function () {
                                            callback(err);
                                        });
                                    }
                                    callback();
                                });
                            });
                        });
                    });
                });
            } else {
                db.query('DELETE FROM categories WHERE id NOT IN (SELECT DISTINCT category_id FROM character_category)', function (err, result) {
                    if (err) {
                        return db.rollback(function () {
                            callback(err);
                        });
                    }
                    db.commit(function (err) {
                        if (err) {
                            return db.rollback(function () {
                                callback(err);
                            });
                        }
                        callback();
                    });
                });
            }
        });
    });
}

function validateCategorysArray(categoriesArray) {
    try {
        if (!Array.isArray(categoriesArray) || categoriesArray.length < 0 || categoriesArray.length > 12) {
            return false;
        }
        for (var i = 0; i < categoriesArray.length; i++) {
            var category = categoriesArray[i].trim();
            if (typeof category !== 'string' || !/^[A-Za-z0-9_\- ]{2,32}$/.test(category)) {
                return false;
            }
        }
        return true;
    } catch (err) {
        console.log(err);
        return false;
    }
}
module.exports = router;