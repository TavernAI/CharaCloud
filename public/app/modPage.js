async function pageBuilder() {
    var requestTimeout = 6*1000;
    
    //window.DOMPurify.sanitize(category);
    var token  = getCookie('token');
    var serverSettings = {};
    await getServerSettings();
    const queryString = window.location.search; // get the query string from the URL
    const urlParams = new URLSearchParams(queryString); // parse the query string using URLSearchParams
    let page = urlParams.get('p') || 1; 
    page = parseInt(page);
    if(page == 1){
        $('#prev_page_button').html(`<a href="?p=2">Prev</a>`);
    }else{
        $('#prev_page_button').html(`<a href="?p=${page+1}">Prev</a>`);
        $('#next_page_button').html(`<a href="?p=${page-1}">Next</a>`);
    }
    // Use the parameter value as needed
    $.ajax({
        url: `api/moderation/characters?page=${page}&limit=30`,
        type: 'GET',
        cache: false,
        timeout: requestTimeout,
        dataType: "json",
        beforeSend: function (xhr) {
            xhr.setRequestHeader('Authorization', 'Bearer ' + token);
        },
        contentType: 'application/json',
        success: function (response) {
            //if (confirm(`Are you sure you want to delete user ?`)) {
        
            console.log(response);
            $('#user_name').text(response.name);
            let characters = response.characters;
            characters.forEach(function (item, i) {
                item.user_name = window.DOMPurify.sanitize(item.user_name);
                item.name = window.DOMPurify.sanitize(item.name);
                let img_url;
                if(Boolean(item.moderation) === true){
                    img_url = `../users/${item.user_name}/moderation/${item.public_id_short}.webp`;
                }else{
                    img_url = `../users/${item.user_name}/${item.public_id_short}.webp`;
                }
                let edit_date = Math.floor(Date.parse(item.edit_date) / 1000);
                let this_name_view = item.name;
                if(Boolean(item.nsfw)){
                    this_name_view = this_name_view+ ' *NSFW';
                }
                $('#mod_characters').append(`<div edit_date="${edit_date}" user_name="${item.user_name}" public_id_short="${item.public_id_short}" user_status="${item.user_status}" character_name="${item.name}" character_status="${item.status}" class="mod_character_container"><div class="avatar"><a href="/${item.user_name}/${item.public_id_short} target="_blank""><img src="${img_url}"></a></img></div><div class="character_name"><a href="/${item.user_name}/${item.public_id_short}" target="_blank">${this_name_view}</a></div><div class="user_name">User: <a href="/${item.user_name}" target="_blank">${item.user_name}</a></div> <div class="create_date">Create: ${formatDate(item.create_date)}</div> <div class="edit_date">Edit: ${formatDate(item.edit_date)}</div><div class="type_moderation"></div> <div class="accept_button">Accept</div> <div class="delete_character">Delete character</div> <div class="reject_character">Reject Character</div> <div class="ban_user">Ban user</div> <div class="delete_user">Delete User with all characters</div> <div class="premod"></div><div edit_date="${edit_date}" class="mod_point"></div> </div>`);

                if (item.status === 4 && Boolean(item.moderation) === false) {
                    $('#mod_characters').children(':last-child').children('.type_moderation').append('<span style="color: green;">ADDED</span>');
                }
                if (item.status === 4 && Boolean(item.moderation) === true) {
                    $('#mod_characters').children(':last-child').children('.type_moderation').append('<span style="color: #95804e;">ON EDIT MODERATION</span>');
                }
                if (item.status === 2 && Boolean(item.moderation) === true) {
                    $('#mod_characters').children(':last-child').children('.type_moderation').append('<span style="color: #95804e;">ON ADD MODERATION</span>');
                }
                if(Boolean(item.moderation) === false){
                    $('#mod_characters').children(':last-child').children('.accept_button').css('display', 'none');
                    $('#mod_characters').children(':last-child').children('.reject_character').css('display', 'none');
                }else{
                    $('#mod_characters').children(':last-child').children('.delete_character').css('display', 'none');
                }
                
                printPreMod(item.user_name, item.user_status);
            });
            setModPointColorForCharacters();

        },
        error: function (xhr, status, error) {
            // handle error response
            alert(xhr.responseText);
            console.log(xhr.responseText);
            authError(xhr.responseText);
        }
    });
    $.ajax({
        url: `api/moderation/users`,
        type: 'GET',
        cache: false,
        timeout: requestTimeout,
        dataType: "json",
        beforeSend: function (xhr) {
            xhr.setRequestHeader('Authorization', 'Bearer ' + token);
        },
        contentType: 'application/json',
        success: function (users) {
            //if (confirm(`Are you sure you want to delete user ?`)) {
        
            console.log(users);
            users.forEach(function (item, i) {
                item.name = window.DOMPurify.sanitize(item.name);
                item.name_view = window.DOMPurify.sanitize(item.name_view);
            $('#mod_users').append(`<div user_name="${item.name}" class="mod_user_container"><img src="../users/${item.name}/img/avatar.webp"><div>${item.name_view}</div><div class="delete_user">Delete user with all characters</div></div>`);
                
            });

        },
        error: function (xhr, status, error) {
            // handle error response
            alert(xhr.responseText);
            console.log(xhr.responseText);
            authError(xhr.responseText);
        }
    });
    function printPreMod(user_name, status){
        
        if (status <= 2){
            $(`div.mod_character_container[user_name="${user_name}"]`).children('.premod').html('<span style="color: red;">USER BANNED</span>');
        }
        if (status === 3) {
            $(`div.mod_character_container[user_name="${user_name}"]`).children('.premod').html('<span style="color: #95804e;">USER PREMOD ON</span>');
        }
        if (status === 4) {
            $(`div.mod_character_container[user_name="${user_name}"]`).children('.premod').html('<span style="color: green;">USER PREMOD OFF</span>');
        }
    }
    $(document).on('click', '.delete_user', function(){
        let user_name = $(this).parent().attr('user_name');
        userBan(user_name, 'hard');
    });
    $(document).on('click', '.ban_user', function(){
        let user_name = $(this).parent().attr('user_name');
        userBan(user_name, 'soft');
    });
    $(document).on('click', '.premod', function(){
        let user_name = $(this).parent().attr('user_name');
        let user_status = parseInt($(this).parent().attr('user_status'));

        if(user_status === 3){
            setPreMod(user_name, 'off');
        }else if(user_status === 4){
            setPreMod(user_name, 'on');
        }
    });
    $(document).on('click', '.mod_point', function(){
        if(confirm(`Set mod point here?`)){
            let edit_date = $(this).attr('edit_date');
            setModPoint(edit_date);
        }
    });
    $(document).on('click', '.accept_button', function(){
        let user_name = $(this).parent().attr('user_name');
        
        let public_id_short = $(this).parent().attr('public_id_short');



        $.ajax({
            url: `api/moderation/characters/${user_name}/${public_id_short}?action=approve`,
            type: 'PUT',
            cache: false,

            timeout: requestTimeout,
            dataType: "json",
            beforeSend: function (xhr) {
                xhr.setRequestHeader('Authorization', 'Bearer ' + token);
            },
            contentType: 'application/json',
            success: function (response) {

                $(`div.mod_character_container[user_name="${user_name}"][public_id_short="${public_id_short}"]`).children('.type_moderation').html('<span style="color:green;">ADDED</span>');
                $(`div.mod_character_container[user_name="${user_name}"][public_id_short="${public_id_short}"]`).children('.accept_button').css('display', 'none');
                $(`div.mod_character_container[user_name="${user_name}"][public_id_short="${public_id_short}"]`).children('.reject_character').css('display', 'none');

                $(`div.mod_character_container[user_name="${user_name}"][public_id_short="${public_id_short}"]`).children('.delete_character').css('display', 'block');
            },
            error: function (xhr, status, error) {
                // handle error response
                alert(xhr.responseText);
                console.log(xhr.responseText);
                authError(xhr.responseText);
            }
        });

    });
    $(document).on('click', '.reject_character', function () {
        let user_name = $(this).parent().attr('user_name');
        let public_id_short = $(this).parent().attr('public_id_short');
        let character_status = parseInt($(this).parent().attr('character_status'));
        if (character_status === 2) {
            deleteCharacter(user_name, public_id_short);
        } else if (character_status === 4) {
            $.ajax({
                url: `api/moderation/characters/${user_name}/${public_id_short}?action=reject`,
                type: 'PUT',
                cache: false,

                timeout: requestTimeout,
                dataType: "json",
                beforeSend: function (xhr) {
                    xhr.setRequestHeader('Authorization', 'Bearer ' + token);
                },
                contentType: 'application/json',
                success: function (response) {


                    $(`div.mod_character_container[user_name="${user_name}"][public_id_short="${public_id_short}"]`).children('.type_moderation').html('<span style="color:green;">UPDATE REJECTED</span>');
                    $(`div.mod_character_container[user_name="${user_name}"][public_id_short="${public_id_short}"]`).children('.accept_button').css('display', 'none');
                    $(`div.mod_character_container[user_name="${user_name}"][public_id_short="${public_id_short}"]`).children('.reject_character').css('display', 'none');

                    $(`div.mod_character_container[user_name="${user_name}"][public_id_short="${public_id_short}"]`).children('.delete_character').css('display', 'block');

                },
                error: function (xhr, status, error) {
                    // handle error response
                    alert(xhr.responseText);
                    console.log(xhr.responseText);
                    authError(xhr.responseText);
                }
            });
        } else {
            alert('Character status error');
        }
    });
    $(document).on('click', '.delete_character', function(){
        let user_name = $(this).parent().attr('user_name');
        let public_id_short = $(this).parent().attr('public_id_short');
        let character_name = $(this).parent().attr('character_name');
        if (confirm(`Delete ${character_name} characters?`)) {
            deleteCharacter(user_name, public_id_short, character_name);
        }
        
    });
    function deleteCharacter(user_name, public_id_short, character_name){
        
        $.ajax({
            url: `api/characters/${user_name}/${public_id_short}?mode=default`,
            type: 'DELETE',
            cache: false,
            timeout: requestTimeout,
            dataType: "json",
            beforeSend: function (xhr) {
                xhr.setRequestHeader('Authorization', 'Bearer ' + token);
            },
            contentType: 'application/json',
            success: function (response) {
                $(`div.mod_character_container[user_name="${user_name}"][public_id_short="${public_id_short}"]`).children('.accept_button').css('display', 'none');
                $(`div.mod_character_container[user_name="${user_name}"][public_id_short="${public_id_short}"]`).children('.reject_character').css('display', 'none');
                $(`div.mod_character_container[user_name="${user_name}"][public_id_short="${public_id_short}"]`).children('.type_moderation').html('<span style="color:red;">CHARACTER DELETED</span>');
            },
            error: function (xhr, status, error) {
                // handle error response
                alert(xhr.responseText);
                console.log(xhr.responseText);
                authError(xhr.responseText);
            }
        });
        
    }

    function userBan(user_name, type){
        let alert_mes;
        if(type === 'hard'){
            alert_mes = `DELETE ${user_name} with all characters?`;
        }else{
            alert_mes = `Ban ${user_name}?`;
        }
        if (confirm(alert_mes)) {
            $.ajax({
                url: `api/moderation/users/${user_name}/ban?action=${type}`,
                type: 'PUT',
                cache: false,
                timeout: requestTimeout,
                dataType: "json",
                beforeSend: function (xhr) {
                    xhr.setRequestHeader('Authorization', 'Bearer ' + token);
                },
                contentType: 'application/json',
                success: function (response) {
                    
                    if(type === 'hard'){
                        $(`div.mod_character_container[user_name="${user_name}"]`).remove();
                        $(`div.mod_user_container[user_name="${user_name}"]`).remove();
                    }else{
                        $(`div.mod_character_container[user_name="${user_name}"]`).children('.user_name').append(`<span style="color:red;">USER BANNED</span>`);
                    }
                },
                error: function (xhr, status, error) {
                    // handle error response
                    alert(xhr.responseText);
                    console.log(xhr.responseText);
                    authError(xhr.responseText);
                }
            });
        }
    }
    function setPreMod(user_name, type){
        let status;
        if(type === 'on'){
            status = 3;
        }else{
            status = 4;
        }

        $.ajax({
            url: `api/moderation/users/${user_name}/premoderation?action=${type}`,
            type: 'PUT',
            cache: false,
            timeout: requestTimeout,
            dataType: "json",
            beforeSend: function (xhr) {
                xhr.setRequestHeader('Authorization', 'Bearer ' + token);
            },
            contentType: 'application/json',
            success: function (response) {
                $(`div.mod_character_container[user_name="${user_name}"]`).attr('user_status', status);
                printPreMod(user_name, status);

            },
            error: function (xhr, status, error) {
                // handle error response
                alert(xhr.responseText);
                console.log(xhr.responseText);
                authError(xhr.responseText);
            }
        });

    }
    async function getServerSettings(){
        const response = await new Promise((resolve, reject) => {
        $.ajax({
            url: `api/server/settings`,
            type: 'GET',
            data: JSON.stringify({
                        
                    }),
            cache: false,
            timeout: requestTimeout,
            dataType: "json",
            beforeSend: function (xhr) {
                xhr.setRequestHeader('Authorization', 'Bearer ' + token);
            },
            contentType: 'application/json',
            success: function (response) {
                console.log(response);
                $('#moderation_mode').val(response.moderation_mode);
                serverSettings = response;
                resolve()
            },
            error: function (xhr, status, error) {
                // handle error response
                alert(xhr.responseText);
                console.log(xhr.responseText);
                authError(xhr.responseText);
                reject(xhr.responseText || error);
            }
        });
    });

    }
    function setPremodSetting(setting){
        $.ajax({
            url: `api/server/settings`,
            type: 'PUT',
            data: JSON.stringify({
                        config_key: 'moderation_mode',
                        value: setting
                    }),
            cache: false,
            timeout: requestTimeout,
            dataType: "json",
            beforeSend: function (xhr) {
                xhr.setRequestHeader('Authorization', 'Bearer ' + token);
            },
            contentType: 'application/json',
            success: function (response) {
                alert('Moderation mod changed successfully!');
            },
            error: function (xhr, status, error) {
                // handle error response
                alert(xhr.responseText);
                console.log(xhr.responseText);
                authError(xhr.responseText);
            }
        });
    }
    function setModPoint(date){
        $.ajax({
            url: `api/server/settings`,
            type: 'PUT',
            data: JSON.stringify({
                        config_key: 'last_characters_moderation_date',
                        value: date
                    }),
            cache: false,
            timeout: requestTimeout,
            dataType: "json",
            beforeSend: function (xhr) {
                xhr.setRequestHeader('Authorization', 'Bearer ' + token);
            },
            contentType: 'application/json',
            success: function (response) {
                //alert('Mod point changed!');
                serverSettings.last_characters_moderation_date = date;
                setModPointColorForCharacters();
            },
            error: function (xhr, status, error) {
                // handle error response
                alert(xhr.responseText);
                console.log(xhr.responseText);
                authError(xhr.responseText);
            }
        });
    }
    function setModPointColorForCharacters(){
        
        $('#mod_characters .mod_character_container').each(function () {
            const edit_date = parseInt($(this).attr('edit_date'));
            
            if (edit_date && edit_date <= parseInt(serverSettings.last_characters_moderation_date)) {
                $(this).css('background-color', '#c1e1d8');
            }else{
                $(this).css('background-color', '');
            }
        });
    }
    $('#moderation_mode').on("change", (event) => {
        const selectedValue = $(event.target).val();
        setPremodSetting(selectedValue);
    });
    function formatDate(dateString) {
        const date = new Date(dateString);
        const options = {day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', timeZone: 'Europe/Moscow'};
        const formattedDate = date.toLocaleString(options).replace(',', '');
        return formattedDate.replace('.', '.').replace('.', '.').replace(' ', ' ');
    }
}