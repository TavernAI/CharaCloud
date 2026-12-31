const { apiLimit, cache, db, express, jwt, verifyToken, SECRET_KEY, crypto, appRoutes, fs, path, checkUserPermission, serverConfig, handleError, cache_ban } = require('../app');
const { param, body, validationResult } = require('express-validator');
const router = express.Router();

router.get('/characters', verifyToken, (req, res) => { // Get characters for moderation
    try {
        if (!checkUserPermission(req.user.status, 7)) {
            return res.status(403).json({message: 'Access denied'});
        }

        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;
        /*const sql = `SELECT * FROM characters 
               WHERE status >= 1 
               ORDER BY edit_date DESC
               LIMIT ? OFFSET ?`;
         
         */
        const sql = `SELECT characters.*, users.status AS user_status 
        FROM characters 
        JOIN users ON characters.user_id = users.id
        WHERE characters.status >= 1 
        ORDER BY characters.edit_date DESC
        LIMIT ? OFFSET ?`;
        db.query(sql, [limit, offset], (err, results) => {
            try {
                if (err) {
                    console.error(err);
                    res.status(500).send('Error retrieving characters for moderation.');
                } else {
                    // Get last_characters_moderation_date from server table
                    const sql2 = `SELECT value FROM server 
                    WHERE config_key = 'last_characters_moderation_date'`;
                    db.query(sql2, (err, result) => {
                        try {
                            if (err) {
                                console.error(err);
                                res.status(500).send('Error retrieving last_characters_moderation_date.');
                            } else {
                                const lastCharactersModerationDate = result[0].value;
                                res.status(200).json({
                                    last_characters_moderation_date: lastCharactersModerationDate,
                                    characters: results
                                });
                            }
                        } catch (err) {
                            handleError(res, err);
                        }
                    });
                }
            } catch (err) {
                handleError(res, err);
            }
        });
    } catch (err) {
        handleError(res, err);
    }
});
router.get('/users', verifyToken, (req, res) => { // Get characters for moderation
    try {
        if (!checkUserPermission(req.user.status, 7)) {
            return res.status(403).json({message: 'Access denied'});
        }
        
        db.query('SELECT * FROM users WHERE last_action_date > FROM_UNIXTIME(?) AND status > 0 AND last_action_date <> registration_date ORDER BY last_action_date DESC', [serverConfig.last_characters_moderation_date], (err, result) => {
            if (err) {
                handleError(res, err);
            } else {
                res.status(200).json(result);
            }
        });
    } catch (err) {
        handleError(res, err);
    }
});

router.put('/characters/:username/:public_id_short', verifyToken, // approve and reject characters on moderation
        param('username')
        .isLength({min: 2, max: 32})
        .matches(/^[A-Za-z0-9_-]+$/),
        param('public_id_short')
        .isLength(6)
        .matches(/^[A-Za-z0-9]+$/), (req, res) => { 
    try {
        
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(422).send('Validation Error');
            //return res.status(400).json({errors: errors.array()});
        }

        if (!checkUserPermission(req.user.status, 7)) {
            return res.status(403).json({message: 'Access denied'});
        }
        const { action } = req.query;
        const username = req.params.username.toLowerCase();
        const public_id_short = req.params.public_id_short.toLowerCase();

        // Update the status of the character with the given ID to 4 (approved)
        db.query(`SELECT * FROM characters WHERE user_name = ? AND public_id_short = ? AND moderation = true`, [username, public_id_short], (err, result) => { // redundant
            try {
                if (err) {
                    if (err)
                        console.error(err);
                    res.status(500).json({message: 'Error approving character'});
                } else if(result[0] !== undefined){
                    let query;
                    if(action === 'approve'){
                        query = `UPDATE characters SET status = 4, moderation = false WHERE user_name = ? AND public_id_short = ?`;
                    }else if(action === 'reject'){
                        query = `UPDATE characters SET moderation = false WHERE user_name = ? AND public_id_short = ?`;
                    }else{
                        return res.status(400).send(`?action ${action} error`);
                    }
                    db.query(query, [username, public_id_short], (err, result_update) => {
                        try {
                            if (err || result_update.affectedRows === 0) {
                                if (err)
                                    console.error(err);
                                res.status(500).json({message: 'Error approving character'});
                            } else {
                                
                                const sourceFile = `public/users/${username}/moderation/${public_id_short}.webp`;
                                const targetFile = `public/users/${username}/${public_id_short}.webp`;
                                
                                if (fs.existsSync(sourceFile)) {
                                    fs.rename(sourceFile, targetFile, (err) => {
                                        if (err) {
                                            console.error(err);
                                        } else {
                                            res.status(200).json({message: 'Character approved'});
                                        }
                                    });
                                } else {
                                    return res.status(409).send(`Moderation character file not found: public/users/${username}/moderation/${public_id_short}.webp`);
                                }
                            }
                        } catch (err) {
                            handleError(res, err);
                        }
                    });
                }else {
                    return res.status(409).send('Character not found');
                }
            } catch (err) {
                handleError(res, err);
            }
        });

    } catch (err) {
        handleError(res, err);
    }
});


