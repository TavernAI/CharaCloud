const { apiLimit, db, express, handleError, verifyToken } = require('../app');
const categoryValidator = require('../library/categoryValidator');
//const bodyParser = require('body-parser');
//const jsonParser = bodyParser.json();
//const urlencodedParser = bodyParser.urlencoded({ extended: true });
const { param, body, validationResult } = require('express-validator');
const router = express.Router();
//router.post('/:public_id/:category', jsonParser, urlencodedParser,  async (req, res) => {
router.post('/:username/:public_id_short/:category', verifyToken,
        param('username')
        .isLength({min: 2, max: 32})
        .matches(/^[A-Za-z0-9_-]+$/),
        param('public_id_short')
        .isLength(6)
        .matches(/^[A-Za-z0-9]+$/), async (req, res) => {
    let categories;
    try {
        return res.status(404).json({});
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(422).json({error: 'Validation Error'});
            //return res.status(400).json({errors: errors.array()});
        }
        const username = req.params.username.toLowerCase();
        const public_id_short = req.params.public_id_short.toLowerCase();
        
        if (!checkUserPermission(req.user.status, 3) || (req.user.userName !== username && req.user.status < 7)) {
            return res.status(403).json({error: 'Access denied'});
        }
        categories = categoryValidator(req.params.category);
        if(categories !== false && categories.length === 1){
            addCategorysToCharacter(username, public_id_short, categories)
            .then(() => {
                //console.log('Categorys added successfully');
                return res.status(200);
            })
            .catch((error) => {
                console.error('An error occurred while adding categories:', error);
                return res.status(400).json({error: 'Error: unique' });
            });
        }else{
            throw new Error('router.post(/:public_id/:category categoryValidator categories === false');
        }
    } catch (err) {
        handleError(res, err);
    }
});

router.delete('/:username/:public_id_short/:category', verifyToken,
        param('username')
        .isLength({min: 2, max: 32})
        .matches(/^[A-Za-z0-9_-]+$/),
        param('public_id_short')
        .isLength(6)
        .matches(/^[A-Za-z0-9]+$/), async (req, res) => {
    let categories;
    let categoryName;
    try {
        return res.status(404).json({});
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(422).json({error: 'Validation Error'});
            //return res.status(400).json({errors: errors.array()});
        }
        const username = req.params.username.toLowerCase();
        const public_id_short = req.params.public_id_short.toLowerCase();
        
        if (!checkUserPermission(req.user.status, 3) || (req.user.userName !== username && req.user.status < 7)) {
            return res.status(403).json({error: 'Access denied'});
        }
        categories = categoryValidator(req.params.category);
        if(categories !== false && categories.length === 1){
            categoryName = categories[0];
            if(categoryName.length === 0 && categoryName.length > 32){ // Only one for dekete
                console.error('Validation category error for delete');
                return res.status(400).json({error: 'Error: unique' });
            }
            removeCategoryFromCharacter(username, public_id_short, categoryName).then(() => {
                //console.log('Category removed successfully');
                return res.status(200);
            })
            .catch((error) => {
                console.error('An error occurred while removing category:', error);
                return res.status(400).json({error: 'Error: unique' });
            });
        }else{
            throw new Error('router.delete(/:public_id/:category categoryValidator categories === false');
        }
    } catch (err) {
        handleError(res, err);
    }
});

