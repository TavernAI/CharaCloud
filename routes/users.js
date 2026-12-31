/*
###USER STATUS###
0 - Deleted (Deleted character folder)
1 - Banned (Character folder saved)
3 - Premod user status
4 - Normal user status
7 - Moderator (Access for most moderation functions)
8 - Admin  (Access for all functions)

*/
const { apiLimit, cache, db, express, jwt, verifyToken, SECRET_KEY, crypto, appRoutes, fs, path, checkUserPermission, serverConfig, 
    handleError, sharp, uuid, regLimit, loginLimit, RECAPTCHA_KEY, use_reg_recaptcha, https } = require('../app');
const { param, body, validationResult } = require('express-validator');
const sanitize_filename = require("sanitize-filename");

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
        fileSize: 20000 // maximum file size in bytes (10KB)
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

router.get('/', verifyToken, (req, res) => {
    try {
        if (!checkUserPermission(req.user.status, 7)) {
            return res.status(403).json({error: 'Access denied'});
        }
        const query = 'SELECT id, name, name_view, email, status, registration_date, last_action_date FROM users';
        db.query(query, (err, results) => {
            try {
                if (err) {
                    return res.status(500).json({error: err.message});
                }

                if (results.length === 0) {
                    return res.status(401).json({error: 'Invalid credentials'});
                }

                const users = results;

                res.status(200).json(users);
            } catch (err) {
                handleError(res, err);
            }
        });
    } catch (err) {
        handleError(res, err);
    }
});

