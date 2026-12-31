function pageBuilder() {
    
    getUsers();
    function getUsers(){
        $.ajax({
            url: 'api/users',
            type: 'GET',
            beforeSend: function(xhr) {
                xhr.setRequestHeader('Authorization', 'Bearer ' + token);
            },
            contentType: 'application/json',
            success: function(response) {
                response.forEach(function(item, i){
                    item.name = window.DOMPurify.sanitize(item.name);
                    $('#user_list').append(`<div username="${item.name}" class="user"><a href="${item.name}">${item.name}</a> <div class="user_bun_button">[ban]</div></div>`);
                });
            },
            error: function(xhr, status, error) {
                // handle error response
                console.log(xhr.responseText);
                authError(JSON.parse(xhr.responseText));
            }
        });
    }
    $('#character_add_button').click(function(){ // Add Character
        var formData = new FormData($('#character_add_form').get(0));
        //console.log(formData);
        jQuery.ajax({    
            type: 'POST', 
            url: '/api/characters', 
            data: formData,
            beforeSend: function(xhr) {
                xhr.setRequestHeader('Authorization', 'Bearer ' + token);
            },
            cache: false,
            timeout: 10000,
            contentType: false,
            processData: false,
            success: function(res){
                console.log(res);
            },
            error: function(xhr, status, error) {
                // handle error response
                console.log(xhr.responseText);
                authError(JSON.parse(xhr.responseText));
            }
        });
        
    });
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