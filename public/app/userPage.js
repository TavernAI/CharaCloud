function pageBuilder() {
    
    var url = window.location.href;

    // Split the URL into an array of segments
    var segments = url.split('/');

    // Get the parameter value (assuming it's always the second segment)
    var username = segments[3];

    // Use the parameter value as needed
    $.ajax({
        url: `api/users/${username}/characters`,
        type: 'GET',
        beforeSend: function(xhr) {
            //xhr.setRequestHeader('Authorization', 'Bearer ' + token);
        },
        contentType: 'application/json',
        success: function(response) {
            $('#user_name').text(response.name);
            let characters = response.characters;
            characters.forEach(function(item, i){
                response.name = window.DOMPurify.sanitize(response.name);
                $('#user_characters').append(`<div class="user_character"><a href="/${response.name}/${item.public_id_short}"><img src="../users/${response.name}/${item.public_id_short}.webp"></a></img></div>`);
            });
            console.log(response);
        },
        error: function(xhr, status, error) {
            // handle error response
            console.log(xhr.responseText);
            authError(xhr.responseText);
        }
    });
}