router.get('/:username/characters', 
        param('username')
        .isLength({max: 32})
        .matches(/^[A-Za-z0-9_-]+$/), verifyToken, (req, res) => {
    try {
        let { nsfw } = req.query;
        let sql_nsfw = '';
        if(nsfw !== 'off'){
            nsfw = 'on';
        }
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(404).json({error: 'Not Found'});
            //return res.status(400).json({errors: errors.array()});
        }
        
        let username = req.params.username.toLowerCase();
        let resultsPerPage = req.query.perpage || 25;
        let page = req.query.page || 1;
        
        if (isNaN(resultsPerPage) || resultsPerPage < 1 || resultsPerPage > 25) {
            resultsPerPage = 25;
        }else{
            resultsPerPage = parseInt(resultsPerPage);
        }

        if (isNaN(page) || page < 1 || page > 99999) {
            page = 1;
        }else{
            page = parseInt(page);
        }
        const offset = (page - 1) * resultsPerPage;
        
        let min_characters_status;
        if(req.user.userName === username){
            min_characters_status = 2;
        }else{
            min_characters_status = 4;
        }
        
        db.query(
            `SELECT id, name, name_view, email, registration_date, last_action_date, status FROM users
            WHERE name = ? AND status >= 1`,
            [username],
            (error, results, fields) => {
            try {
                if (error) {
                    console.error(error);
                    res.status(500).json({error: 'Internal Server Error'});
                    return;
                }

                if (results.length === 0) {
                    res.status(404).json({error: 'User Not Found'});
                    return;
                }
                
                let user_status = results.user_status;
                if(user_status > 4){
                    user_status = 4;
                }

                const user = {
                    //id: results[0].id,
                    name: results[0].name,
                    name_view: results[0].name_view,
                    status: results[0].status,
                    //email: results[0].email,
                    registrationDate: results[0].registration_date,
                    //lastActionDate: results[0].last_action_date,
                    characters: []
                };
                sql_nsfw = '';
                if (nsfw === 'off') {
                    sql_nsfw = 'AND nsfw = false';
                }
                db.query(
                        `SELECT * FROM characters
                        WHERE user_name = ? AND status >= ? ${sql_nsfw}
                        ORDER BY id DESC
                        LIMIT ? OFFSET ?`,
                        [username, min_characters_status, resultsPerPage, offset],
                        (error, ch_results, fields) => {
                            
                    try {
                        let currentCharacter = null;
                        ch_results.forEach(row => {
                            


                                // Create a new character object
                                currentCharacter = {
                                    //id: row.character_id,
                                    public_id: row.public_id,
                                    public_id_short: row.public_id_short,
                                    name: row.name,
                                    moderation: row.moderation,
                                    status: row.status,
                                    shortDescription: row.short_description,
                                    createDate: row.create_date,
                                    editDate: row.edit_date,
                                    categories: []
                                };
                                
                                user.characters.push(currentCharacter);


                            /*
                             if (row.category_id) {
                             // Add the category to the current character
                             currentCharacter.categories.push({
                             //id: row.category_id,
                             name: row.category_name
                             });
                             }
                             */
                        });
                        sql_nsfw = '';
                        if (nsfw === 'off') {
                            sql_nsfw = ' AND nsfw = false';
                        }
                        const countQuery = `SELECT COUNT(*) AS count
                        FROM users u
                        LEFT JOIN characters c ON u.id = c.user_id
                        WHERE u.name = ? AND u.status >= 3 AND c.status >= ?${sql_nsfw}`;
                        db.query(countQuery, [username, min_characters_status], (error, results, fields) => {
                            try {
                                if (error) {
                                    console.error(error);
                                    res.status(500).json({error: 'Internal Server Error'});
                                    return;
                                }

                                user.charactersCount = results[0].count;
                                res.status(200).json(user);

                                // Execute the main query to fetch the characters
                                // and return the results as before
                            } catch (err) {
                                console.error(err);
                                return res.status(400).json({error: 'Error: unique'});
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
    } catch (err) {
        handleError(res, err);
    }
});

router.get('/profile', verifyToken, (req, res) => {
    return res.sendStatus(404);
    try {
        if (req.user !== false) {
            let id = req.user.userId;
            id = parseInt(id);
            const query = 'SELECT id, name, name_view, email, status, registration_date, last_action_date FROM users WHERE id = ?';
            db.query(query, [id], (err, results) => {
                try {
                    if (err) {
                        return res.status(500).json({error: err.message});
                    }

                    if (results.length === 0) {
                        return res.status(401).json({error: 'Invalid credentials'});
                    }

                    const user = results[0];

                    res.status(200).json(user);
                } catch (err) {
                    handleError(res, err);
                }
            });
        }else{
            return res.status(401).json({error: 'Invalid token'});
        }
    } catch (err) {
        handleError(res, err);
    }
});

router.post('/registration', [
    body('name').isLength({ min: 2, max: 32 }).matches(/^[A-Za-z0-9_]+$/),
    body('email').optional().isLength({ max: 128 }).optional(),
    body('password').isLength({ min: 64, max: 64 })
  ], regLimit, async (req, res) => {
    try {
        if (serverConfig.moderation_mode === 'maintenance') {
            return res.status(503).json({error: 'Maintenance' });
        }
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(422).json({error: errors.array() });
        }

        let { name, email, password, re_token = undefined } = req.body;

        if(use_reg_recaptcha){
            if(re_token !== undefined){

                const google_response = await verifyRecaptcha(re_token);
                if (google_response.success) {
                    if(google_response.score <= 0.5){
                        return res.status(400).json({error: 'Auto request' });
                    }
                } else {
                    return res.status(400).json({error: 'Google recaptcha error' });
                }

            }else{
                return res.status(400).json({error: 'Google recaptcha token error' });
            }
        }
        const test_name = name; //Block for checking system filename
        const test_length = name.length; //Block for checking system filename
        name = sanitize_filename(name);
        if(test_length !== name && test_name != name){
            return res.status(409).json({error: 'Name already exists' });
        }

        let name_view = name;
        name = name.toLowerCase();
        if (appRoutes.indexOf(name) !== -1) {
            return res.status(409).json({error: 'Name already exists' });
        }
        const hash = crypto.createHash('sha256').update(password).digest('hex');
        const user = { name: name, name_view: name_view, email: email || null, password: hash, status: 3 };
        const query = 'INSERT INTO users SET ?';
        const folderPath = './public/users/' + name;
        db.beginTransaction((err) => {
            try {
                if (err) {
                    handleError(res, err);
                }
                db.query(query, [user], (err, result) => {
                    try {
                        if (err && err.code === 'ER_DUP_ENTRY') {
                            db.rollback((err_rollback) => {
                                try {
                                    return res.status(409).json({error: 'Name already exists'});
                                } catch (err) {
                                    handleError(res, err);
                                }
                            });
                        } else if (err) {
                            db.rollback((err_rollback) => {
                                handleError(res, err);
                            });
                        } else {
                            // Check if folder already exists
                            if (!fs.existsSync(folderPath)) {
                                fs.mkdir(folderPath, (err) => {

                                    if (err) {
                                        db.rollback((err_rollback) => {
                                            handleError(res, err);
                                        });
                                    } else {
                                        fs.mkdir(folderPath + '/moderation', (err) => {

                                            if (err) {
                                                db.rollback((err_rollback) => {
                                                    handleError(res, err);
                                                });
                                            } else {
                                                fs.mkdir(folderPath + '/img', (err) => {
                                                    if (err) {
                                                        db.rollback((err_rollback) => {
                                                            handleError(res, err);
                                                        });
                                                    } else {
                                                        db.commit((err) => {
                                                            try {
                                                                if (err) {
                                                                    handleError(res, err);
                                                                } else {
                                                                    res.status(201).json({message: 'User created'});
                                                                }
                                                            } catch (err) {
                                                                handleError(res, err);
                                                            }
                                                        });
                                                    }
                                                });
                                            }

                                        });
                                    }

                                });
                            } else {
                                db.rollback((err_rollback) => {
                                    console.log(`/register ${folderPath} already exist`);
                                    return res.status(409).json({error: 'Name already exists'});
                                });

                            }
                        }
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

function verifyRecaptcha(token) {
    return new Promise((resolve, reject) => {
        const url = `https://www.google.com/recaptcha/api/siteverify?secret=${RECAPTCHA_KEY}&response=${token}`;

        const options = {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            }
        };

        const request = https.request(url, options, response => {
            let data = '';
            response.on('data', chunk => {
                data += chunk;
            });
            response.on('end', () => {
                const google_response = JSON.parse(data);
                resolve(google_response);
            });
        });

        request.on('error', error => {
            reject(error);
        });

        request.end();
    });
};



router.post('/login', loginLimit, [//Give access token
    body('name').isLength({min: 2, max: 32}).matches(/^[A-Za-z0-9_]+$/),
    body('password').isLength(64).matches(/^[A-Za-z0-9_]+$/)
], (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(422).json({error: errors.array()});
        }

        const {name, password} = req.body;

        const query = 'SELECT * FROM users WHERE name = ?';
        db.query(query, [name.toLowerCase()], (err, results) => {
            try {
                if (err) {
                    console.error(err);
                    return res.status(500).json({error: 'An error occurred while processing the request'});
                }

                if (results.length === 0) {
                    return res.status(401).json({error: 'Invalid credentials'});
                }

                const user = results[0];
                const hash = crypto.createHash('sha256').update(password).digest('hex');

                if (hash !== user.password) {
                    return res.status(401).json({error: 'Invalid credentials'});
                }

                const token = jwt.sign({userId: user.id, userName: user.name, userNameView: user.name_view, status: user.status}, SECRET_KEY, {expiresIn: '6h'});

                // Set the token as a cookie
                /*
                 res.cookie('token', token, {
                 httpOnly: true,
                 secure: process.env.NODE_ENV === 'production',
                 maxAge: 24 * 60 * 60 * 1000, // 1 day
                 });
                 */
                res.status(200).json({token, username_view: user.name_view, username: user.name});
            } catch (err) {
                handleError(res, err);
            }
        });
    } catch (err) {
        handleError(res, err);
    }
});

router.post('/:username/avatar', param('username')
        .isLength({min: 2, max: 32})
        .matches(/^[A-Za-z0-9_-]+$/), upload.single('image'), verifyToken, async (req, res) => { // Load user avatar

    try {
        let user_name = req.params.username.toLowerCase();
        if (!checkUserPermission(req.user.status, 3) || user_name !== req.user.userName) {
            return res.status(403).json({error: 'Access denied'});
        }
        let fileData = req.file;
        let imagePath = fileData.path;
        let filename = fileData.filename;
        sharp(imagePath)
                .metadata()
                .then(async (metadata) => {
                    sharp.cache(false);
                    try {
                        if (metadata.format !== 'webp') {
                            fs.unlinkSync(imagePath);
                            return res.status(400).json({error: 'Only webp images are allowed'});
                        }
                        if (metadata.width !== 100 || metadata.height !== 100) {
                            fs.unlinkSync(imagePath);
                            return res.status(400).json({error: 'Image must be 100x100 pixels'});
                        }
                        if (req.file.size > 100000) {
                            fs.unlinkSync(imagePath);
                            return res.status(400).json({error: 'Image must be less than 10KB'});
                        }
                        db.query(`UPDATE users SET last_action_date = CURRENT_TIMESTAMP WHERE name = ?`, [user_name], (err, result) => {
                            if (err) {
                                handleError(res, err);

                            } else {

                                fs.rename(imagePath, path.join('public', 'users', user_name, 'img', 'avatar.webp'), (err) => {
                                    if (err) {
                                        handleError(res, err);
                                    } else {
                                        return res.status(200).json({message: 'Avatar updated'});
                                    }
                                });
                            }
                        });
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
});


module.exports = router;