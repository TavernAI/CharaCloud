const { express, handleError, db, verifyToken, checkUserPermission, serverConfig, use_reg_recaptcha } = require('../app');
const router = express.Router();

router.get('/status', async (req, res) => {
    try {
        res.status(200).json({
            count_supply: 0,
            max_supply: 0,
            chara_logo: 'sun',
            use_reg_recaptcha: use_reg_recaptcha
        });
    } catch (err) {
        handleError(res, err);
    }
});

router.put('/settings', verifyToken, (req, res) => {
    try {
        if (!checkUserPermission(req.user.status, 8)) {
            return res.status(403).json({error: 'Access denied'});
        }
        let pass = false;
        const {config_key, value} = req.body;  
        // moderation_mode

        if (config_key === 'moderation_mode') {
            if (value === 'off_for_all_users' || value === 'on_for_premod_users' || value === 'on_for_all_users' || value === 'maintenance') {
                pass = true;
            }
        } else {
            pass = false;
        }

        if (config_key === 'last_characters_moderation_date') {
            pass = true;
        }

        if (pass) {
            db.query(`UPDATE server SET value = ? WHERE config_key = ?`, [value, config_key], (err, result) => {
                try {
                    if (err) {
                        console.error(err);
                        res.status(500).json({error: 'Server error'});
                    } else if (result.affectedRows === 0) {
                        res.status(404).json({error: `Config key "${config_key}" not found`});
                    } else {
                        if(config_key === 'moderation_mode'){
                            serverConfig.moderation_mode = value;
                        }
                        if(config_key === 'last_characters_moderation_date'){
                            serverConfig.last_characters_moderation_date = value;
                        }
                        console.log(`Config key "${config_key}" updated to "${value}"`);
                        res.status(200).json({error: `Config key "${config_key}" updated`});
                    }
                } catch (err) {
                    handleError(res, err);
                }
            });
        } else {
            console.log(`config_key or value have wrong format`);
            return res.status(409).json({error: `Validation error`});
        }
    } catch (err) {
        handleError(res, err);
    }
});

router.get('/settings', verifyToken, (req, res) => {
    try {

        if (!checkUserPermission(req.user.status, 7)) {
            return res.status(403).json({error: 'Access denied'});
        }
        //const {config_keys} = req.body; // {"config_keys": ["last_characters_moderation_date", "moderation_mode"]}

        //db.query(`SELECT config_key, value FROM server WHERE config_key IN (?)`, [config_keys], (err, result) => {
        db.query(`SELECT config_key, value FROM server`, (err, result) => {
            try {
                if (err) {
                    console.error(err);
                    res.status(500).json({error: 'Server error'});
                } else {
                    const configMap = {};

                    // create a map of config keys and their values
                    result.forEach((row) => {
                        configMap[row.config_key] = row.value;
                    });

                    //console.log(`Retrieved values for config keys: ${config_keys}`);
                    res.status(200).json(configMap);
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
