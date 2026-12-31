function pageBuilder() {

    getCharacters();
    
    $('#character_add_button').click(function () { // Add Character
        var formData = new FormData($('#character_add_form').get(0));
        //console.log(formData);
        jQuery.ajax({
            type: 'POST',
            url: '/api/characters',
            data: formData,
            beforeSend: function (xhr) {
                xhr.setRequestHeader('Authorization', 'Bearer ' + token);
            },
            cache: false,
            timeout: 10000,
            contentType: false,
            processData: false,
            success: function (res) {
                console.log(res);
            },
            error: function (xhr, status, error) {
                // handle error response
                console.log(xhr.responseText);
                authError(xhr.responseText);
            }
        });

    });
    function getCharacters() {
        $.ajax({
            url: 'api/characters',
            type: 'GET',
            beforeSend: function (xhr) {
                xhr.setRequestHeader('Authorization', 'Bearer ' + token);
            },
            contentType: 'application/json',
            success: function (response) {
                let characters = response.characters;
                characters.forEach(function (item, i) {
                    item.user_name = window.DOMPurify.sanitize(item.user_name);
                    $('#characters_list').append(`<div class="character_avatar"><a href="${item.user_name}/${item.public_id_short}"><img src="/users/${item.user_name}/${item.public_id_short}.webp"></a></img></div>`);
                });
            },
            error: function (xhr, status, error) {
                // handle error response
                console.log(xhr.responseText);
                authError(xhr.responseText);
            }
        });
    }
    function getUsers() {
        $.ajax({
            url: 'api/users',
            type: 'GET',
            beforeSend: function (xhr) {
                xhr.setRequestHeader('Authorization', 'Bearer ' + token);
            },
            contentType: 'application/json',
            success: function (response) {
                response.forEach(function (item, i) {
                    item.name = window.DOMPurify.sanitize(item.name);
                    $('#user_list').append(`<div username="${item.name}" class="user"><a href="${item.name}">${item.name}</a> <div class="user_bun_button">[ban]</div></div>`);
                });
            },
            error: function (xhr, status, error) {
                // handle error response
                console.log(xhr.responseText);
                authError(xhr.responseText);
            }
        });
    }
    $('#user_list').on('click', '.user_bun_button', function () {
        const username = $(this).parent().attr('username');

        $.ajax({
            method: 'PUT',
            url: `/api/users/ban/${username}`,
            success: function (data) {
                $(`.user[username="${username}"]`).remove();
            },
            error: function (xhr, textStatus, errorThrown) {
                console.error(xhr.responseText);
            }
        });
    });

}