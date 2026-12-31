function pageBuilder() {
    var url = window.location.href;
    // Split the URL into an array of segments
    var segments = url.split('/');

    // Get the parameter value (assuming it's always the second segment)
    var username = segments[3];
    var public_id_short = segments[4];
    var character;
    // Use the parameter value as needed
    $('#back_button').children('a').attr('href', `/${username}`);
    $('.download_img_button').attr('href', `../users/${username}/${public_id_short}.webp`);
    $.ajax({
        url: `../api/characters/${username}/${public_id_short}`,
        type: 'GET',
        beforeSend: function(xhr) {
            //xhr.setRequestHeader('Authorization', 'Bearer ' + token);
        },
        contentType: 'application/json',
        success: function(response) {
            response.username = window.DOMPurify.sanitize(response.username);
            response.name = window.DOMPurify.sanitize(response.name);
            console.log(response);
            character = response;
            $('#user_name').text(response.username);
            $('#character_name').text(response.name);
            $('#character').append(`<img src="../users/${response.username}/${response.public_id_short}.webp"></img><div></div>`);
            let categories = response.categories;
            categories.forEach(function(item, i){
                $('#categories').append(categoryDIV(item));
                
            });
        },
        error: function(xhr, status, error) {
            // handle error response
            console.log(xhr.responseText);
            authError(xhr.responseText);
        }
    });
    
    $('#categories').on('click', '.delete_category_button', function () {
        const category = $(this).parent().attr('category_name');

        $.ajax({
            method: 'DELETE',
            url: `/api/categories/${character.username}/${character.public_id_short}/${category}`,
            success: function (data) {
                $(`.category[category_name="${category}"]`).remove();
            },
            error: function (xhr, textStatus, errorThrown) {
                console.error(xhr.responseText);
                authError(xhr.responseText);
            }
        });
    });

    $('#category_add_form').submit(function (event) {
        event.preventDefault(); // Prevent the form from submitting via HTTP

        var category = $('#category_text_pole').val(); // Get the categories from the input field

        $.ajax({
            method: 'POST',
            url: `/api/categories/${character.username}/${character.public_id_short}/${category}`,
            success: function (data) {
                $('#categories').append(categoryDIV(category));
                console.log(data);
            },
            error: function (xhr, textStatus, errorThrown) {
                console.error(xhr.responseText);
                authError(xhr.responseText);
            }
        });
    });
    
    function categoryDIV(categoryName){
        categoryName = window.DOMPurify.sanitize(categoryName);
        return `<div category_name="${categoryName}" class="category"><div>${categoryName}</div>&nbsp;<div class="delete_category_button">[x]</div></div>`
    }
    
    $('#delete_character_button').click(function (event) {
        $.ajax({
            method: 'DELETE',
            url: `/api/characters/${character.username}/${character.public_id_short}`,
            beforeSend: function(xhr) {
                xhr.setRequestHeader('Authorization', 'Bearer ' + token);
            },
            success: function (data) {
                console.log(data);
            },
            error: function (xhr, textStatus, errorThrown) {
                console.error(xhr.responseText);
                authError(xhr.responseText);
            }
        });
    });
    $('#character_edit_button').click(function(){ // Add Character
        var formData = new FormData($('#character_edit_form').get(0));
        //console.log(formData);
        jQuery.ajax({    
            type: 'POST', 
            url: `/api/characters/${character.username}/${character.public_id_short}`, 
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
                console.log(error);
                console.log(xhr.responseText);
                authError(xhr.responseText);
            }
        });
        
    });
}