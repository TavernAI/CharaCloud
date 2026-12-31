var login;
var token;
var MAIN_KEY;

function pageLogin() {
    MAIN_KEY = getCookie('MAIN_KEY');
    login = getCookie('login');
    token  = getCookie('token');
    //deleteCookie('MAIN_KEY');
    //deleteCookie('login');
    //deleteCookie('token');
    //if(false){
    if(token === undefined){
        if(MAIN_KEY !== undefined && login !== undefined){
            userLogin(login, MAIN_KEY);
        }
    }else{
        refreshLogin();
    }
    function refreshLogin() { // checking the login when page is refreshing every N minutes
        if(getCookie('refresh_login') != 'true'){
            if (MAIN_KEY !== undefined && login !== undefined) {
                userLogin(login, MAIN_KEY);
            }
        }else{
            setUserProfile();
        }
    }
    // User Registration Form
    $('#register_form').submit(function(e) {
        e.preventDefault(); // prevent default form submit behavior
        let this_login = $('#register_form_username').val();
        login = this_login;
        let this_password = $('#register_form_password').val();
        MAIN_KEY = generateMainKey(this_login, this_password);
        var data = {
            name: this_login,
            //email: $('#email').val(),
            password: MAIN_KEY
        };
        $.ajax({
            url: '/api/users/registration',
            type: 'POST',
            contentType: 'application/json',
            data: JSON.stringify(data), // send data as JSON
            success: function(response) {
                
                // handle successful response
                setMainKeyCookie();
                userLogin(login, MAIN_KEY);
            },
            error: function(xhr, status, error) {
                // handle error response
                console.log(xhr.responseText);
            }
        });
    });

    // User Login Form
    $('#login_form').submit(function(e) {
        e.preventDefault(); // prevent default form submit behavior
        let this_login = $('#login_form_username').val();
        let this_password = $('#login_form_password').val();
        MAIN_KEY = generateMainKey(this_login, this_password);
        login = this_login;
        userLogin(login, MAIN_KEY);
    });
    
    
    
    
    //Another
    function userLogin(login, MAIN_KEY){
        var data = {
            name: login,
            //email: $('#email').val(),
            password: MAIN_KEY
        };
        $.ajax({
            url: '/api/users/login',
            type: 'POST',
            contentType: 'application/json',
            data: JSON.stringify(data), // send data as JSON
            success: function(response) {
                // handle successful response
                setMainKeyCookie();
                setCookie("token", response.token, {'secure': true, 'SameSite': 'Strict'});
                setCookie("refresh_login", 'true', {'max-age': 600, 'secure': true, 'SameSite': 'Strict'});
                token = response.token;
                setUserProfile();
            },
            error: function(xhr, status, error) {
                // handle error response
                //alert(xhr.responseText);
                console.log(xhr.responseText);
            }
        });
    }
    
    function generateMainKey(login, password){
        let ALPHA_KEY = sha256('ALPHA_KEY_' + password);
        let BETA_KEY = sha256('BETA_KEY_'+password);
        return sha256(ALPHA_KEY+'_'+BETA_KEY);
    }
    function setMainKeyCookie(){
        setCookie("login", login, {'max-age': 31536000, 'secure': true, 'SameSite': 'Strict'});
        setCookie("MAIN_KEY", MAIN_KEY, {'max-age': 31536000, 'secure': true, 'SameSite': 'Strict'});
    }
    $('#signin_button').click(function(){
        $('#popup_user_register').css('display', 'none');
        $('#popup_user_login').css('display', 'block');
    });
    $('#register_button').click(function(){
        $('#popup_user_login').css('display', 'none');
        $('#popup_user_register').css('display', 'block');
    });
    $('#signout_button').click(function(){
        deleteCookie('MAIN_KEY');
        deleteCookie('login');
        deleteCookie('token');
        $('#signout_button').css('display', 'none');
        $('#register_button').css('display', 'inline-block');
        $('#signin_button').css('display', 'inline-block');
    });
    
    
    function setUserProfile(){

        $('#signout_button').css('display', 'inline-block');
        $('#register_button').css('display', 'none');
        $('#signin_button').css('display', 'none');

    }

    window.authError = function(res) {
        try {
            data = JSON.parse(res);
            if (data.error === 'Invalid token' && MAIN_KEY !== undefined && login !== undefined) {
                userLogin(login, MAIN_KEY);
            }
        } catch (err) {
            console.log(err);
        }
    }

};