router.put('/users/:username/ban', verifyToken, // User ban hard/soft hard with delition all characters and folders
        param('username')
        .isLength({min: 2, max: 32})
        .matches(/^[A-Za-z0-9_-]+$/), async (req, res) => {
    try {
        if (!checkUserPermission(req.user.status, 7)) {
            return res.status(403).json({message: 'Access denied'});
        }
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({errors: errors.array()});
        }
        
        const {username} = req.params;
        const { action } = req.query;
        let new_user_status;
        if (action === 'hard') {
            new_user_status = 0;
        } else if(action === 'soft'){
            new_user_status = 1;
        }else{
            return res.status(409).json({message: 'Validation error'});
        }
        db.beginTransaction((err) => {
            try {
                if (err) {
                    return res.status(500).json({error: err.message});
                }
                let query = `UPDATE users SET status = ? WHERE name = ? AND status < 8;`;
                let query_data = [new_user_status, username];
                db.query(query, query_data, async (err, result) => {
                    
                    try {
                        
                        if (err) {
                            db.rollback((err_rollback) => {
                                if(err_rollback){
                                    handleError(res, err_rollback);
                                }else{
                                    handleError(res, err);
                                }
                            });

                        } else if(result.affectedRows === 0){
                            db.rollback((err) => {
                                if(err){
                                    handleError(res, err);
                                }else{
                                    return res.status(204).json({message: 'No one records were changed'});
                                }
                            });
                        } else {

                            cache_ban.set(username, true);
                            if (new_user_status === 0) {
                                await db.execute('UPDATE characters SET status = 0 WHERE user_name = ?', [username]);
                                const userFolderPath = path.join('public', 'users', username);
                                fs.rmSync(userFolderPath, {recursive: true});
                            }
                            db.commit((err) => {
                                if (err) {
                                    db.rollback((err_rollback) => {
                                        if(err_rollback){
                                            handleError(res, err_rollback);
                                        }else{
                                            handleError(res, err);
                                        }
                                    });
                                } else {
                                    return res.status(200).json({message: `User ${username} has been ${action === 'hard' ? 'hard-banned' : 'soft-banned'}`});
                                }
                            });
                        }
                    } catch (err) {
                        db.rollback((err_rollback) => {
                            if(err_rollback){
                                handleError(res, err_rollback);
                            }else{
                                handleError(res, err);
                            }
                        });
                    }
                });
            } catch (err) {
                db.rollback((err_rollback) => {
                    if (err_rollback) {
                        handleError(res, err_rollback);
                    } else {
                        handleError(res, err);
                    }
                });
            }
        });
    } catch (err) {
        handleError(res, err);
    }
});

router.put('/users/:username/premoderation', verifyToken, // Set premoderation mode for user (action - on, off)
        param('username')
        .isLength({min: 2, max: 32})
        .matches(/^[A-Za-z0-9_-]+$/), async (req, res) => {
    try {
        if (!checkUserPermission(req.user.status, 7)) {
            return res.status(403).json({message: 'Access denied'});
        }
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({errors: errors.array()});
        }
        const {username} = req.params;
        const { action } = req.query;
        if (action === 'on') {
            new_user_status = 3;
        } else if(action === 'off'){
            new_user_status = 4;
        }else{
            return res.status(409).json({errors: 'Validation error'});
        }
        db.query('UPDATE users SET status = ? WHERE name = ? AND status < 8 AND status > 0', [new_user_status, username], (err, result) => {
            try {
                if (err) {
                    handleError(res, err);
                } else if (result.affectedRows === 0){
                    return res.status(204).json({message: 'No one records were changed'});
                }else{
                    return res.status(200).json({});
                }
            } catch (err) {
                handleError(res, err);
            }
        });
    } catch (err) {
        handleError(res, err);
    }
});


module.exports = router;