router.get('/:category/characters', (req, res) => { // Get characters by category
    try {
        let { nsfw } = req.query;
        let sql_nsfw = '';
        if(nsfw !== 'off'){
            nsfw = 'on';
        }
        let charactersResult;
        let v_api = 1; //The type of api that adds pagination is checked to make sure that the old taverns work
        if(req.query.page != undefined){
            v_api = 2;
        }
        
        
        let page = req.query.page || 1; // Get current page from query parameter
        let limit = req.query.limit || 50; // Set default limit to 50
        let categoryName = req.params.category;
        if (categoryName !== '$recent' && categoryName !== '$random') {
            let categories = categoryValidator(req.params.category);
            if (categories !== false && categories.length === 1) {
                
                categoryName = categories[0];

            } else {
                throw new Error('Category validation error');
            }
        }
        // Check if special category $recent is used
        sql_nsfw = '';
        if (nsfw === 'off') {
            sql_nsfw = 'AND nsfw = false';
        }
        if (categoryName === '$recent') {
            const sql = `SELECT * FROM characters WHERE status = 4 ${sql_nsfw} ORDER BY create_date DESC LIMIT ? OFFSET ?`;
            db.query(sql, [limit, (page - 1) * limit], (err, results) => {
                try {
                    if (err) {
                        console.error(err);
                        res.status(500).json({error: 'Error retrieving characters by category.'});
                    } else {
                        charactersResult = results;
                        const sql2 = `
                        SELECT COUNT(*) AS total_count
                        FROM characters
                        WHERE status = 4 ${sql_nsfw}
                        `;
                        db.query(sql2, (err, results) => {
                            try {
                                if (err) {
                                    console.error(err);
                                    res.status(500).json({error: 'Error retrieving characters by category.'});
                                } else {
                                    const count = results[0].total_count;
                                    if(v_api === 1){
                                        return res.status(200).json(charactersResult);
                                        
                                    }else{
                                        return res.status(200).json({results: charactersResult, count: count});
                                    }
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
        }
        // Check if special category $random is used
        else if (categoryName === '$random') {
            const sql = `SELECT * FROM characters WHERE status = 4 ${sql_nsfw} ORDER BY RAND() LIMIT ? OFFSET ?`;
            db.query(sql, [limit, (page - 1) * limit], (err, results) => {
                try {
                    if (err) {
                        console.error(err);
                        res.status(500).json({error: 'Error retrieving characters by category.'});
                    } else {
                        charactersResult = results;
                        const sql2 = `
                        SELECT COUNT(*) AS total_count
                        FROM characters
                        WHERE status = 4 ${sql_nsfw}
                        `;
                        db.query(sql2, (err, results) => {
                            try {
                                if (err) {
                                    console.error(err);
                                    res.status(500).json({error: 'Error retrieving characters by category.'});
                                } else {
                                    const count = results[0].total_count;
                                    if(v_api === 1){
                                        return res.status(200).json(charactersResult);
                                        
                                    }else{
                                        return res.status(200).json({results: charactersResult, count: count});
                                    }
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
        }
        // For all other categories
        else {
            sql_nsfw = '';
            if (nsfw === 'off') {
                sql_nsfw = 'AND c.nsfw = false';
            }
            const sql = `SELECT c.* FROM characters c 
                     JOIN character_category ct ON c.id = ct.character_id 
                     JOIN categories t ON ct.category_id = t.id 
                     WHERE LOWER(t.name) = LOWER(?) AND c.status = 4 ${sql_nsfw}
                     ORDER BY c.create_date DESC LIMIT ? OFFSET ?`;
            db.query(sql, [categoryName, limit, (page - 1) * limit], (err, results) => {
                try {
                    if (err) {
                        console.error(err);
                        res.status(500).json({error: 'Error retrieving characters by category.'});
                    } else {
                        charactersResult = results;
                        const sql2 = `
                        SELECT COUNT(*) AS total_count
                        FROM characters c
                        JOIN character_category ct ON c.id = ct.character_id
                        JOIN categories t ON ct.category_id = t.id
                        WHERE LOWER(t.name) = LOWER(?) AND c.status = 4 ${sql_nsfw}
                        `;
                        db.query(sql2, [categoryName], (err, results) => {
                            try {
                                if (err) {
                                    console.error(err);
                                    res.status(500).json({error: 'Error retrieving characters by category.'});
                                } else {
                                    const count = results[0].total_count;
                                    if(v_api === 1){
                                        return res.status(200).json(charactersResult);
                                        
                                    }else{
                                        return res.status(200).json({results: charactersResult, count: count});
                                    }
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
        }
    } catch (err) {
        handleError(res, err);
    }
});

router.get('/', (req, res) => { // Get all categories
    try {

        const sql = `SELECT * FROM categories`;
        db.query(sql, (err, results) => {
            try {
                if (err) {
                    console.error(err);
                    res.status(500).json({error: 'Error retrieving characters by category.'});
                } else {
                    return res.status(200).json(results);
                }
            } catch (err) {
                handleError(res, err);
            }
        });

    } catch (err) {
        handleError(res, err);
    }
});

function addCategorysToCharacter(username, public_id_short, categories) {
    return new Promise((resolve, reject) => {
        db.beginTransaction((err) => {
            if (err) {
                return reject(err);
            }

            const categoryInsertSql = 'INSERT INTO categories (name) VALUES (?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)';
            const characterCategoryInsertSql = 'INSERT INTO character_category (character_id, category_id) SELECT id, LAST_INSERT_ID() FROM characters WHERE user_name=? AND public_id=?';
            const categoryValues = categories.map(category => [category]);

            db.query(categoryInsertSql, [categoryValues], (err, result) => {
                if (err) {
                    return db.rollback(() => reject(err));
                }

                let categoryIds = [];
                if (Array.isArray(result)) {
                    categoryIds = result.map(row => row.insertId);
                }

                const characterCategoryValues = categoryIds.map(categoryId => [public_id_short, categoryId]);

                db.query(characterCategoryInsertSql, [username, public_id_short], (err) => {
                    if (err) {
                        return db.rollback(() => reject(err));
                    }

                    db.commit((err) => {
                        if (err) {
                            return db.rollback(() => reject(err));
                        }

                        resolve();
                    });
                });
            });
        });
    });
}


function removeCategoryFromCharacter(username, public_id_short, categoryName) {
    return new Promise((resolve, reject) => {
        db.beginTransaction((err) => {
            if (err) {
              return reject(err);
            }

            const getCharacterIdSql = 'SELECT id FROM characters WHERE user_name = ? AND public_id_short = ?';
            const getCategoryIdSql = 'SELECT id FROM categories WHERE name = ?';
            const characterCategoryDeleteSql = 'DELETE FROM character_category WHERE character_id = ? AND category_id = ?';

            db.query(getCharacterIdSql, [username, public_id_short], (err, rows) => {
                if (err) {
                    return db.rollback(() => reject(err));
                }

                if (rows.length === 0) {
                    // Character not found, rollback and reject the promise
                    return db.rollback(() => reject(new Error(`Character with public ID '${public_id_short}' not found`)));
                }

                const characterId = rows[0].id;

                db.query(getCategoryIdSql, [categoryName], (err, rows) => {
                    if (err) {
                        return db.rollback(() => reject(err));
                    }

                    if (rows.length === 0) {
                        // Category not found, rollback and reject the promise
                        return db.rollback(() => reject(new Error(`Category '${categoryName}' not found`)));
                    }

                    const categoryId = rows[0].id;

                    db.query(characterCategoryDeleteSql, [characterId, categoryId], (err, result) => {
                        if (err) {
                            return db.rollback(() => reject(err));
                        }

                        db.commit((err) => {
                            if (err) {
                                return db.rollback(() => reject(err));
                            }

                            resolve();
                        });
                    });
                });
            });
        });
    });
}
module.exports = router;